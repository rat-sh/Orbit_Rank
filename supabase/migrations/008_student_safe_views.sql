-- Student-facing reads are claim-scoped. Answer keys appear only after release.

create view public.student_exams_view as
select
  e.id, e.batch_id, e.batch_ids, e.teacher_id, e.title, e.subject, e.exam_type,
  e.board_tag, e.duration_minutes, e.total_marks, e.negative_marking,
  e.negative_marks_per_wrong, e.is_published, e.status, e.allow_pyq,
  e.no_reverse_back, e.per_question_time_seconds, e.is_instant,
  e.instant_expires_at, e.scheduled_at, e.created_at, e.ends_at,
  b.name as batch_name, e.manual_grading_required
from public.exams e
left join public.batches b on b.id = coalesce(e.batch_id, e.batch_ids[1])
where app.current_user_role() = 'student'
  and e.is_published
  and exists (
    select 1 from public.batch_enrollments be
    where be.student_id = app.current_user_id() and be.is_active
      and (be.batch_id = e.batch_id or be.batch_id = any(coalesce(e.batch_ids, '{}'::uuid[])))
  );

create view public.student_questions_view as
select
  q.id, q.exam_id, q.question_text, q.question_type, q.options, q.marks,
  q.positive_marks, q.negative_marks, q.option_images, q.question_image,
  q.chapter_tag, q.difficulty, q.order_index, q.is_pyq, q.section_title
from public.questions q
where app.current_user_role() = 'student'
  and exists (
    select 1 from public.exam_submissions s
    where s.exam_id = q.exam_id
      and s.student_id = app.current_user_id()
      and s.submitted_at is null
      and s.server_end_time is not null
      and now() < s.server_end_time
  );

create view public.student_result_view as
select
  s.id as submission_id, s.exam_id, e.title as exam_title,
  s.total_score, e.total_marks, s.started_at, s.submitted_at, s.percentage,
  b.name as batch_name
from public.exam_submissions s
join public.exams e on e.id = s.exam_id
left join public.batches b on b.id = coalesce(e.batch_id, e.batch_ids[1])
where app.current_user_role() = 'student'
  and s.student_id = app.current_user_id()
  and s.submitted_at is not null
  and s.results_released_at is not null;

create view public.student_answer_review_view as
select
  s.id as submission_id, q.id as question_id, q.question_text, q.question_type,
  q.correct_answer, sa.student_answer,
  case when q.question_type = 'theoretical' and e.manual_grading_required
       then null else coalesce(sa.is_correct, false) end as is_correct,
  coalesce(sa.marks_awarded, 0) as marks_awarded,
  q.positive_marks as max_marks, sa.manual_feedback as teacher_feedback
from public.exam_submissions s
join public.questions q on q.exam_id = s.exam_id
join public.exams e on e.id = s.exam_id
left join public.submission_answers sa
  on sa.submission_id = s.id and sa.question_id = q.id
where app.current_user_role() = 'student'
  and s.student_id = app.current_user_id()
  and s.submitted_at is not null
  and s.results_released_at is not null;

