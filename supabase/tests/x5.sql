begin;
select plan(11);
set local role postgres;

insert into public.users (id, clerk_user_id, full_name, role, email) values
  ('00000000-0000-0000-0000-000000000501'::uuid, 'user_fixture_00000000000000000000000000000501', 'X5 Teacher', 'teacher', 'x5-teacher@example.test'),
  ('00000000-0000-0000-0000-000000000502'::uuid, 'user_fixture_00000000000000000000000000000502', 'X5 Student', 'student', 'x5-student@example.test')
on conflict (id) do nothing;
insert into public.batches (id, teacher_id, name, join_code)
values ('00000000-0000-0000-0000-000000000510', '00000000-0000-0000-0000-000000000501', 'X5 grading batch', 'X5GRADE')
on conflict (id) do nothing;
insert into public.batch_enrollments (id, batch_id, student_id, is_active)
values ('00000000-0000-0000-0000-000000000520', '00000000-0000-0000-0000-000000000510', '00000000-0000-0000-0000-000000000502', true)
on conflict (id) do nothing;

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000501', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000501","role":"authenticated"}', false);

insert into public.exams (id, batch_id, teacher_id, title, duration_minutes, total_marks, manual_grading_required, is_published, status)
values ('00000000-0000-0000-0000-000000000530', '00000000-0000-0000-0000-000000000510', '00000000-0000-0000-0000-000000000501', 'X5 manual grading', 30, 12, true, true, 'completed')
on conflict (id) do nothing;
insert into public.questions (id, exam_id, question_text, question_type, correct_answer, positive_marks, order_index)
values
  ('00000000-0000-0000-0000-000000000540', '00000000-0000-0000-0000-000000000530', 'Explain the method', 'theoretical', null, 6, 0),
  ('00000000-0000-0000-0000-000000000541', '00000000-0000-0000-0000-000000000530', 'Explain the result', 'theoretical', null, 4, 1),
  ('00000000-0000-0000-0000-000000000542', '00000000-0000-0000-0000-000000000530', 'Choose A', 'mcq', 'A', 2, 2)
on conflict (id) do nothing;
insert into public.exam_submissions (id, exam_id, student_id, server_end_time, total_score, percentage, submitted_at, grading_status)
values ('00000000-0000-0000-0000-000000000550', '00000000-0000-0000-0000-000000000530', '00000000-0000-0000-0000-000000000502', now() - interval '1 minute', 2, 16.67, now(), 'pending')
on conflict (id) do nothing;
insert into public.submission_answers (submission_id, question_id, student_answer, is_correct, marks_awarded)
values
  ('00000000-0000-0000-0000-000000000550', '00000000-0000-0000-0000-000000000540', 'My method', null, 0),
  ('00000000-0000-0000-0000-000000000550', '00000000-0000-0000-0000-000000000542', 'A', true, 2)
on conflict (submission_id, question_id) do nothing;

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000501', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000501","role":"authenticated"}', false);
set local role authenticated;

select is((select count(*)::integer from public.get_teacher_manual_grading_queue(null, false)), 2,
  'teacher sees both ungraded written responses in the queue');
select is((select grading_status from public.save_manual_grade(
  '00000000-0000-0000-0000-000000000550'::uuid,
  '00000000-0000-0000-0000-000000000540'::uuid, 5, 'Clear reasoning.'
)), 'pending'::text, 'partial manual grading keeps results pending');
select throws_ok(
  $$select public.release_exam_results('00000000-0000-0000-0000-000000000530'::uuid)$$,
  'P0001'::char(5), 'Grade every written answer before releasing results'::text,
  'results cannot be released while a written answer remains ungraded'
);
select is((select total_score from public.save_manual_grade(
  '00000000-0000-0000-0000-000000000550'::uuid,
  '00000000-0000-0000-0000-000000000541'::uuid, 3, 'Good application.'
)), 10::numeric, 'manual grades combine with the automatic score');
select is((select count(*)::integer from public.submission_grade_events where submission_id = '00000000-0000-0000-0000-000000000550'::uuid), 2,
  'each manual grading action creates an audit event');

set local role postgres;
select throws_ok(
  $$update public.submission_grade_events set new_feedback = 'rewritten' where submission_id = '00000000-0000-0000-0000-000000000550'::uuid$$,
  'P0001'::char(5), 'Exam attempt audit events are append-only'::text,
  'manual-grading audit events cannot be rewritten'
);
set local role authenticated;
select is(public.release_exam_results('00000000-0000-0000-0000-000000000530'::uuid), 1,
  'teacher explicitly releases the completed result');

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000502', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000502","role":"authenticated"}', false);
select throws_ok(
  $$select * from public.save_manual_grade('00000000-0000-0000-0000-000000000550'::uuid, '00000000-0000-0000-0000-000000000540'::uuid, 6, null)$$,
  'P0001'::char(5), 'Teachers only'::text,
  'students cannot invoke teacher grading even with an authenticated JWT'
);
select is((select total_score from public.student_result_view where submission_id = '00000000-0000-0000-0000-000000000550'::uuid), 10::numeric,
  'student sees the score only after explicit result release');
select is((select teacher_feedback from public.student_answer_review_view
  where submission_id = '00000000-0000-0000-0000-000000000550'::uuid
    and question_id = '00000000-0000-0000-0000-000000000540'::uuid), 'Clear reasoning.'::text,
  'released answer review includes teacher feedback');
select is((select count(*)::integer from public.get_teacher_manual_grading_queue(null, false)), 0,
  'released responses leave the manual grading queue');

set local role postgres;
select * from finish();
rollback;
