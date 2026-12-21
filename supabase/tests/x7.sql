begin;
select plan(10);
set local role postgres;

insert into auth.users (id, aud, role, email, encrypted_password, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000701', 'authenticated', 'authenticated', 'x7-teacher@example.test', '', '{"role":"teacher"}'::jsonb)
on conflict (id) do nothing;
insert into public.users (id, clerk_user_id, full_name, role, email)
values ('00000000-0000-0000-0000-000000000701', '00000000-0000-0000-0000-000000000701', 'X7 Teacher', 'teacher', 'x7-teacher@example.test')
on conflict (id) do nothing;
insert into public.batches (id, teacher_id, name, join_code)
values ('00000000-0000-0000-0000-000000000710', '00000000-0000-0000-0000-000000000701', 'X7 batch', 'X7CODE')
on conflict (id) do nothing;
insert into public.exams (id, teacher_id, batch_id, batch_ids, title, duration_minutes)
values ('00000000-0000-0000-0000-000000000711', '00000000-0000-0000-0000-000000000701', '00000000-0000-0000-0000-000000000710', array['00000000-0000-0000-0000-000000000710'::uuid], 'X7 original', 60)
on conflict (id) do nothing;
insert into public.questions (id, exam_id, question_text, question_type, options, correct_answer, positive_marks, order_index)
values
  ('00000000-0000-0000-0000-000000000712', '00000000-0000-0000-0000-000000000711', 'Old question', 'mcq', '["A","B"]', 'A', 3, 0),
  ('00000000-0000-0000-0000-000000000713', '00000000-0000-0000-0000-000000000711', 'Removed question', 'mcq', '["A","B"]', 'A', 2, 1)
on conflict (id) do nothing;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000701', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000701","role":"authenticated"}', false);
set local role authenticated;

select is(public.save_exam_paper(
  '{"id":"00000000-0000-0000-0000-000000000711","teacher_id":"00000000-0000-0000-0000-000000000701","batch_id":"00000000-0000-0000-0000-000000000710","batch_ids":["00000000-0000-0000-0000-000000000710"],"title":"X7 saved","duration_minutes":45}'::jsonb,
  '[{"id":"00000000-0000-0000-0000-000000000712","question_text":"Updated question","question_type":"mcq","options":["A","B"],"correct_answer":"A","positive_marks":4,"negative_marks":0,"order_index":0}]'::jsonb
), '00000000-0000-0000-0000-000000000711'::uuid, 'save RPC returns existing exam id');
select is((select total_marks from public.exams where id = '00000000-0000-0000-0000-000000000711'), 4::numeric, 'save RPC recomputes total marks');
select is((select count(*)::integer from public.questions where exam_id = '00000000-0000-0000-0000-000000000711'), 1, 'save RPC removes questions omitted from paper');

select throws_ok(
  $$select public.save_exam_paper('{"id":"00000000-0000-0000-0000-000000000711","teacher_id":"00000000-0000-0000-0000-000000000701","batch_id":"00000000-0000-0000-0000-000000000710","batch_ids":["00000000-0000-0000-0000-000000000710"],"title":"must rollback","duration_minutes":45}'::jsonb,'[{"question_text":"Bad type","question_type":"unknown","positive_marks":1}]'::jsonb)$$,
  'P0001'::char(5), 'One or more questions have invalid content or scoring'::text,
  'invalid question rolls back complete exam save'
);
select is((select title from public.exams where id = '00000000-0000-0000-0000-000000000711'), 'X7 saved'::text, 'failed save leaves previous exam unchanged');

set local role postgres;
insert into auth.users (id, aud, role, email, encrypted_password, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000714', 'authenticated', 'authenticated', 'x7-student@example.test', '', '{"role":"student"}'::jsonb)
on conflict (id) do nothing;
insert into public.users (id, clerk_user_id, full_name, role, email)
values ('00000000-0000-0000-0000-000000000714', '00000000-0000-0000-0000-000000000714', 'X7 Student', 'student', 'x7-student@example.test')
on conflict (id) do nothing;
insert into public.exam_submissions (id, exam_id, student_id, server_end_time, total_score)
values ('00000000-0000-0000-0000-000000000715', '00000000-0000-0000-0000-000000000711', '00000000-0000-0000-0000-000000000714', now() + interval '30 minutes', 0)
on conflict (id) do nothing;
set local role authenticated;

select throws_ok(
  $$select public.save_exam_paper('{"id":"00000000-0000-0000-0000-000000000711","teacher_id":"00000000-0000-0000-0000-000000000701","batch_id":"00000000-0000-0000-0000-000000000710","batch_ids":["00000000-0000-0000-0000-000000000710"],"title":"must not save","duration_minutes":45}'::jsonb,'[{"id":"00000000-0000-0000-0000-000000000712","question_text":"Updated question","question_type":"mcq","options":["A","B"],"correct_answer":"A","positive_marks":4,"negative_marks":0,"order_index":0}]'::jsonb)$$,
  'P0001'::char(5), 'Exam already attempted. Duplicate it to change questions.'::text,
  'save RPC locks a paper after any submission exists'
);
select throws_ok(
  $$delete from public.questions where id = '00000000-0000-0000-0000-000000000712'::uuid$$,
  'P0001'::char(5), 'Exam already attempted. Duplicate it to change questions.'::text,
  'question-bank deletion is blocked after a submission'
);

select lives_ok(
  $$select public.duplicate_exam('00000000-0000-0000-0000-000000000711')$$,
  'teacher can duplicate own exam using RPC'
);
select is((select count(*)::integer from public.exams where title = 'X7 saved (Copy)' and teacher_id = auth.uid()), 1,
  'duplicate RPC creates a draft copy');
select is((select count(*)::integer from public.questions q join public.exams e on e.id = q.exam_id where e.title = 'X7 saved (Copy)' and e.teacher_id = auth.uid()), 1,
  'duplicate RPC copies the complete question paper');

select * from finish();
rollback;
