-- Canonical teacher authoring, analytics, grading, live-control, and import APIs.
-- The sole grants and RLS policy source is 012.

create or replace function public.save_exam_paper(p_exam jsonb, p_questions jsonb)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := app.current_user_id();
  v_exam_id uuid := nullif(p_exam->>'id', '')::uuid;
  v_batch_id uuid := nullif(p_exam->>'batch_id', '')::uuid;
  v_batch_ids uuid[];
  v_total_marks numeric;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher'
     or nullif(p_exam->>'teacher_id', '')::uuid is distinct from v_teacher_id then
    raise exception 'Exam owner does not match the authenticated teacher';
  end if;
  if jsonb_typeof(p_exam) is distinct from 'object' then raise exception 'Invalid exam metadata'; end if;
  if jsonb_typeof(p_questions) is distinct from 'array' then raise exception 'Questions must be an array'; end if;
  if jsonb_array_length(p_questions) not between 1 and 500 then raise exception 'Provide between 1 and 500 questions'; end if;
  if char_length(btrim(coalesce(p_exam->>'title', ''))) not between 1 and 160 then
    raise exception 'Test title must be 1-160 characters';
  end if;
  if coalesce(nullif(p_exam->>'duration_minutes', '')::integer, 0) not between 1 and 480 then
    raise exception 'Duration must be between 1 and 480 minutes';
  end if;

  v_batch_ids := coalesce(
    array(select jsonb_array_elements_text(coalesce(p_exam->'batch_ids', '[]'::jsonb))::uuid),
    '{}'::uuid[]
  );
  if v_batch_id is not null and not (v_batch_id = any(v_batch_ids)) then
    v_batch_ids := array_prepend(v_batch_id, v_batch_ids);
  end if;
  if cardinality(v_batch_ids) > 0 and exists (
    select 1 from unnest(v_batch_ids) as selected(batch_id)
    left join public.batches b on b.id = selected.batch_id and b.teacher_id = v_teacher_id and b.is_active
    where b.id is null
  ) then raise exception 'One or more selected batches are unavailable'; end if;

  if v_exam_id is not null then
    perform 1 from public.exams e where e.id = v_exam_id and e.teacher_id = v_teacher_id for update;
    if not found then raise exception 'Exam not found or unauthorized'; end if;
    if exists (select 1 from public.exam_submissions s where s.exam_id = v_exam_id) then
      raise exception 'Exam already attempted. Duplicate it to change questions.';
    end if;
    update public.exams set
      batch_id = v_batch_id, batch_ids = v_batch_ids,
      title = btrim(p_exam->>'title'), subject = nullif(btrim(coalesce(p_exam->>'subject', '')), ''),
      duration_minutes = (p_exam->>'duration_minutes')::integer,
      scheduled_at = nullif(p_exam->>'scheduled_at', '')::timestamptz,
      ends_at = nullif(p_exam->>'ends_at', '')::timestamptz,
      is_instant = coalesce((p_exam->>'is_instant')::boolean, false),
      instant_expires_at = nullif(p_exam->>'instant_expires_at', '')::timestamptz,
      allow_pyq = coalesce((p_exam->>'allow_pyq')::boolean, false),
      no_reverse_back = coalesce((p_exam->>'no_reverse_back')::boolean, false),
      per_question_time_seconds = nullif(p_exam->>'per_question_time_seconds', '')::integer,
      exam_type = coalesce(nullif(p_exam->>'exam_type', ''), 'test'),
      board_tag = nullif(btrim(coalesce(p_exam->>'board_tag', '')), ''),
      is_published = coalesce((p_exam->>'is_published')::boolean, false),
      status = coalesce(nullif(p_exam->>'status', ''), 'draft'),
      manual_grading_required = coalesce(nullif(p_exam->>'manual_grading_required', '')::boolean, manual_grading_required)
    where id = v_exam_id and teacher_id = v_teacher_id;
  else
    insert into public.exams (
      teacher_id, batch_id, batch_ids, title, subject, duration_minutes, total_marks,
      scheduled_at, ends_at, is_instant, instant_expires_at, allow_pyq, no_reverse_back,
      per_question_time_seconds, negative_marking, negative_marks_per_wrong,
      is_published, status, exam_type, board_tag, manual_grading_required
    ) values (
      v_teacher_id, v_batch_id, v_batch_ids, btrim(p_exam->>'title'),
      nullif(btrim(coalesce(p_exam->>'subject', '')), ''), (p_exam->>'duration_minutes')::integer, 0,
      nullif(p_exam->>'scheduled_at', '')::timestamptz, nullif(p_exam->>'ends_at', '')::timestamptz,
      coalesce((p_exam->>'is_instant')::boolean, false), nullif(p_exam->>'instant_expires_at', '')::timestamptz,
      coalesce((p_exam->>'allow_pyq')::boolean, false), coalesce((p_exam->>'no_reverse_back')::boolean, false),
      nullif(p_exam->>'per_question_time_seconds', '')::integer, false,
      coalesce(nullif(p_exam->>'negative_marks_per_wrong', '')::numeric, 0),
      coalesce((p_exam->>'is_published')::boolean, false), coalesce(nullif(p_exam->>'status', ''), 'draft'),
      coalesce(nullif(p_exam->>'exam_type', ''), 'test'), nullif(btrim(coalesce(p_exam->>'board_tag', '')), ''),
      coalesce((p_exam->>'manual_grading_required')::boolean, false)
    ) returning id into v_exam_id;
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_questions) as incoming(id uuid)
    join public.questions existing on existing.id = incoming.id
    where incoming.id is not null and existing.exam_id is distinct from v_exam_id
  ) then raise exception 'Question id belongs to another exam'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_questions) as incoming(section_id uuid)
    join public.exam_sections section_row on section_row.id = incoming.section_id
    where incoming.section_id is not null and section_row.exam_id is distinct from v_exam_id
  ) then raise exception 'Question section belongs to another exam'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_questions) as incoming(
      question_text text, question_type text, positive_marks numeric, marks numeric, negative_marks numeric,
      options jsonb, metadata jsonb, scoring_config jsonb
    )
    where nullif(btrim(coalesce(incoming.question_text, '')), '') is null
      or incoming.question_type not in ('mcq', 'msq', 'true_false', 'numerical', 'numerical_range', 'theoretical', 'game')
      or coalesce(incoming.positive_marks, incoming.marks, 1) < 0
      or coalesce(incoming.negative_marks, 0) < 0
      or (incoming.options is not null and jsonb_typeof(incoming.options) is distinct from 'array')
      or (incoming.metadata is not null and jsonb_typeof(incoming.metadata) is distinct from 'object')
      or (incoming.scoring_config is not null and jsonb_typeof(incoming.scoring_config) is distinct from 'object')
  ) then raise exception 'One or more questions have invalid content or scoring'; end if;

  delete from public.questions old_q
  where old_q.exam_id = v_exam_id
    and not exists (
      select 1 from jsonb_to_recordset(p_questions) as incoming(id uuid)
      where incoming.id = old_q.id
    );

  insert into public.questions (
    id, exam_id, section_id, question_text, question_type, options, correct_answer,
    metadata, scoring_config, marks, positive_marks, negative_marks, option_images,
    question_image, chapter_tag, difficulty, order_index, is_pyq, section_title
  )
  select coalesce(q.id, gen_random_uuid()), v_exam_id, q.section_id, q.question_text, q.question_type,
    coalesce(q.options, '[]'::jsonb), q.correct_answer, coalesce(q.metadata, '{}'::jsonb),
    coalesce(q.scoring_config, '{}'::jsonb), coalesce(q.marks, q.positive_marks, 1),
    coalesce(q.positive_marks, q.marks, 1), coalesce(q.negative_marks, 0), q.option_images,
    q.question_image, q.chapter_tag, coalesce(q.difficulty, 'medium'), coalesce(q.order_index, 0),
    coalesce(q.is_pyq, false), q.section_title
  from jsonb_to_recordset(p_questions) as q(
    id uuid, section_id uuid, question_text text, question_type text, options jsonb,
    correct_answer text, metadata jsonb, scoring_config jsonb, marks numeric,
    positive_marks numeric, negative_marks numeric, option_images jsonb,
    question_image text, chapter_tag text, difficulty text, order_index integer,
    is_pyq boolean, section_title text
  )
  on conflict (id) do update set
    section_id = excluded.section_id, question_text = excluded.question_text,
    question_type = excluded.question_type, options = excluded.options,
    correct_answer = excluded.correct_answer, metadata = excluded.metadata,
    scoring_config = excluded.scoring_config, marks = excluded.marks,
    positive_marks = excluded.positive_marks, negative_marks = excluded.negative_marks,
    option_images = excluded.option_images, question_image = excluded.question_image,
    chapter_tag = excluded.chapter_tag, difficulty = excluded.difficulty,
    order_index = excluded.order_index, is_pyq = excluded.is_pyq, section_title = excluded.section_title
  where public.questions.exam_id = excluded.exam_id;

  select coalesce(sum(coalesce(q.positive_marks, q.marks, 0)), 0) into v_total_marks
  from jsonb_to_recordset(p_questions) as q(marks numeric, positive_marks numeric, negative_marks numeric);
  update public.exams e set total_marks = v_total_marks,
    negative_marking = exists (select 1 from public.questions q where q.exam_id = v_exam_id and q.negative_marks > 0)
  where e.id = v_exam_id and e.teacher_id = v_teacher_id;
  return v_exam_id;
end;
$$;

create or replace function public.save_exam_paper(p_exam jsonb, p_questions jsonb, p_manual_grading_required boolean)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_exam_id uuid; v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher'
     or nullif(p_exam->>'teacher_id', '')::uuid is distinct from v_teacher_id then raise exception 'Teachers only'; end if;
  v_exam_id := public.save_exam_paper(p_exam, p_questions);
  update public.exams set manual_grading_required = coalesce(p_manual_grading_required, false)
  where id = v_exam_id and teacher_id = v_teacher_id;
  if not found then raise exception 'Exam not found or unauthorized'; end if;
  return v_exam_id;
end;
$$;

create or replace function public.duplicate_exam(p_exam_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_source public.exams%rowtype; v_new_id uuid; v_section record;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  select * into v_source from public.exams where id = p_exam_id and teacher_id = v_teacher_id for share;
  if not found then raise exception 'Exam not found or unauthorized'; end if;
  insert into public.exams (
    teacher_id, batch_id, batch_ids, title, subject, exam_type, board_tag, duration_minutes,
    total_marks, negative_marking, negative_marks_per_wrong, scheduled_at, allow_pyq,
    no_reverse_back, per_question_time_seconds, is_published, status, is_instant,
    manual_grading_required
  ) values (
    v_teacher_id, v_source.batch_id, v_source.batch_ids, left(v_source.title || ' (Copy)', 160),
    v_source.subject, v_source.exam_type, v_source.board_tag, v_source.duration_minutes,
    0, false, v_source.negative_marks_per_wrong, null, v_source.allow_pyq, v_source.no_reverse_back,
    v_source.per_question_time_seconds, false, 'draft', false, v_source.manual_grading_required
  ) returning id into v_new_id;
  insert into public.exam_sections (exam_id, title, instructions, order_index, metadata)
  select v_new_id, s.title, s.instructions, s.order_index, s.metadata
  from public.exam_sections s where s.exam_id = p_exam_id order by s.order_index;
  insert into public.questions (
    exam_id, section_id, question_text, question_type, options, correct_answer, metadata,
    scoring_config, marks, positive_marks, negative_marks, option_images, question_image,
    chapter_tag, difficulty, order_index, is_pyq, section_title
  )
  select v_new_id, new_s.id, q.question_text, q.question_type, q.options, q.correct_answer,
    q.metadata, q.scoring_config, q.marks, q.positive_marks, q.negative_marks,
    q.option_images, q.question_image, q.chapter_tag, q.difficulty, q.order_index, q.is_pyq, q.section_title
  from public.questions q
  left join public.exam_sections old_s on old_s.id = q.section_id
  left join public.exam_sections new_s on new_s.exam_id = v_new_id and new_s.order_index = old_s.order_index
  where q.exam_id = p_exam_id order by q.order_index;
  update public.exams e set
    total_marks = coalesce((select sum(q.positive_marks) from public.questions q where q.exam_id = v_new_id), 0),
    negative_marking = exists (select 1 from public.questions q where q.exam_id = v_new_id and q.negative_marks > 0)
  where e.id = v_new_id;
  return v_new_id;
end;
$$;

create or replace function public.get_teacher_exam_results(p_exam_id uuid default null)
returns table (
  submission_id uuid, exam_id uuid, student_id uuid, student_name text, exam_title text,
  batch_name text, total_score numeric, total_marks numeric, percentage numeric,
  started_at timestamptz, submitted_at timestamptz, tab_switch_count integer,
  grading_status text, results_released_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  return query
  select s.id, e.id, s.student_id, coalesce(u.full_name, 'Student'), e.title,
         coalesce(b.name, '—'), s.total_score, e.total_marks, s.percentage,
         s.started_at, s.submitted_at, s.tab_switch_count, s.grading_status, s.results_released_at
  from public.exam_submissions s
  join public.exams e on e.id = s.exam_id and e.teacher_id = v_teacher_id
  left join public.users u on u.id = s.student_id
  left join public.batches b on b.id = coalesce(e.batch_id, e.batch_ids[1])
  where s.submitted_at is not null and (p_exam_id is null or e.id = p_exam_id)
  order by s.submitted_at desc;
end;
$$;

create or replace function public.get_teacher_result_answers(p_submission_id uuid)
returns table (
  question_id uuid, question_order integer, question_text text, question_type text,
  correct_answer text, student_answer text, is_correct boolean, marks_awarded numeric,
  max_marks numeric, manual_feedback text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if not exists (
    select 1 from public.exam_submissions s join public.exams e on e.id = s.exam_id
    where s.id = p_submission_id and s.submitted_at is not null and e.teacher_id = v_teacher_id
  ) then raise exception 'Submission not found or unauthorized'; end if;
  return query
  select q.id, q.order_index, q.question_text, q.question_type::text, q.correct_answer,
         sa.student_answer,
         case when q.question_type = 'theoretical' and e.manual_grading_required then null else coalesce(sa.is_correct, false) end,
         coalesce(sa.marks_awarded, 0), coalesce(q.positive_marks, q.marks, 0), sa.manual_feedback
  from public.exam_submissions s
  join public.exams e on e.id = s.exam_id
  join public.questions q on q.exam_id = s.exam_id
  left join public.submission_answers sa on sa.submission_id = s.id and sa.question_id = q.id
  where s.id = p_submission_id order by q.order_index;
end;
$$;

create or replace function public.get_teacher_exam_question_analytics(p_exam_id uuid)
returns table (
  question_id uuid, question_order integer, question_text text, question_type text,
  max_marks numeric, response_count bigint, accuracy_pct numeric, pending_manual_count bigint
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if not exists (select 1 from public.exams e where e.id = p_exam_id and e.teacher_id = v_teacher_id) then
    raise exception 'Exam not found or unauthorized';
  end if;
  return query
  select q.id, q.order_index, q.question_text, q.question_type::text,
    coalesce(q.positive_marks, q.marks, 0), count(sa.id),
    round(avg(case
      when q.question_type = 'theoretical' and e.manual_grading_required then
        case when sa.manual_graded_at is null or coalesce(q.positive_marks, q.marks, 0) <= 0 then null
          else (sa.manual_marks_awarded / coalesce(q.positive_marks, q.marks)) * 100 end
      when sa.is_correct then 100::numeric else 0::numeric end), 1),
    count(*) filter (where s.id is not null and e.manual_grading_required
      and q.question_type = 'theoretical' and sa.manual_graded_at is null)
  from public.questions q
  join public.exams e on e.id = q.exam_id and e.teacher_id = v_teacher_id
  left join public.exam_submissions s on s.exam_id = q.exam_id and s.submitted_at is not null
  left join public.submission_answers sa on sa.submission_id = s.id and sa.question_id = q.id
  where q.exam_id = p_exam_id
  group by q.id, q.order_index, q.question_text, q.question_type, q.positive_marks, q.marks, e.manual_grading_required
  order by q.order_index;
end;
$$;

create or replace function public.get_teacher_manual_grading_queue(
  p_exam_id uuid default null, p_include_graded boolean default false
)
returns table (
  submission_id uuid, exam_id uuid, student_id uuid, student_name text, exam_title text,
  question_id uuid, question_order integer, question_text text, correct_answer text,
  student_answer text, max_marks numeric, manual_marks_awarded numeric,
  manual_feedback text, manual_graded_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  return query
  select s.id, e.id, s.student_id, coalesce(u.full_name, 'Student'), e.title,
    q.id, q.order_index, q.question_text, q.correct_answer, sa.student_answer,
    coalesce(q.positive_marks, q.marks, 0), sa.manual_marks_awarded, sa.manual_feedback, sa.manual_graded_at
  from public.exam_submissions s
  join public.exams e on e.id = s.exam_id and e.teacher_id = v_teacher_id
  join public.questions q on q.exam_id = e.id and q.question_type = 'theoretical'
  left join public.submission_answers sa on sa.submission_id = s.id and sa.question_id = q.id
  left join public.users u on u.id = s.student_id
  where s.submitted_at is not null and s.results_released_at is null
    and e.manual_grading_required and (p_exam_id is null or e.id = p_exam_id)
    and (coalesce(p_include_graded, false) or sa.manual_graded_at is null)
  order by s.submitted_at, s.student_id, q.order_index;
end;
$$;

create or replace function public.save_manual_grade(
  p_submission_id uuid, p_question_id uuid, p_marks numeric, p_feedback text default null
)
returns table (total_score numeric, percentage numeric, grading_status text, graded_count integer, total_manual_count integer)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := app.current_user_id(); v_exam public.exams%rowtype;
  v_sub public.exam_submissions%rowtype; v_question public.questions%rowtype;
  v_previous_marks numeric; v_previous_feedback text;
  v_score numeric := 0; v_pct numeric := 0; v_graded integer := 0; v_total integer := 0; v_status text;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  select * into v_sub from public.exam_submissions where id = p_submission_id for update;
  if not found then raise exception 'Submission not found'; end if;
  select * into v_exam from public.exams where id = v_sub.exam_id and teacher_id = v_teacher_id for update;
  if not found or not v_exam.manual_grading_required then raise exception 'Exam not found or manual grading is not enabled'; end if;
  if v_sub.submitted_at is null then raise exception 'Attempt has not been submitted'; end if;
  if v_sub.results_released_at is not null then raise exception 'Released results cannot be changed'; end if;
  select * into v_question from public.questions
  where id = p_question_id and exam_id = v_exam.id and question_type = 'theoretical';
  if not found then raise exception 'Manual-grade question not found'; end if;
  if p_marks is null or p_marks < 0 or p_marks > coalesce(v_question.positive_marks, v_question.marks, 0) then
    raise exception 'Marks must be between 0 and the question maximum';
  end if;
  if char_length(coalesce(p_feedback, '')) > 3000 then raise exception 'Feedback is too long'; end if;
  select sa.manual_marks_awarded, sa.manual_feedback into v_previous_marks, v_previous_feedback
  from public.submission_answers sa where sa.submission_id = p_submission_id and sa.question_id = p_question_id for update;
  insert into public.submission_answers (
    submission_id, question_id, student_answer, is_correct, marks_awarded,
    manual_marks_awarded, manual_feedback, manual_graded_by, manual_graded_at
  ) values (
    p_submission_id, p_question_id, null, null, p_marks, p_marks,
    nullif(btrim(coalesce(p_feedback, '')), ''), v_teacher_id, now()
  ) on conflict (submission_id, question_id) do update set
    marks_awarded = excluded.manual_marks_awarded, manual_marks_awarded = excluded.manual_marks_awarded,
    manual_feedback = excluded.manual_feedback, manual_graded_by = excluded.manual_graded_by,
    manual_graded_at = excluded.manual_graded_at;
  insert into public.submission_grade_events (
    submission_id, question_id, graded_by, previous_marks, new_marks, previous_feedback, new_feedback
  ) values (
    p_submission_id, p_question_id, v_teacher_id, v_previous_marks, p_marks,
    v_previous_feedback, nullif(btrim(coalesce(p_feedback, '')), '')
  );
  select count(*) into v_total from public.questions q where q.exam_id = v_exam.id and q.question_type = 'theoretical';
  select count(*) into v_graded from public.questions q
    join public.submission_answers sa on sa.question_id = q.id and sa.submission_id = p_submission_id
    where q.exam_id = v_exam.id and q.question_type = 'theoretical' and sa.manual_graded_at is not null;
  select coalesce(sum(sa.marks_awarded), 0) into v_score
  from public.questions q left join public.submission_answers sa on sa.submission_id = p_submission_id and sa.question_id = q.id
  where q.exam_id = v_exam.id;
  if v_exam.total_marks > 0 then v_pct := least(100, round((greatest(0, v_score) / v_exam.total_marks) * 100, 2)); end if;
  v_status := case when v_graded >= v_total then 'completed' else 'pending' end;
  update public.exam_submissions set total_score = greatest(0, v_score), percentage = v_pct, grading_status = v_status
  where id = p_submission_id;
  return query select greatest(0, v_score), v_pct, v_status, v_graded, v_total;
end;
$$;

create or replace function public.release_exam_results(p_exam_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_exam public.exams%rowtype; v_released integer;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  select * into v_exam from public.exams where id = p_exam_id and teacher_id = v_teacher_id for update;
  if not found then raise exception 'Exam not found or unauthorized'; end if;
  perform 1 from public.exam_submissions where exam_id = p_exam_id and submitted_at is not null for update;
  if v_exam.manual_grading_required and exists (
    select 1 from public.exam_submissions s
    join public.questions q on q.exam_id = s.exam_id and q.question_type = 'theoretical'
    left join public.submission_answers sa on sa.submission_id = s.id and sa.question_id = q.id
    where s.exam_id = p_exam_id and s.submitted_at is not null and sa.manual_graded_at is null
  ) then raise exception 'Grade every written answer before releasing results'; end if;
  update public.exam_submissions set results_released_at = coalesce(results_released_at, now())
  where exam_id = p_exam_id and submitted_at is not null;
  get diagnostics v_released = row_count;
  return v_released;
end;
$$;

create or replace function public.get_teacher_live_exam(p_exam_id uuid)
returns table (
  student_id uuid, student_name text, submission_id uuid, student_status text,
  started_at timestamptz, submitted_at timestamptz, server_end_time timestamptz,
  last_seen_at timestamptz, answered_count bigint, question_count bigint, tab_switch_count integer
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_exam public.exams%rowtype;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  select * into v_exam from public.exams
  where id = p_exam_id and teacher_id = v_teacher_id and is_published and status in ('scheduled', 'active');
  if not found then raise exception 'Live test not found or unauthorized'; end if;
  return query
  with eligible_students as (
    select distinct be.student_id from public.batch_enrollments be
    where be.is_active and (be.batch_id = v_exam.batch_id or be.batch_id = any(coalesce(v_exam.batch_ids, '{}'::uuid[])))
  ), question_totals as (select count(*)::bigint as total from public.questions q where q.exam_id = v_exam.id)
  select es.student_id, coalesce(u.full_name, 'Student'), s.id,
    case when s.submitted_at is not null then 'submitted' when s.id is null then 'not_joined'
      when h.last_seen_at >= now() - interval '90 seconds' then 'answering' else 'connection_lost' end,
    s.started_at, s.submitted_at, s.server_end_time, h.last_seen_at,
    coalesce(answer_totals.answered, 0), question_totals.total, coalesce(s.tab_switch_count, 0)
  from eligible_students es
  left join public.users u on u.id = es.student_id
  left join public.exam_submissions s on s.exam_id = v_exam.id and s.student_id = es.student_id
  left join public.exam_session_heartbeats h on h.submission_id = s.id
  left join lateral (
    select count(*)::bigint as answered from public.submission_answers sa
    where sa.submission_id = s.id and nullif(btrim(coalesce(sa.student_answer, '')), '') is not null
  ) answer_totals on true
  cross join question_totals
  order by u.full_name nulls last, es.student_id;
end;
$$;

create or replace function public.extend_live_exam_time(p_exam_id uuid, p_minutes integer)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_updated integer;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if p_minutes is null or p_minutes not between 1 and 120 then raise exception 'Extension must be between 1 and 120 minutes'; end if;
  perform 1 from public.exams where id = p_exam_id and teacher_id = v_teacher_id and is_published and status = 'active' for update;
  if not found then raise exception 'Active test not found or unauthorized'; end if;
  update public.exam_submissions set server_end_time = greatest(server_end_time, now()) + make_interval(mins => p_minutes)
  where exam_id = p_exam_id and submitted_at is null;
  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

create or replace function public.end_live_exam(p_exam_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_submission_id uuid; v_ended integer := 0;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  perform 1 from public.exams where id = p_exam_id and teacher_id = v_teacher_id and is_published and status = 'active' for update;
  if not found then raise exception 'Active test not found or unauthorized'; end if;
  for v_submission_id in
    select s.id from public.exam_submissions s where s.exam_id = p_exam_id and s.submitted_at is null for update
  loop
    update public.exam_submissions set is_late = (server_end_time < now()), server_end_time = now()
    where id = v_submission_id;
    perform app_private.grade_submission_core(v_submission_id);
    v_ended := v_ended + 1;
  end loop;
  update public.exams set status = 'completed', ends_at = coalesce(ends_at, now()) where id = p_exam_id;
  return v_ended;
end;
$$;

create or replace function public.create_paper_import_job(p_source_file_name text, p_questions jsonb)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := app.current_user_id(); v_job_id uuid; v_question jsonb; v_ordinal integer := 0;
  v_issues text[]; v_type text; v_positive_marks text; v_negative_marks text;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if char_length(btrim(coalesce(p_source_file_name, ''))) not between 1 and 255 then raise exception 'Invalid file name'; end if;
  if jsonb_typeof(p_questions) is distinct from 'array' then raise exception 'Questions must be a JSON array'; end if;
  if jsonb_array_length(p_questions) not between 1 and 200 then raise exception 'Extract between 1 and 200 questions'; end if;
  insert into public.paper_import_jobs (teacher_id, source_file_name)
  values (v_teacher_id, left(btrim(p_source_file_name), 255)) returning id into v_job_id;
  for v_question in select value from jsonb_array_elements(p_questions) loop
    v_ordinal := v_ordinal + 1;
    if jsonb_typeof(v_question) is distinct from 'object' then raise exception 'Invalid extracted question'; end if;
    v_type := v_question->>'question_type';
    v_positive_marks := coalesce(nullif(btrim(v_question->>'positive_marks'), ''), nullif(btrim(v_question->>'marks'), ''));
    v_negative_marks := nullif(btrim(v_question->>'negative_marks'), '');
    v_issues := array[]::text[];
    if char_length(btrim(coalesce(v_question->>'question_text', ''))) = 0 then v_issues := array_append(v_issues, 'Question text is missing.'); end if;
    if v_type is null or v_type not in ('mcq', 'msq', 'true_false', 'numerical', 'numerical_range', 'theoretical', 'game') then
      v_issues := array_append(v_issues, 'Choose a supported question type.');
    end if;
    if v_positive_marks is null or char_length(v_positive_marks) > 16 or v_positive_marks !~ '^[0-9]+([.][0-9]+)?$' then
      v_issues := array_append(v_issues, 'Marks must be a positive number.');
    elsif v_positive_marks::numeric <= 0 then
      v_issues := array_append(v_issues, 'Marks must be a positive number.');
    end if;
    if v_negative_marks is not null then
      if char_length(v_negative_marks) > 16 or v_negative_marks !~ '^[0-9]+([.][0-9]+)?$' then
        v_issues := array_append(v_issues, 'Negative marks must be a non-negative number.');
      elsif v_negative_marks::numeric < 0 then
        v_issues := array_append(v_issues, 'Negative marks must be a non-negative number.');
      end if;
    end if;
    if v_type in ('mcq', 'msq') then
      if jsonb_typeof(v_question->'options') is distinct from 'array' then
        v_issues := array_append(v_issues, 'Add at least two choices.');
      elsif jsonb_array_length(v_question->'options') < 2 then
        v_issues := array_append(v_issues, 'Add at least two choices.');
      end if;
    end if;
    if v_type in ('mcq', 'msq', 'true_false', 'numerical', 'numerical_range')
       and char_length(btrim(coalesce(v_question->>'correct_answer', ''))) = 0 then
      v_issues := array_append(v_issues, 'Add the correct answer before approval.');
    end if;
    insert into public.paper_import_items (job_id, ordinal, question_json, issue_list, review_state)
    values (v_job_id, v_ordinal, v_question, v_issues, 'needs_review');
  end loop;
  update public.paper_import_jobs set status = case
    when exists (select 1 from public.paper_import_items i where i.job_id = v_job_id and i.review_state = 'needs_review') then 'needs_review'
    else 'reviewed' end where id = v_job_id;
  return v_job_id;
end;
$$;

create or replace function public.get_teacher_paper_import_jobs()
returns table (job_id uuid, source_file_name text, job_status text, item_count integer, approved_count integer, created_at timestamptz, committed_exam_id uuid)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  return query
  select j.id, j.source_file_name, j.status, count(i.id)::integer,
    count(i.id) filter (where i.review_state = 'approved')::integer, j.created_at, j.committed_exam_id
  from public.paper_import_jobs j left join public.paper_import_items i on i.job_id = j.id
  where j.teacher_id = v_teacher_id and j.expires_at > now()
  group by j.id order by j.created_at desc;
end;
$$;

create or replace function public.get_teacher_paper_import_job(p_job_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_job public.paper_import_jobs%rowtype; v_result jsonb;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  select * into v_job from public.paper_import_jobs where id = p_job_id and teacher_id = v_teacher_id and expires_at > now();
  if not found then raise exception 'Paper import not found or expired'; end if;
  select jsonb_build_object(
    'job_id', v_job.id, 'source_file_name', v_job.source_file_name, 'job_status', v_job.status,
    'committed_exam_id', v_job.committed_exam_id,
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'item_id', i.id, 'ordinal', i.ordinal, 'question', i.question_json,
      'issues', i.issue_list, 'review_state', i.review_state
    ) order by i.ordinal) filter (where i.id is not null), '[]'::jsonb)
  ) into v_result from public.paper_import_items i where i.job_id = v_job.id;
  if v_result is null then
    v_result := jsonb_build_object('job_id', v_job.id, 'source_file_name', v_job.source_file_name,
      'job_status', v_job.status, 'committed_exam_id', v_job.committed_exam_id, 'items', '[]'::jsonb);
  end if;
  return v_result;
end;
$$;

create or replace function public.update_teacher_paper_import_item(
  p_job_id uuid, p_item_id uuid, p_review_state text, p_question jsonb
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := app.current_user_id(); v_type text := p_question->>'question_type';
  v_positive_marks text := coalesce(nullif(btrim(p_question->>'positive_marks'), ''), nullif(btrim(p_question->>'marks'), ''));
  v_negative_marks text := nullif(btrim(p_question->>'negative_marks'), '');
  v_state text; v_issues text[] := array[]::text[];
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if p_review_state not in ('approved', 'rejected', 'needs_review') then raise exception 'Invalid review state'; end if;
  if jsonb_typeof(p_question) is distinct from 'object' or pg_column_size(p_question) > 50000 then raise exception 'Invalid question content'; end if;
  if char_length(btrim(coalesce(p_question->>'question_text', ''))) = 0 then v_issues := array_append(v_issues, 'Question text is missing.'); end if;
  if v_type is null or v_type not in ('mcq', 'msq', 'true_false', 'numerical', 'numerical_range', 'theoretical', 'game') then
    v_issues := array_append(v_issues, 'Choose a supported question type.');
  end if;
  if v_positive_marks is null or char_length(v_positive_marks) > 16 or v_positive_marks !~ '^[0-9]+([.][0-9]+)?$' then
    v_issues := array_append(v_issues, 'Marks must be a positive number.');
  elsif v_positive_marks::numeric <= 0 then
    v_issues := array_append(v_issues, 'Marks must be a positive number.');
  end if;
  if v_negative_marks is not null then
    if char_length(v_negative_marks) > 16 or v_negative_marks !~ '^[0-9]+([.][0-9]+)?$' then
      v_issues := array_append(v_issues, 'Negative marks must be a non-negative number.');
    elsif v_negative_marks::numeric < 0 then
      v_issues := array_append(v_issues, 'Negative marks must be a non-negative number.');
    end if;
  end if;
  if v_type in ('mcq', 'msq') then
    if jsonb_typeof(p_question->'options') is distinct from 'array' then
      v_issues := array_append(v_issues, 'Add at least two choices.');
    elsif jsonb_array_length(p_question->'options') < 2 then
      v_issues := array_append(v_issues, 'Add at least two choices.');
    end if;
  end if;
  if v_type in ('mcq', 'msq', 'true_false', 'numerical', 'numerical_range')
     and char_length(btrim(coalesce(p_question->>'correct_answer', ''))) = 0 then
    v_issues := array_append(v_issues, 'Add the correct answer before approval.');
  end if;
  if p_review_state = 'approved' and cardinality(v_issues) > 0 then raise exception 'Fix validation issues before approving this question'; end if;
  update public.paper_import_items i set question_json = p_question,
    issue_list = case when p_review_state = 'rejected' then i.issue_list else v_issues end,
    review_state = p_review_state, reviewed_at = now()
  from public.paper_import_jobs j
  where i.id = p_item_id and i.job_id = p_job_id and j.id = i.job_id
    and j.teacher_id = v_teacher_id and j.status <> 'committed'
  returning i.review_state into v_state;
  if v_state is null then raise exception 'Import item not found, committed, or unauthorized'; end if;
  update public.paper_import_jobs j set status = case
    when exists (select 1 from public.paper_import_items i where i.job_id = j.id and i.review_state = 'needs_review') then 'needs_review'
    else 'reviewed' end where j.id = p_job_id and j.teacher_id = v_teacher_id;
  return v_state;
end;
$$;

create or replace function public.commit_teacher_paper_import(
  p_job_id uuid, p_batch_id uuid, p_title text, p_subject text,
  p_duration_minutes integer, p_manual_grading_required boolean
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := app.current_user_id(); v_job public.paper_import_jobs%rowtype;
  v_exam jsonb; v_questions jsonb; v_exam_id uuid;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if not exists (select 1 from public.batches b where b.id = p_batch_id and b.teacher_id = v_teacher_id and b.is_active) then
    raise exception 'Batch not found or inactive';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'Test title must be 1-120 characters'; end if;
  if char_length(coalesce(p_subject, '')) > 120 then raise exception 'Subject is too long'; end if;
  if p_duration_minutes not between 1 and 480 then raise exception 'Duration must be between 1 and 480 minutes'; end if;
  select * into v_job from public.paper_import_jobs where id = p_job_id and teacher_id = v_teacher_id and expires_at > now() for update;
  if not found or v_job.status = 'committed' then raise exception 'Paper import not found, expired, or already committed'; end if;
  if not exists (select 1 from public.paper_import_items i where i.job_id = p_job_id and i.review_state = 'approved') then raise exception 'Approve at least one question'; end if;
  if exists (select 1 from public.paper_import_items i where i.job_id = p_job_id and i.review_state = 'needs_review') then
    raise exception 'Review every flagged question before creating the draft';
  end if;
  select jsonb_agg(jsonb_build_object(
    'id', gen_random_uuid(), 'question_text', i.question_json->>'question_text',
    'question_image', i.question_json->>'question_image', 'question_type', i.question_json->>'question_type',
    'options', case when i.question_json->>'question_type' in ('mcq', 'msq') then i.question_json->'options' else '[]'::jsonb end,
    'option_images', i.question_json->'option_images', 'correct_answer', nullif(i.question_json->>'correct_answer', ''),
    'metadata', coalesce(i.question_json->'metadata', '{}'::jsonb),
    'scoring_config', coalesce(i.question_json->'scoring_config', '{}'::jsonb),
    'marks', coalesce(nullif(i.question_json->>'positive_marks', '')::numeric, nullif(i.question_json->>'marks', '')::numeric, 1),
    'positive_marks', coalesce(nullif(i.question_json->>'positive_marks', '')::numeric, nullif(i.question_json->>'marks', '')::numeric, 1),
    'negative_marks', coalesce(nullif(i.question_json->>'negative_marks', '')::numeric, 0),
    'difficulty', coalesce(i.question_json->>'difficulty', 'medium'), 'is_pyq', false,
    'section_title', i.question_json->>'section_title', 'order_index', i.ordinal - 1
  ) order by i.ordinal) into v_questions
  from public.paper_import_items i where i.job_id = p_job_id and i.review_state = 'approved';
  v_exam := jsonb_build_object(
    'teacher_id', v_teacher_id, 'batch_id', p_batch_id, 'batch_ids', jsonb_build_array(p_batch_id),
    'title', btrim(p_title), 'subject', nullif(btrim(coalesce(p_subject, '')), ''),
    'duration_minutes', p_duration_minutes, 'total_marks', 0, 'scheduled_at', null,
    'is_instant', false, 'instant_expires_at', null, 'allow_pyq', false,
    'no_reverse_back', false, 'per_question_time_seconds', null, 'negative_marking', false,
    'negative_marks_per_wrong', 0, 'is_published', false, 'status', 'draft', 'exam_type', 'test',
    'board_tag', null, 'manual_grading_required', coalesce(p_manual_grading_required, false)
  );
  v_exam_id := public.save_exam_paper(v_exam, v_questions, coalesce(p_manual_grading_required, false));
  update public.paper_import_jobs set status = 'committed', committed_exam_id = v_exam_id where id = p_job_id and teacher_id = v_teacher_id;
  return v_exam_id;
end;
$$;


