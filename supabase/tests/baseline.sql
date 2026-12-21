begin;

select plan(39);

select has_table('public', 'users', 'Clerk-linked user profiles exist');
select has_table('public', 'teachers', 'teacher profiles exist');
select has_table('public', 'batches', 'teaching batches exist');
select has_table('public', 'batch_enrollments', 'batch enrollments exist');
select has_table('public', 'calendar_schedules', 'teacher calendar exists');
select ok(not has_table('public', 'assignments'), 'unused assignment workflow table stays absent');
select ok(not has_table('public', 'assignment_submissions'), 'unused assignment submission table stays absent');
select ok(not has_table_privilege('anon', 'public.calendar_schedules', 'SELECT'), 'anonymous API role cannot read calendar schedules');
select has_table('public', 'teacher_student_notes', 'private teacher notes exist');
select has_table('public', 'study_folders', 'study folders exist');
select has_table('public', 'study_materials', 'unified study materials exist');
select has_table('public', 'exams', 'exam authoring exists');
select has_table('public', 'exam_sections', 'multi-section exam model exists');
select has_table('public', 'questions', 'question bank exists');
select has_table('public', 'exam_submissions', 'exam attempts exist');
select has_table('public', 'submission_answers', 'attempt answers exist');
select has_table('public', 'submission_grade_events', 'manual grading audit exists');
select has_table('public', 'attempt_events', 'attempt telemetry exists');
select has_table('public', 'fee_plans', 'fee desk exists');
select has_table('public', 'fee_invoices', 'fee invoices exist');
select has_table('public', 'fee_ledger_entries', 'append-only fee ledger exists');
select has_table('public', 'paper_import_jobs', 'paper import review exists');
select has_table('public', 'paper_import_items', 'paper import items exist');

select has_view('public', 'student_exams_view', 'student-safe exam list exists');
select has_view('public', 'student_questions_view', 'student-safe active question view exists');
select has_view('public', 'student_result_view', 'released result view exists');
select has_view('public', 'student_answer_review_view', 'released answer review exists');

select has_function('app', 'current_user_id', array[]::name[], 'Clerk sub maps to Orbit UUID');
select has_function('app', 'current_user_role', array[]::name[], 'role is resolved from Orbit profile');
select has_function('public', 'start_exam', array['uuid']::name[], 'server-authoritative exam start exists');
select has_function('public', 'submit_exam', array['uuid', 'jsonb']::name[], 'idempotent submit RPC exists');
select has_function('public', 'save_exam_answers', array['uuid', 'jsonb']::name[], 'validated autosave RPC exists');
select has_function('public', 'request_batch_join_by_code', array['text']::name[], 'teacher-approved batch join exists');
select has_function('public', 'get_my_user_profile', array[]::name[], 'own-profile RPC exists');
select has_function('public', 'save_exam_paper', array['jsonb', 'jsonb']::name[], 'atomic exam authoring RPC exists');
select has_function('public', 'save_exam_paper', array['jsonb', 'jsonb', 'boolean']::name[], 'manual-grading exam authoring overload exists');
select has_function('public', 'duplicate_exam', array['uuid']::name[], 'attempt-safe exam duplication exists');

select ok(not has_function('public', 'join_batch_by_code', array['text']::name[]),
  'obsolete direct-enrollment RPC is absent');
select ok((
  select pg_catalog.bool_and(c.relrowsecurity and c.relforcerowsecurity)
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
), 'every public table is forced through RLS');

select * from finish();
rollback;
