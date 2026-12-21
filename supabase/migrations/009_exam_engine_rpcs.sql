-- Canonical server-authoritative exam attempt engine.
-- Caller-facing execution grants and RLS are centralized in 012.

create schema if not exists app_private;

create or replace function public.server_time()
returns timestamptz
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$ select pg_catalog.now(); $$;

create or replace function public.save_exam_answers(p_submission_id uuid, p_answers jsonb)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_student_id uuid := app.current_user_id();
  v_submission public.exam_submissions%rowtype;
  v_saved integer := 0;
begin
  if v_student_id is null or app.current_user_role() is distinct from 'student' then
    raise exception 'Students only';
  end if;
  if jsonb_typeof(p_answers) is distinct from 'array' then raise exception 'Answers must be an array'; end if;
  if jsonb_array_length(p_answers) > 500 then raise exception 'Too many answers'; end if;

  select * into v_submission from public.exam_submissions
  where id = p_submission_id and student_id = v_student_id for update;
  if not found then raise exception 'Submission not found or unauthorized'; end if;
  if v_submission.submitted_at is not null then raise exception 'Submission already submitted'; end if;
  if v_submission.server_end_time is null or now() >= v_submission.server_end_time then
    raise exception 'Exam time has expired';
  end if;

  insert into public.submission_answers (submission_id, question_id, student_answer, is_correct, marks_awarded)
  select p_submission_id, parsed.question_id, parsed.student_answer, null, 0
  from (
    select distinct on (a.value->>'question_id')
      case
        when a.value->>'question_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then (a.value->>'question_id')::uuid
        else null
      end as question_id,
      a.value->>'student_answer' as student_answer
    from jsonb_array_elements(p_answers) with ordinality as a(value, ordinal)
    where jsonb_typeof(a.value) = 'object' and a.value ? 'question_id'
    order by a.value->>'question_id', a.ordinal desc
  ) parsed
  join public.questions q on q.id = parsed.question_id and q.exam_id = v_submission.exam_id
  on conflict (submission_id, question_id) do update
    set student_answer = excluded.student_answer,
        is_correct = null,
        marks_awarded = 0,
        manual_marks_awarded = null,
        manual_feedback = null,
        manual_graded_by = null,
        manual_graded_at = null;
  get diagnostics v_saved = row_count;
  insert into public.attempt_events (submission_id, event_type, event_data)
  values (p_submission_id, 'answers_saved', jsonb_build_object('answer_count', v_saved));
end;
$$;

create or replace function app_private.grade_submission_core(p_submission_id uuid)
returns table (total_score numeric, percentage numeric)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor_id uuid := app.current_user_id();
  v_actor_role text := app.current_user_role();
  v_sub public.exam_submissions%rowtype;
  v_exam public.exams%rowtype;
  v_score numeric := 0;
  v_pct numeric := 0;
  v_manual_total integer := 0;
  v_manual_done integer := 0;
  v_status text;
begin
  if v_actor_id is null then
    if session_user not in ('postgres', 'supabase_admin')
       and current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
      raise exception 'Unauthorized';
    end if;
  elsif v_actor_role not in ('student', 'teacher') then
    raise exception 'Unauthorized';
  end if;

  select * into v_sub from public.exam_submissions where id = p_submission_id for update;
  if not found then raise exception 'Submission not found'; end if;
  select * into v_exam from public.exams where id = v_sub.exam_id;
  if v_exam.id is null then raise exception 'Exam not found'; end if;
  if v_actor_id is not null and not (
    (v_actor_role = 'student' and v_sub.student_id = v_actor_id)
    or (v_actor_role = 'teacher' and v_exam.teacher_id = v_actor_id)
  ) then raise exception 'Submission not found or unauthorized'; end if;

  if v_sub.submitted_at is not null then
    if v_exam.manual_grading_required and v_sub.results_released_at is null then
      return query select null::numeric, null::numeric;
    else
      return query select v_sub.total_score, v_sub.percentage;
    end if;
    return;
  end if;

  update public.submission_answers sa
  set is_correct = case
        when v_exam.manual_grading_required and q.question_type = 'theoretical' then null
        when nullif(trim(coalesce(sa.student_answer, '')), '') is null then false
        else lower(trim(sa.student_answer)) = lower(trim(coalesce(q.correct_answer, '')))
      end,
      marks_awarded = case
        when v_exam.manual_grading_required and q.question_type = 'theoretical'
          then coalesce(sa.manual_marks_awarded, 0)
        when nullif(trim(coalesce(sa.student_answer, '')), '') is null then 0
        when lower(trim(sa.student_answer)) = lower(trim(coalesce(q.correct_answer, ''))) then coalesce(q.positive_marks, 0)
        when v_exam.negative_marking then -abs(coalesce(q.negative_marks, 0))
        else 0
      end
  from public.questions q
  where sa.submission_id = p_submission_id and q.id = sa.question_id and q.exam_id = v_sub.exam_id;

  select count(*) into v_manual_total from public.questions q
  where q.exam_id = v_sub.exam_id and q.question_type = 'theoretical';
  select count(*) into v_manual_done
  from public.questions q join public.submission_answers sa
    on sa.question_id = q.id and sa.submission_id = p_submission_id
  where q.exam_id = v_sub.exam_id and q.question_type = 'theoretical' and sa.manual_graded_at is not null;
  select coalesce(sum(sa.marks_awarded), 0) into v_score
  from public.submission_answers sa join public.questions q on q.id = sa.question_id and q.exam_id = v_sub.exam_id;
  if v_exam.total_marks > 0 then v_pct := least(100, round((greatest(0, v_score) / v_exam.total_marks) * 100, 2)); end if;
  v_status := case when v_exam.manual_grading_required and v_manual_total > v_manual_done then 'pending' else 'completed' end;

  update public.exam_submissions
  set total_score = greatest(0, v_score), percentage = v_pct, submitted_at = now(),
      grading_status = v_status,
      results_released_at = case when v_exam.manual_grading_required then null else now() end
  where id = p_submission_id;
  insert into public.attempt_events (submission_id, event_type, event_data)
  values (p_submission_id,
    case when v_sub.is_late then 'late_submission' else 'submitted' end,
    jsonb_build_object('manual_grading_required', v_exam.manual_grading_required));

  if v_exam.manual_grading_required then return query select null::numeric, null::numeric;
  else return query select greatest(0, v_score), v_pct; end if;
end;
$$;

create or replace function public.grade_submission(p_submission_id uuid)
returns table (total_score numeric, percentage numeric)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := app.current_user_id();
  v_submitted_at timestamptz;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  select s.submitted_at into v_submitted_at
  from public.exam_submissions s join public.exams e on e.id = s.exam_id
  where s.id = p_submission_id and e.teacher_id = v_teacher_id;
  if not found or v_submitted_at is null then raise exception 'Submitted result not found or unauthorized'; end if;
  return query select * from app_private.grade_submission_core(p_submission_id);
end;
$$;

create or replace function public.submit_exam(p_submission_id uuid, p_answers jsonb)
returns table (total_score numeric, percentage numeric)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_student_id uuid := app.current_user_id();
  v_sub public.exam_submissions%rowtype;
  v_exam public.exams%rowtype;
begin
  if v_student_id is null or app.current_user_role() is distinct from 'student' then raise exception 'Students only'; end if;
  select * into v_sub from public.exam_submissions
  where id = p_submission_id and student_id = v_student_id for update;
  if not found then raise exception 'Submission not found or unauthorized'; end if;
  select * into v_exam from public.exams where id = v_sub.exam_id;
  if v_sub.submitted_at is not null then
    if v_exam.manual_grading_required and v_sub.results_released_at is null then return query select null::numeric, null::numeric;
    else return query select v_sub.total_score, v_sub.percentage; end if;
    return;
  end if;
  if jsonb_typeof(p_answers) is distinct from 'array' then raise exception 'Invalid answers'; end if;
  if jsonb_array_length(p_answers) > 500 then raise exception 'Too many answers'; end if;

  if v_sub.server_end_time is not null and now() <= v_sub.server_end_time then
    insert into public.submission_answers (submission_id, question_id, student_answer)
    select p_submission_id, parsed.question_id, parsed.student_answer
    from (
      select distinct on (a.value->>'question_id')
        case
          when a.value->>'question_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            then (a.value->>'question_id')::uuid
          else null
        end as question_id,
        a.value->>'student_answer' as student_answer
      from jsonb_array_elements(p_answers) with ordinality as a(value, ordinal)
      where jsonb_typeof(a.value) = 'object' and a.value ? 'question_id'
      order by a.value->>'question_id', a.ordinal desc
    ) parsed
    join public.questions q on q.id = parsed.question_id and q.exam_id = v_sub.exam_id
    on conflict (submission_id, question_id) do update set student_answer = excluded.student_answer;
  else
    update public.exam_submissions set is_late = true where id = p_submission_id;
  end if;
  return query select * from app_private.grade_submission_core(p_submission_id);
end;
$$;

create or replace function public.finalize_expired_submissions()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_count integer;
begin
  -- This is a scheduled maintenance entry point, not an authenticated-user RPC.
  if session_user not in ('postgres', 'supabase_admin')
     and current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'Scheduler only';
  end if;
  with expired as (
    select id from public.exam_submissions
    where submitted_at is null and server_end_time is not null
      and now() >= server_end_time
    for update skip locked
  ), marked as (
    update public.exam_submissions s set is_late = true
    from expired e where s.id = e.id returning s.id
  ) select count(*) into v_count from marked;
  perform app_private.grade_submission_core(s.id)
  from public.exam_submissions s
  where s.submitted_at is null and s.is_late and now() >= s.server_end_time;
  return coalesce(v_count, 0);
end;
$$;

create or replace function public.record_tab_switch(p_submission_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_student_id uuid := app.current_user_id(); v_count integer;
begin
  if v_student_id is null or app.current_user_role() is distinct from 'student' then raise exception 'Students only'; end if;
  update public.exam_submissions s
  set tab_switch_count = s.tab_switch_count + 1
  where s.id = p_submission_id and s.student_id = v_student_id
    and s.submitted_at is null and s.server_end_time > now()
  returning s.tab_switch_count into v_count;
  if v_count is null then raise exception 'Active submission not found or unauthorized'; end if;
  insert into public.attempt_events (submission_id, event_type, event_data)
  values (p_submission_id, 'tab_switch', jsonb_build_object('count', v_count));
  return v_count;
end;
$$;

create or replace function public.record_exam_heartbeat(
  p_submission_id uuid, p_has_saved_answer boolean default false
)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_student_id uuid := app.current_user_id(); v_sub public.exam_submissions%rowtype;
begin
  if v_student_id is null or app.current_user_role() is distinct from 'student' then raise exception 'Students only'; end if;
  select * into v_sub from public.exam_submissions
  where id = p_submission_id and student_id = v_student_id for update;
  if not found or v_sub.submitted_at is not null then raise exception 'Active attempt not found'; end if;
  if v_sub.server_end_time is null or now() >= v_sub.server_end_time then raise exception 'Exam time has ended'; end if;
  insert into public.exam_session_heartbeats as existing (submission_id, last_seen_at, last_answer_at)
  values (p_submission_id, now(), case when coalesce(p_has_saved_answer, false) then now() else null end)
  on conflict (submission_id) do update set
    last_seen_at = excluded.last_seen_at,
    last_answer_at = case when coalesce(p_has_saved_answer, false) then excluded.last_answer_at else existing.last_answer_at end;
  return now();
end;
$$;

-- Attempted papers are immutable; duplicate_exam is the supported edit path.
create or replace function public.prevent_question_edit_after_attempt()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_exam_id uuid;
  v_old_exam_id uuid;
begin
  v_exam_id := case when tg_op = 'DELETE' then old.exam_id else new.exam_id end;
  v_old_exam_id := case when tg_op = 'INSERT' then null else old.exam_id end;
  if v_old_exam_id is not null then
    perform 1 from public.exams e where e.id = v_old_exam_id for update;
    if exists (select 1 from public.exam_submissions s where s.exam_id = v_old_exam_id) then
      raise exception 'Exam already attempted. Duplicate it to change questions.';
    end if;
  end if;
  if v_exam_id is not null and v_exam_id is distinct from v_old_exam_id then
    perform 1 from public.exams e where e.id = v_exam_id for update;
  end if;
  if v_exam_id is null or not exists (select 1 from public.exams e where e.id = v_exam_id) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if exists (select 1 from public.exam_submissions s where s.exam_id = v_exam_id) then
    raise exception 'Exam already attempted. Duplicate it to change questions.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger prevent_question_edit_after_attempt
  before insert or update or delete on public.questions
  for each row execute function public.prevent_question_edit_after_attempt();

create or replace function public.prevent_exam_section_edit_after_attempt()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_exam_id uuid;
  v_old_exam_id uuid;
begin
  v_exam_id := case when tg_op = 'DELETE' then old.exam_id else new.exam_id end;
  v_old_exam_id := case when tg_op = 'INSERT' then null else old.exam_id end;
  if v_old_exam_id is not null then
    perform 1 from public.exams e where e.id = v_old_exam_id for update;
    if exists (select 1 from public.exam_submissions s where s.exam_id = v_old_exam_id) then
      raise exception 'Exam already attempted. Duplicate it to change sections.';
    end if;
  end if;
  if v_exam_id is not null and v_exam_id is distinct from v_old_exam_id then
    perform 1 from public.exams e where e.id = v_exam_id for update;
  end if;
  if v_exam_id is null or not exists (select 1 from public.exams e where e.id = v_exam_id) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if exists (select 1 from public.exam_submissions s where s.exam_id = v_exam_id) then
    raise exception 'Exam already attempted. Duplicate it to change sections.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger prevent_exam_section_edit_after_attempt
  before insert or update or delete on public.exam_sections
  for each row execute function public.prevent_exam_section_edit_after_attempt();

-- Protect exam identity, timing/scoring rules and the paper's target from direct
-- table edits after the first attempt. Lifecycle visibility/status can still be
-- managed; content changes must go through duplicate_exam.
create or replace function public.prevent_exam_content_edit_after_attempt()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.exam_submissions s where s.exam_id = old.id) then
      raise exception 'Exam already attempted. Duplicate it to change or remove exam content.';
    end if;
    return old;
  end if;

  if exists (select 1 from public.exam_submissions s where s.exam_id = old.id)
     and (
       new.teacher_id is distinct from old.teacher_id
       or new.batch_id is distinct from old.batch_id
       or new.batch_ids is distinct from old.batch_ids
       or new.title is distinct from old.title
       or new.subject is distinct from old.subject
       or new.exam_type is distinct from old.exam_type
       or new.board_tag is distinct from old.board_tag
       or new.duration_minutes is distinct from old.duration_minutes
       or new.total_marks is distinct from old.total_marks
       or new.negative_marking is distinct from old.negative_marking
       or new.negative_marks_per_wrong is distinct from old.negative_marks_per_wrong
       or new.exam_key is distinct from old.exam_key
       or new.exam_pin is distinct from old.exam_pin
       or new.allow_pyq is distinct from old.allow_pyq
       or new.no_reverse_back is distinct from old.no_reverse_back
       or new.per_question_time_seconds is distinct from old.per_question_time_seconds
       or new.is_instant is distinct from old.is_instant
       or new.instant_expires_at is distinct from old.instant_expires_at
       or new.manual_grading_required is distinct from old.manual_grading_required
     ) then
    raise exception 'Exam already attempted. Duplicate it to change exam content.';
  end if;
  return new;
end;
$$;
create trigger prevent_exam_content_edit_after_attempt
  before update or delete on public.exams
  for each row execute function public.prevent_exam_content_edit_after_attempt();

