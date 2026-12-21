-- Canonical attempt, grading and telemetry storage.
-- RLS and role grants are centralized in 012.

create table public.exam_submissions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete restrict,
  student_id uuid not null references public.users(id) on delete restrict,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  server_end_time timestamptz,
  total_score numeric,
  percentage numeric,
  rank_in_batch integer,
  tab_switch_count integer not null default 0 check (tab_switch_count >= 0),
  is_late boolean not null default false,
  grading_status text not null default 'pending' check (grading_status in ('pending', 'completed')),
  results_released_at timestamptz,
  created_at timestamptz not null default now(),
  constraint exam_submissions_student_unique unique (exam_id, student_id),
  constraint exam_submissions_percentage_range check (percentage is null or percentage between 0 and 100)
);
create table public.submission_answers (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.exam_submissions(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  student_answer text,
  is_correct boolean,
  marks_awarded numeric not null default 0,
  manual_marks_awarded numeric,
  manual_feedback text,
  manual_graded_by uuid references public.users(id) on delete set null,
  manual_graded_at timestamptz,
  constraint submission_answers_unique_question unique (submission_id, question_id)
);
create table public.submission_grade_events (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.exam_submissions(id) on delete restrict,
  question_id uuid not null references public.questions(id) on delete restrict,
  graded_by uuid not null references public.users(id) on delete restrict,
  previous_marks numeric,
  new_marks numeric not null,
  previous_feedback text,
  new_feedback text,
  created_at timestamptz not null default now()
);
create table public.exam_session_heartbeats (
  submission_id uuid primary key references public.exam_submissions(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  last_answer_at timestamptz
);
create table public.attempt_events (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.exam_submissions(id) on delete restrict,
  event_type text not null check (event_type in ('answers_saved', 'submitted', 'late_submission', 'tab_switch')),
  event_data jsonb not null default '{}'::jsonb check (jsonb_typeof(event_data) = 'object'),
  occurred_at timestamptz not null default now()
);

create or replace function public.prevent_attempt_audit_mutation()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  raise exception 'Exam attempt audit events are append-only';
end;
$$;
create trigger prevent_attempt_event_mutation
  before update or delete on public.attempt_events
  for each row execute function public.prevent_attempt_audit_mutation();
create trigger prevent_grade_event_mutation
  before update or delete on public.submission_grade_events
  for each row execute function public.prevent_attempt_audit_mutation();

