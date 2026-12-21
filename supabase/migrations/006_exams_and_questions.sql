-- Canonical exam authoring schema. Authz policies and role grants live in 012.

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid references public.batches(id) on delete set null,
  teacher_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  subject text,
  exam_type text not null default 'test'
    check (exam_type in ('test', 'pyq_practice', 'mock')),
  board_tag text,
  duration_minutes integer not null default 60
    check (duration_minutes between 1 and 480),
  total_marks numeric not null default 0 check (total_marks >= 0),
  negative_marking boolean not null default false,
  negative_marks_per_wrong numeric not null default 0 check (negative_marks_per_wrong >= 0),
  exam_key text unique,
  exam_pin text,
  share_link text,
  batch_ids uuid[] not null default '{}'::uuid[],
  is_published boolean not null default false,
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'active', 'completed', 'archived')),
  allow_pyq boolean not null default false,
  no_reverse_back boolean not null default false,
  per_question_time_seconds integer check (per_question_time_seconds is null or per_question_time_seconds > 0),
  is_instant boolean not null default false,
  instant_expires_at timestamptz,
  scheduled_at timestamptz,
  ends_at timestamptz,
  manual_grading_required boolean not null default false,
  created_at timestamptz not null default now(),
  constraint exams_title_length check (char_length(title) between 1 and 160),
  constraint exams_primary_batch_in_targets check (
    batch_id is null or cardinality(batch_ids) = 0 or batch_id = any(batch_ids)
  ),
  constraint exams_end_after_schedule check (ends_at is null or scheduled_at is null or ends_at >= scheduled_at)
);
create table public.exam_sections (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  instructions text,
  order_index integer not null default 0 check (order_index >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (exam_id, id),
  unique (exam_id, order_index),
  check (jsonb_typeof(metadata) = 'object')
);
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid references public.exams(id) on delete cascade,
  section_id uuid,
  pyq_bank_id uuid,
  question_text text not null,
  question_type text not null default 'mcq'
    check (question_type in ('mcq', 'msq', 'true_false', 'numerical', 'numerical_range', 'theoretical', 'game')),
  options jsonb not null default '[]'::jsonb,
  correct_answer text,
  metadata jsonb not null default '{}'::jsonb,
  scoring_config jsonb not null default '{}'::jsonb,
  marks numeric not null default 1 check (marks >= 0),
  positive_marks numeric not null default 1 check (positive_marks >= 0),
  negative_marks numeric not null default 0 check (negative_marks >= 0),
  option_images jsonb,
  question_image text,
  chapter_tag text,
  difficulty text not null default 'medium'
    check (difficulty in ('easy', 'medium', 'hard')),
  order_index integer not null default 0 check (order_index >= 0),
  is_pyq boolean not null default false,
  section_title text,
  created_at timestamptz not null default now(),
  constraint questions_options_array check (jsonb_typeof(options) = 'array'),
  constraint questions_section_requires_exam check (section_id is null or exam_id is not null),
  constraint questions_section_matches_exam foreign key (exam_id, section_id)
    references public.exam_sections(exam_id, id),
  constraint questions_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint questions_scoring_config_object check (jsonb_typeof(scoring_config) = 'object'),
  constraint questions_text_length check (char_length(question_text) between 1 and 20000)
);
-- Durable extraction review; imported source documents are not retained.
create table public.paper_import_jobs (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  source_file_name text not null check (char_length(source_file_name) between 1 and 255),
  status text not null default 'needs_review' check (status in ('needs_review', 'reviewed', 'committed')),
  committed_exam_id uuid references public.exams(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create table public.paper_import_items (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.paper_import_jobs(id) on delete cascade,
  ordinal integer not null check (ordinal between 1 and 200),
  question_json jsonb not null,
  issue_list text[] not null default '{}',
  review_state text not null default 'needs_review' check (review_state in ('needs_review', 'approved', 'rejected')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (job_id, ordinal)
);

-- An exam's visibility follows its assigned batch IDs; validate those IDs for
-- direct table writes as well as the authoring RPC so a teacher cannot target
-- another teacher's students by editing the payload.
create or replace function public.validate_exam_batch_ownership()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if session_user in ('postgres', 'supabase_admin')
     and (select auth.jwt() ->> 'sub') is null then
    return new;
  end if;
  if app.current_user_id() is distinct from new.teacher_id
     or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Exam owner does not match the authenticated teacher';
  end if;
  if new.batch_id is not null and not public.is_batch_teacher(new.batch_id) then
    raise exception 'Exam batch is not owned by the authenticated teacher';
  end if;
  if exists (
    select 1 from unnest(coalesce(new.batch_ids, '{}'::uuid[])) as assigned(batch_id)
    where not public.is_batch_teacher(assigned.batch_id)
  ) then
    raise exception 'Every exam batch must belong to the authenticated teacher';
  end if;
  return new;
end;
$$;
create trigger validate_exam_batch_ownership
  before insert or update of teacher_id, batch_id, batch_ids on public.exams
  for each row execute function public.validate_exam_batch_ownership();

