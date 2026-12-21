begin;

select plan(12);
set local role postgres;

insert into public.users (id, clerk_user_id, full_name, role, email) values
  ('00000000-0000-0000-0000-000000000101'::uuid, 'user_fixture_00000000000000000000000000000101', 'X2 Teacher', 'teacher', 'x2-teacher@example.test'),
  ('00000000-0000-0000-0000-000000000102'::uuid, 'user_fixture_00000000000000000000000000000102', 'X2 Student', 'student', 'x2-student@example.test'),
  ('00000000-0000-0000-0000-000000000103'::uuid, 'user_fixture_00000000000000000000000000000103', 'X2 Other Teacher', 'teacher', 'x2-other-teacher@example.test')
on conflict (id) do nothing;
insert into public.batches (id, teacher_id, name, join_code)
values
  ('00000000-0000-0000-0000-000000000110', '00000000-0000-0000-0000-000000000101', 'X2 batch', 'X2BATCH'),
  ('00000000-0000-0000-0000-000000000111', '00000000-0000-0000-0000-000000000103', 'X2 other batch', 'X2OTHER')
on conflict (id) do nothing;
insert into public.batch_enrollments (id, batch_id, student_id, is_active)
values ('00000000-0000-0000-0000-000000000120', '00000000-0000-0000-0000-000000000110', '00000000-0000-0000-0000-000000000102', true)
on conflict (id) do nothing;

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000101', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000101","role":"authenticated"}', false);

insert into public.exams (id, batch_id, teacher_id, title, duration_minutes, total_marks, exam_key, exam_pin, is_published, status)
values ('00000000-0000-0000-0000-000000000130', '00000000-0000-0000-0000-000000000110', '00000000-0000-0000-0000-000000000101', 'X2 exam', 30, 1, 'SECRETKEY', '4321', true, 'active')
on conflict (id) do nothing;
insert into public.exams (id, batch_id, teacher_id, title, duration_minutes, total_marks, scheduled_at, exam_key, exam_pin, is_published, status)
values ('00000000-0000-0000-0000-000000000131', '00000000-0000-0000-0000-000000000110', '00000000-0000-0000-0000-000000000101', 'X2 unpublished draft', 30, 1, now() + interval '1 day', 'DRAFTKEY', '9876', false, 'scheduled')
on conflict (id) do nothing;
insert into public.questions (id, exam_id, question_text, correct_answer, positive_marks)
values
  ('00000000-0000-0000-0000-000000000140', '00000000-0000-0000-0000-000000000130', 'X2 question', 'correct', 1),
  ('00000000-0000-0000-0000-000000000141', '00000000-0000-0000-0000-000000000130', 'X2 unanswered question', 'correct', 1)
on conflict (id) do nothing;
insert into public.exam_submissions (id, exam_id, student_id, server_end_time, total_score)
values ('00000000-0000-0000-0000-000000000150', '00000000-0000-0000-0000-000000000130', '00000000-0000-0000-0000-000000000102', now() + interval '30 minutes', 1)
on conflict (id) do nothing;
insert into public.submission_answers (submission_id, question_id, student_answer, is_correct, marks_awarded)
values ('00000000-0000-0000-0000-000000000150', '00000000-0000-0000-0000-000000000140', 'correct', true, 1)
on conflict (submission_id, question_id) do nothing;

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000101', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000101","role":"authenticated"}', false);
set local role authenticated;

select throws_ok(
  $$update public.exams set batch_ids = array['00000000-0000-0000-0000-000000000111'::uuid] where id = '00000000-0000-0000-0000-000000000130'::uuid$$,
  'P0001'::char(5), 'Every exam batch must belong to the authenticated teacher'::text,
  'teacher cannot expand exam visibility to another teacher batch'
);

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000102', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000102","role":"authenticated"}', false);

select is_empty(
  $$select correct_answer from public.questions where exam_id = '00000000-0000-0000-0000-000000000130'::uuid$$,
  'student RLS blocks direct reads of answer-key rows'
);
select is_empty(
  $$select exam_key, exam_pin from public.exams where id = '00000000-0000-0000-0000-000000000130'::uuid$$,
  'student RLS blocks direct reads of exam key and PIN rows'
);
select is((select count(*)::integer from public.student_exams_view where id = '00000000-0000-0000-0000-000000000130'::uuid), 1,
  'enrolled student can read published exam through safe view');
select is_empty(
  $$select id from public.student_exams_view where id = '00000000-0000-0000-0000-000000000131'::uuid$$,
  'unpublished scheduled exam is not exposed to the student calendar source');
select ok(not exists (
  select 1 from information_schema.columns
  where table_schema = 'public' and table_name = 'student_exams_view' and column_name in ('exam_key', 'exam_pin')
), 'student exam view has no key or PIN columns');
select is_empty(
  $$select * from public.student_answer_review_view where submission_id = '00000000-0000-0000-0000-000000000150'::uuid$$,
  'answer review is empty before submission'
);
select is_empty(
  $$select * from public.student_result_view where submission_id = '00000000-0000-0000-0000-000000000150'::uuid$$,
  'results include submitted attempts only'
);

set local role postgres;
update public.exam_submissions set submitted_at = now()
  , results_released_at = now()
where id = '00000000-0000-0000-0000-000000000150'::uuid;
set local role authenticated;
select is((select count(*)::integer from public.student_answer_review_view where submission_id = '00000000-0000-0000-0000-000000000150'::uuid), 2,
  'review reveals answer only after submission');
select ok(exists (
  select 1 from public.student_answer_review_view
  where submission_id = '00000000-0000-0000-0000-000000000150'::uuid
    and question_id = '00000000-0000-0000-0000-000000000141'::uuid
    and student_answer is null and marks_awarded = 0
), 'answer review includes unanswered questions with zero marks');
select is((select count(*)::integer from public.student_result_view where submission_id = '00000000-0000-0000-0000-000000000150'::uuid), 1,
  'student sees own submitted result');
select ok(not has_table_privilege(current_user, 'public.exam_submissions', 'UPDATE'),
  'students have no direct update privilege on attempt rows');

select * from finish();
rollback;
