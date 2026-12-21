begin;

select plan(17);
set local role postgres;

insert into public.users (id, clerk_user_id, full_name, role, email, phone) values
  ('00000000-0000-0000-0000-000000000201'::uuid, 'user_fixture_00000000000000000000000000000201', 'X4 Teacher', 'teacher', 'x4-teacher@example.test', null),
  ('00000000-0000-0000-0000-000000000204'::uuid, 'user_fixture_00000000000000000000000000000204', 'X4 Other Teacher', 'teacher', 'x4-other-teacher@example.test', null),
  ('00000000-0000-0000-0000-000000000202'::uuid, 'user_fixture_00000000000000000000000000000202', 'X4 Student', 'student', 'x4-student@example.test', '1234567890'),
  ('00000000-0000-0000-0000-000000000203'::uuid, 'user_fixture_00000000000000000000000000000203', 'X4 Outsider', 'student', 'x4-outsider@example.test', null)
on conflict (id) do nothing;
insert into public.batches (id, teacher_id, name, join_code)
values
  ('00000000-0000-0000-0000-000000000210', '00000000-0000-0000-0000-000000000201', 'X4 batch', 'X4CODE'),
  ('00000000-0000-0000-0000-000000000214', '00000000-0000-0000-0000-000000000204', 'X4 other batch', 'X4OTHER')
on conflict (id) do nothing;
insert into public.batch_enrollments (id, batch_id, student_id, is_active)
values ('00000000-0000-0000-0000-000000000220', '00000000-0000-0000-0000-000000000210', '00000000-0000-0000-0000-000000000202', true)
on conflict (id) do update set is_active = true;
insert into public.calendar_schedules (id, teacher_id, batch_id, subject, schedule_date, start_time)
values
  ('00000000-0000-0000-0000-000000000230', '00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000210', 'Physics class', current_date, time '10:00'),
  ('00000000-0000-0000-0000-000000000231', '00000000-0000-0000-0000-000000000204', '00000000-0000-0000-0000-000000000214', 'Chemistry class', current_date, time '11:00')
on conflict (id) do nothing;

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000202', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000202","role":"authenticated"}', false);
set local role authenticated;

select throws_ok(
  $$update public.users set role = 'teacher' where id = app.current_user_id()$$,
  '42501'::char(5), null::text,
  'student cannot change own role'
);
select throws_ok(
  $$update public.users set pin_hash = 'tampered' where id = app.current_user_id()$$,
  '42501'::char(5), null::text,
  'student cannot change own PIN hash'
);
select throws_ok(
  $$insert into public.batch_enrollments (batch_id, student_id) values ('00000000-0000-0000-0000-000000000210'::uuid, app.current_user_id())$$,
  '42501'::char(5), null::text,
  'student cannot directly insert an enrollment'
);
select throws_ok(
  $$select email from public.users where id = '00000000-0000-0000-0000-000000000203'::uuid$$,
  '42501'::char(5), null::text,
  'student cannot select unrelated student email'
);
select is((select phone from public.get_my_user_profile()), '1234567890'::text,
  'own profile RPC returns own sensitive phone value');
select is((select count(*)::integer from public.calendar_schedules where id = '00000000-0000-0000-0000-000000000230'::uuid), 1,
  'actively enrolled student can read the batch calendar schedule');
select is_empty(
  $$select id from public.calendar_schedules where id = '00000000-0000-0000-0000-000000000231'::uuid$$,
  'student cannot read a schedule from another batch');
select ok(position('pin_hash' in pg_get_function_result('public.get_my_user_profile()'::regprocedure)) = 0,
  'profile RPC does not expose the PIN hash');
select is((select count(*)::integer from public.users where id = '00000000-0000-0000-0000-000000000201'::uuid), 1,
  'student can see own batch teacher profile');
select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000203', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000203","role":"authenticated"}', false);
select is_empty(
  $$select id from public.calendar_schedules where id = '00000000-0000-0000-0000-000000000230'::uuid$$,
  'student outside the batch cannot read its calendar schedule');
select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000201', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000201","role":"authenticated"}', false);
select is((select count(*)::integer from public.users where id = '00000000-0000-0000-0000-000000000202'::uuid), 1,
  'teacher can see enrolled student profile');
select is((select count(*)::integer from public.calendar_schedules where id = '00000000-0000-0000-0000-000000000230'::uuid), 1,
  'teacher can read a schedule for their own batch');
select is_empty(
  $$select id from public.calendar_schedules where id = '00000000-0000-0000-0000-000000000231'::uuid$$,
  'teacher cannot read another teacher batch schedule');
select throws_ok(
  $$insert into public.calendar_schedules (teacher_id, batch_id, subject, schedule_date, start_time) values (app.current_user_id(), '00000000-0000-0000-0000-000000000214'::uuid, 'Math', current_date, time '10:00')$$,
  '42501'::char(5), null::text,
  'teacher cannot attach an event to another teacher batch'
);
select throws_ok(
  $$insert into public.study_folders (teacher_id, batch_id, name) values (app.current_user_id(), '00000000-0000-0000-0000-000000000214'::uuid, 'Other batch folder')$$,
  '42501'::char(5), null::text,
  'teacher cannot publish a study folder to another teacher batch'
);

set local role postgres;
update public.batch_enrollments set is_active = false
where id = '00000000-0000-0000-0000-000000000220'::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000202', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000202","role":"authenticated"}', false);
select is_empty(
  $$select id from public.calendar_schedules where id = '00000000-0000-0000-0000-000000000230'::uuid$$,
  'removed student loses access to the batch calendar schedule');
select is((select out_status from public.request_batch_join_by_code('X4CODE')), 'removed'::text,
  'removed enrollment is not silently reactivated'
);

select * from finish();
rollback;
