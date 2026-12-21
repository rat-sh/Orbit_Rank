-- Supporting indexes for active Orbit tables. Unique business constraints that define table invariants remain beside their table definitions.

create index exams_teacher_created_idx on public.exams (teacher_id, created_at desc);
create index exams_batch_idx on public.exams (batch_id);
create index exams_batch_ids_gin_idx on public.exams using gin (batch_ids);
create index exams_status_idx on public.exams (status);
create index exams_instant_expiry_idx on public.exams (instant_expires_at) where is_instant;
create index questions_exam_order_idx on public.questions (exam_id, order_index, id);
create index questions_exam_section_idx on public.questions (exam_id, section_id) where section_id is not null;
create index questions_pyq_bank_idx on public.questions (pyq_bank_id) where pyq_bank_id is not null;
create index paper_import_jobs_teacher_created_idx on public.paper_import_jobs (teacher_id, created_at desc);
create index paper_import_jobs_committed_exam_idx on public.paper_import_jobs (committed_exam_id) where committed_exam_id is not null;
create index paper_import_items_job_state_idx on public.paper_import_items (job_id, review_state, ordinal);
create index exam_submissions_student_created_idx on public.exam_submissions (student_id, created_at desc);
create index exam_submissions_exam_submitted_idx on public.exam_submissions (exam_id, submitted_at desc);
create index exam_submissions_expired_idx on public.exam_submissions (server_end_time)
  where submitted_at is null and server_end_time is not null;
create index submission_answers_question_idx on public.submission_answers (question_id);
create index submission_answers_manual_grader_idx on public.submission_answers (manual_graded_by) where manual_graded_by is not null;
create index submission_grade_events_submission_created_idx
  on public.submission_grade_events (submission_id, created_at desc);
create index submission_grade_events_question_idx on public.submission_grade_events (question_id);
create index submission_grade_events_grader_idx on public.submission_grade_events (graded_by, created_at desc);
create index exam_session_heartbeats_last_seen_idx on public.exam_session_heartbeats (last_seen_at desc);
create index attempt_events_submission_time_idx on public.attempt_events (submission_id, occurred_at desc);
create index fee_plans_teacher_batch_idx on public.fee_plans (teacher_id, batch_id, active);
create index fee_invoices_teacher_due_idx on public.fee_invoices (teacher_id, due_date, batch_id);
create index fee_invoices_student_due_idx on public.fee_invoices (student_id, due_date);
create index fee_payment_claims_teacher_status_idx
  on public.fee_payment_claims (teacher_id, status, submitted_at desc);
create unique index fee_payment_claims_one_pending_per_invoice
  on public.fee_payment_claims (invoice_id, student_id) where status = 'pending';
create index fee_ledger_teacher_recorded_idx
  on public.fee_ledger_entries (teacher_id, recorded_at desc);
create index fee_ledger_invoice_idx on public.fee_ledger_entries (invoice_id, recorded_at);
create index teacher_fee_messages_batch_created_idx
  on public.teacher_fee_messages (batch_id, created_at desc);

-- Authorization and join-request lookup indexes.
create unique index batches_join_code_normalized_uq on public.batches (pg_catalog.upper(pg_catalog.btrim(join_code)));
create index batches_teacher_created_idx on public.batches (teacher_id, created_at desc);
create index batch_enrollments_student_active_idx on public.batch_enrollments (student_id, batch_id) where is_active;
create unique index batch_join_requests_pending_uq on public.batch_join_requests (batch_id, student_id) where status = 'pending';
create index batch_join_requests_batch_status_requested_idx
  on public.batch_join_requests (batch_id, status, requested_at desc);
create index batch_join_requests_student_created_idx on public.batch_join_requests (student_id, requested_at desc);
create index batch_join_requests_decider_idx on public.batch_join_requests (decided_by) where decided_by is not null;
create index batch_join_request_attempts_student_time_idx on public.batch_join_request_attempts (student_id, attempted_at desc);
create index teacher_student_notes_batch_student_idx on public.teacher_student_notes (batch_id, student_id);
create unique index student_device_approvals_pending_uq on public.student_device_approvals (batch_id, student_id, device_key_hash) where status = 'pending';
create index student_device_approvals_batch_status_idx on public.student_device_approvals (batch_id, status, requested_at desc);
create index student_device_approvals_student_idx on public.student_device_approvals (student_id, requested_at desc);
create index student_device_approvals_reviewer_idx on public.student_device_approvals (reviewed_by) where reviewed_by is not null;
create index student_import_jobs_teacher_created_idx on public.student_import_jobs (teacher_id, created_at desc);
create index student_import_jobs_batch_created_idx on public.student_import_jobs (batch_id, created_at desc);
create index student_import_rows_job_state_idx on public.student_import_rows (job_id, state, row_number);
create index student_import_rows_email_normalized_idx on public.student_import_rows (email_normalized);
create index student_import_rows_student_idx on public.student_import_rows (student_id) where student_id is not null;
create index study_folders_teacher_batch_idx on public.study_folders (teacher_id, batch_id);
create index study_folders_parent_idx on public.study_folders (parent_id) where parent_id is not null;
create index study_materials_folder_created_idx on public.study_materials (folder_id, created_at desc);
create index study_materials_teacher_idx on public.study_materials (teacher_id);
create index teacher_student_notes_teacher_idx on public.teacher_student_notes (teacher_id, created_at desc);
create index teacher_student_notes_student_idx on public.teacher_student_notes (student_id);
create index fee_plans_batch_idx on public.fee_plans (batch_id);
create index fee_invoices_batch_due_idx on public.fee_invoices (batch_id, due_date);
create index fee_payment_claims_batch_idx on public.fee_payment_claims (batch_id, submitted_at desc);
create index fee_payment_claims_reviewer_idx on public.fee_payment_claims (reviewed_by) where reviewed_by is not null;
create index fee_payment_claims_invoice_idx on public.fee_payment_claims (invoice_id, submitted_at desc);
create index fee_payment_claims_student_idx on public.fee_payment_claims (student_id, submitted_at desc);
create index teacher_payment_methods_batch_idx on public.teacher_payment_methods (batch_id, enabled);
create index teacher_payment_methods_teacher_idx on public.teacher_payment_methods (teacher_id);
create index fee_access_rules_teacher_idx on public.fee_access_rules (teacher_id);
create index teacher_fee_messages_teacher_idx on public.teacher_fee_messages (teacher_id, created_at desc);
create index fee_ledger_entries_batch_idx on public.fee_ledger_entries (batch_id);
create index fee_ledger_entries_student_idx on public.fee_ledger_entries (student_id);
create index fee_ledger_entries_recorder_idx on public.fee_ledger_entries (recorded_by);

