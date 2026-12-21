-- One auditable authorization boundary for Orbit's app tables.
-- Clerk verifies JWTs; app.current_user_id() maps the verified sub to users.id.

revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;

revoke all on schema app from public, anon;
revoke create on schema app from public, anon, authenticated, service_role;
grant usage on schema app to authenticated, service_role;
revoke all on schema app_private from public, anon, authenticated;
revoke create on schema app_private from public, anon, authenticated, service_role;

-- Remove inherited/default API privileges before granting individual contracts.
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
-- Service-role application code may manage profiles, but must not rewrite or
-- truncate append-only examination/financial audit records. Definer RPCs are
-- owned by postgres and retain their narrowly scoped insert paths.
revoke all on table public.attempt_events, public.submission_grade_events, public.fee_ledger_entries from service_role;
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema app
  revoke execute on functions from public, anon, authenticated;
revoke all on all functions in schema app from public, anon, authenticated;
revoke all on all functions in schema app_private from public, anon, authenticated;

-- The canonical schema deliberately makes every public table owner subject to RLS.
do $rls$
declare v_table record;
begin
  for v_table in
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute pg_catalog.format('alter table public.%I enable row level security', v_table.relname);
    execute pg_catalog.format('alter table public.%I force row level security', v_table.relname);
  end loop;
end;
$rls$;

-- Internal identity helpers are available to policy evaluation, not exposed by PostgREST.
revoke all on function app.current_user_id() from public, anon;
revoke all on function app.current_user_role() from public, anon;
grant execute on function app.current_user_id() to authenticated, service_role;
grant execute on function app.current_user_role() to authenticated, service_role;

-- User directory: expose only names/roles for the signed-in user and directly related
-- active classroom members. Email, phone, DOB, Clerk subject and PIN hash are never
-- selectable from the table; private record RPCs are separately owner-checked.
create policy users_related_read
  on public.users for select to authenticated
  using (
    id = app.current_user_id()
    or exists (
      select 1
      from public.batch_enrollments be
      join public.batches b on b.id = be.batch_id
      where be.student_id = users.id and be.is_active
        and b.teacher_id = app.current_user_id()
    )
    or exists (
      select 1
      from public.batch_enrollments be
      join public.batches b on b.id = be.batch_id
      where b.teacher_id = users.id and be.student_id = app.current_user_id() and be.is_active
    )
  );
grant select (id, full_name, role) on public.users to authenticated;
grant update (full_name, phone, preferred_language, date_of_birth) on public.users to authenticated;

create policy teachers_read_own_profile
  on public.teachers for select to authenticated
  using (id = app.current_user_id() and app.current_user_role() = 'teacher');
grant select (id, institution_name, subject, plan, plan_expires_at, created_at)
  on public.teachers to authenticated;

create policy teacher_preferences_own
  on public.teacher_notification_preferences for all to authenticated
  using (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher')
  with check (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher');
grant select, insert, update on public.teacher_notification_preferences to authenticated;

create policy student_profile_own
  on public.student_profile_details for all to authenticated
  using (student_id = app.current_user_id() and app.current_user_role() = 'student')
  with check (student_id = app.current_user_id() and app.current_user_role() = 'student');
create policy teacher_profile_active_students_read
  on public.student_profile_details for select to authenticated
  using (
    app.current_user_role() = 'teacher'
    and exists (
      select 1 from public.batch_enrollments be
      join public.batches b on b.id = be.batch_id
      where be.student_id = student_profile_details.student_id
        and be.is_active and b.teacher_id = app.current_user_id()
    )
  );
grant select, insert, update on public.student_profile_details to authenticated;

-- Teachers own batches; students can only see the active batches they joined.
create policy batches_owner_or_enrolled_read
  on public.batches for select to authenticated
  using (
    teacher_id = app.current_user_id()
    or exists (
      select 1 from public.batch_enrollments be
      where be.batch_id = batches.id and be.student_id = app.current_user_id() and be.is_active
    )
  );
create policy batches_teacher_insert
  on public.batches for insert to authenticated
  with check (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher');
create policy batches_teacher_update
  on public.batches for update to authenticated
  using (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher')
  with check (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher');
create policy batches_teacher_delete
  on public.batches for delete to authenticated
  using (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher');
grant select, insert, update, delete on public.batches to authenticated;

create policy enrollments_related_read
  on public.batch_enrollments for select to authenticated
  using (
    student_id = app.current_user_id()
    or public.is_batch_teacher(batch_id)
  );
create policy teachers_deactivate_own_enrollments
  on public.batch_enrollments for update to authenticated
  using (public.is_batch_teacher(batch_id))
  with check (public.is_batch_teacher(batch_id) and is_active = false);
grant select on public.batch_enrollments to authenticated;
grant update (is_active) on public.batch_enrollments to authenticated;

create policy batch_join_requests_related_read
  on public.batch_join_requests for select to authenticated
  using (student_id = app.current_user_id() or public.is_batch_teacher(batch_id));
grant select on public.batch_join_requests to authenticated;

create policy teacher_private_student_notes
  on public.teacher_student_notes for all to authenticated
  using (
    teacher_id = app.current_user_id()
    and app.current_user_role() = 'teacher'
    and public.is_batch_teacher(batch_id)
  )
  with check (
    teacher_id = app.current_user_id()
    and app.current_user_role() = 'teacher'
    and public.is_batch_teacher(batch_id)
    and exists (
      select 1 from public.batch_enrollments be
      where be.batch_id = teacher_student_notes.batch_id
        and be.student_id = teacher_student_notes.student_id and be.is_active
    )
  );
grant select, insert, update, delete on public.teacher_student_notes to authenticated;

create policy study_folders_teacher_manage
  on public.study_folders for all to authenticated
  using (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher')
  with check (
    teacher_id = app.current_user_id() and app.current_user_role() = 'teacher'
    and (batch_id is null or public.is_batch_teacher(batch_id))
    and (parent_id is null or exists (
      select 1 from public.study_folders parent
      where parent.id = study_folders.parent_id
        and parent.teacher_id = app.current_user_id()
        and parent.batch_id is not distinct from study_folders.batch_id
    ))
  );
create policy study_folders_enrolled_read
  on public.study_folders for select to authenticated
  using (
    batch_id is not null and app.current_user_role() = 'student'
    and exists (
      select 1 from public.batch_enrollments be
      where be.batch_id = study_folders.batch_id
        and be.student_id = app.current_user_id() and be.is_active
    )
  );
grant select, insert, update, delete on public.study_folders to authenticated;

create policy study_materials_teacher_manage
  on public.study_materials for all to authenticated
  using (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher')
  with check (
    teacher_id = app.current_user_id() and app.current_user_role() = 'teacher'
    and exists (
      select 1 from public.study_folders f
      where f.id = folder_id and f.teacher_id = app.current_user_id()
    )
  );
create policy study_materials_enrolled_read
  on public.study_materials for select to authenticated
  using (
    app.current_user_role() = 'student'
    and exists (
      select 1 from public.study_folders f
      join public.batch_enrollments be on be.batch_id = f.batch_id and be.is_active
      where f.id = study_materials.folder_id and be.student_id = app.current_user_id()
    )
  );
grant select, insert, update, delete on public.study_materials to authenticated;

-- Exams, answer keys, PINs, and authoring rows are teacher-only at the base-table
-- boundary. Students receive only claim-filtered projections through 008 views.
create policy exams_teacher_owner
  on public.exams for all to authenticated
  using (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher')
  with check (teacher_id = app.current_user_id() and app.current_user_role() = 'teacher');
grant select, insert, update, delete on public.exams to authenticated;

create policy exam_sections_teacher_owner
  on public.exam_sections for all to authenticated
  using (exists (select 1 from public.exams e where e.id = exam_id and e.teacher_id = app.current_user_id()))
  with check (exists (select 1 from public.exams e where e.id = exam_id and e.teacher_id = app.current_user_id()));
grant select, insert, update, delete on public.exam_sections to authenticated;

create policy questions_teacher_owner
  on public.questions for all to authenticated
  using (exam_id is not null and exists (
    select 1 from public.exams e where e.id = questions.exam_id and e.teacher_id = app.current_user_id()
  ))
  with check (exam_id is not null and exists (
    select 1 from public.exams e where e.id = questions.exam_id and e.teacher_id = app.current_user_id()
  ));
grant select, insert, update, delete on public.questions to authenticated;

create policy submissions_student_or_exam_owner_read
  on public.exam_submissions for select to authenticated
  using (
    student_id = app.current_user_id()
    or exists (select 1 from public.exams e where e.id = exam_id and e.teacher_id = app.current_user_id())
  );
grant select (id, exam_id, student_id, started_at, submitted_at, server_end_time,
              tab_switch_count, is_late, created_at)
  on public.exam_submissions to authenticated;

create policy answers_student_own_read
  on public.submission_answers for select to authenticated
  using (exists (
    select 1 from public.exam_submissions s
    where s.id = submission_id and s.student_id = app.current_user_id()
  ));
grant select (submission_id, question_id, student_answer) on public.submission_answers to authenticated;

create policy grade_events_teacher_read
  on public.submission_grade_events for select to authenticated
  using (exists (
    select 1 from public.exam_submissions s join public.exams e on e.id = s.exam_id
    where s.id = submission_id and e.teacher_id = app.current_user_id()
  ));
grant select on public.submission_grade_events to authenticated;

-- Views expose only safe, release-gated projections; students never query the
-- base exams/questions tables and score-bearing submission columns are revoked.
grant select on public.student_exams_view to authenticated;
grant select on public.student_questions_view to authenticated;
grant select on public.student_result_view to authenticated;
grant select on public.student_answer_review_view to authenticated;

-- All remaining relations (fee ledger, device/import staging, paper imports,
-- heartbeats and attempt telemetry) are RPC-only. They intentionally receive no
-- direct table privileges or permissive policies.

-- Narrow callable API. Trigger/internal helpers and all other public functions
-- remain non-executable by API roles.
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_batch_teacher(uuid) to authenticated;
grant execute on function public.get_my_user_profile() to authenticated;
grant execute on function public.save_my_teacher_profile(text, text, text, text) to authenticated;

grant execute on function public.request_batch_join_by_code(text) to authenticated;
grant execute on function public.get_my_batch_join_requests() to authenticated;
grant execute on function public.get_batch_join_requests(uuid) to authenticated;
grant execute on function public.decide_batch_join_request(uuid, text, text) to authenticated;
grant execute on function public.request_student_device_approval(uuid, text, text) to authenticated;
grant execute on function public.get_teacher_device_approvals(uuid) to authenticated;
grant execute on function public.decide_student_device_request(uuid, text, text) to authenticated;
grant execute on function public.get_teacher_student_record(uuid) to authenticated;
grant execute on function public.create_student_import_job(uuid, jsonb) to authenticated;
grant execute on function public.get_student_import_rows(uuid) to authenticated;
grant execute on function public.record_student_import_invitation(uuid, uuid, text, text) to authenticated;
grant execute on function public.complete_student_import_signup(uuid, uuid) to service_role;

grant execute on function public.save_exam_paper(jsonb, jsonb) to authenticated;
grant execute on function public.save_exam_paper(jsonb, jsonb, boolean) to authenticated;
grant execute on function public.duplicate_exam(uuid) to authenticated;
grant execute on function public.server_time() to authenticated;
grant execute on function public.start_exam(uuid) to authenticated;
grant execute on function public.save_exam_answers(uuid, jsonb) to authenticated;
grant execute on function public.submit_exam(uuid, jsonb) to authenticated;
grant execute on function public.record_tab_switch(uuid) to authenticated;
grant execute on function public.record_exam_heartbeat(uuid, boolean) to authenticated;
grant execute on function public.finalize_expired_submissions() to service_role;
grant execute on function public.get_teacher_exam_results(uuid) to authenticated;
grant execute on function public.get_teacher_result_answers(uuid) to authenticated;
grant execute on function public.get_teacher_exam_question_analytics(uuid) to authenticated;
grant execute on function public.get_teacher_manual_grading_queue(uuid, boolean) to authenticated;
grant execute on function public.save_manual_grade(uuid, uuid, numeric, text) to authenticated;
grant execute on function public.release_exam_results(uuid) to authenticated;
grant execute on function public.get_teacher_live_exam(uuid) to authenticated;
grant execute on function public.extend_live_exam_time(uuid, integer) to authenticated;
grant execute on function public.end_live_exam(uuid) to authenticated;
grant execute on function public.create_paper_import_job(text, jsonb) to authenticated;
grant execute on function public.get_teacher_paper_import_jobs() to authenticated;
grant execute on function public.get_teacher_paper_import_job(uuid) to authenticated;
grant execute on function public.update_teacher_paper_import_item(uuid, uuid, text, jsonb) to authenticated;
grant execute on function public.commit_teacher_paper_import(uuid, uuid, text, text, integer, boolean) to authenticated;

grant execute on function public.get_teacher_fee_desk(uuid) to authenticated;
grant execute on function public.save_teacher_fee_plan(uuid, uuid, text, bigint, text, text, smallint, boolean) to authenticated;
grant execute on function public.generate_teacher_fee_invoices(uuid, date, date, date) to authenticated;
grant execute on function public.record_teacher_fee_entry(uuid, text, bigint, text) to authenticated;
grant execute on function public.decide_teacher_fee_claim(uuid, text, text) to authenticated;
grant execute on function public.save_teacher_payment_method(uuid, uuid, text, text, text, boolean) to authenticated;
grant execute on function public.save_teacher_fee_access_rule(uuid, boolean, smallint) to authenticated;
grant execute on function public.post_teacher_fee_message(uuid, text) to authenticated;
grant execute on function public.get_student_fee_desk() to authenticated;
grant execute on function public.submit_fee_claim(uuid, bigint, text, text) to authenticated;

-- Keep the private grader inaccessible to API roles; its caller-facing wrappers
-- perform the student/teacher checks before it can mutate score records.
revoke all on function app_private.grade_submission_core(uuid) from public, anon, authenticated;

