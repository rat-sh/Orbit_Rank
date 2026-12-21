# Orbit Rank database architecture

## Canonical migration order

`supabase/migrations/` is now a clean-bootstrap source of truth. Apply only the numbered files below, in order, to a **new local database**:

| Migration | Sole responsibility |
| --- | --- |
| [001_extensions_and_types.sql](../supabase/migrations/001_extensions_and_types.sql) | `pgcrypto`; discriminator values stay as checked text columns instead of unused PostgreSQL enums. |
| [002_auth_and_security_helpers.sql](../supabase/migrations/002_auth_and_security_helpers.sql) | Clerk subject → Orbit UUID/role helper boundary. |
| [003_identity_and_profiles.sql](../supabase/migrations/003_identity_and_profiles.sql) | User/teacher identities, profile settings, immutability guard, and own-profile RPC. |
| [004_batches_and_enrollments.sql](../supabase/migrations/004_batches_and_enrollments.sql) | Batches, enrollment, approval requests, private notes, device approvals, and student imports. |
| [005_study_materials.sql](../supabase/migrations/005_study_materials.sql) | Batch-scoped folders and unified notes/PDF/link/recording material rows. |
| [006_exams_and_questions.sql](../supabase/migrations/006_exams_and_questions.sql) | Exams, sections, extensible questions, and persistent paper-import staging. |
| [007_attempts_and_telemetry.sql](../supabase/migrations/007_attempts_and_telemetry.sql) | Attempts, answers, grading audit, heartbeats, and append-only attempt events. |
| [008_student_safe_views.sql](../supabase/migrations/008_student_safe_views.sql) | Student exam/question/result/review projections with result-release gates. |
| [009_exam_engine_rpcs.sql](../supabase/migrations/009_exam_engine_rpcs.sql) | Start/save/submit/grading/finalization and attempt immutability. |
| [010_teacher_authoring_and_live_rpcs.sql](../supabase/migrations/010_teacher_authoring_and_live_rpcs.sql) | Authoring/duplication, teacher analytics/grading/release, live console, paper-import APIs. |
| [011_fee_desk.sql](../supabase/migrations/011_fee_desk.sql) | Fee plans, invoices, claims, access rules, and append-only ledger. |
| [012_rls_policies.sql](../supabase/migrations/012_rls_policies.sql) | Central table RLS, forced RLS, column/table grants, and RPC execute grants. |
| [013_indexes_and_constraints.sql](../supabase/migrations/013_indexes_and_constraints.sql) | Query and foreign-key supporting indexes; uniqueness constraints remain with owning tables. |
| [014_calendar_schedules.sql](../supabase/migrations/014_calendar_schedules.sql) | Batch-scoped class sessions, Clerk-aware ownership/enrollment RLS, grants, and calendar lookup indexes. Exams remain sourced from `exams`. |

Every table/view/function has one canonical definition. `013` contains supporting indexes only. `014` owns the Calendar table and its table-specific security and indexes so Calendar can be audited as a unit without duplicating exam data.

## Legacy migration cleanup map

The old numbered scripts were removed from the active migration directory after their definitions and app references were audited. They are not incremental follow-up migrations and must not be replayed against the hosted database.

| Former scripts | Canonical destination / disposition |
| --- | --- |
| `000_helper_functions`, `00_extensions_and_enums` | Replaced by `001` and `002`; unused generic code tables/functions and enum aliases were not carried forward. |
| `01_users`, `02_teachers`, `24_users_enrolment`, `30_clerk_auth_cutover`, `31_teacher_profile_settings` | Identity/auth contract moved to `002`, `003`, and `012`. |
| `04_batches`, `05_batch_enrollments`, `28_batch_join_requests`, `29_teacher_student_notes`, `34_teacher_student_records_imports` | Consolidated in `004`, access rules in `012`, lookup indexes in `013`. |
| `11_calendar_schedules` | Replaced by the batch-class-only model in `014`; exam dates remain in `exams.scheduled_at`. No legacy auth policy or duplicate exam timestamp was carried forward. |
| `14_notes`, `15_recordings_sql`, `20_study_materials` | One teacher-owned, optionally batch-shared material model in `005`, with access rules in `012`. Private teacher-to-student CRM notes remain separate in `004`. |
| `07_exams`, `08_questions`, `09_exam_submissions`, `10_submission_answers`, `19_live_exam_integrity_patch`, `21_exam_integrity`, `22_student_views`, `23_autosave`, `25_save_exam`, `26_negative_marking`, `27_attempt_lifecycle`, `32_teacher_results_grading`, `33_teacher_live_console`, `36_teacher_paper_import` | Consolidated across `006`–`010`; RLS/grants in `012`, indexes in `013`. |
| `35_teacher_fee_desk` | Canonical fee model and RPCs in `011`, security in `012`, indexes in `013`. |
| `12_assignments` | Omitted because there is no active assignment-submission route/service; the separate study-material `assignment` content type remains in use. |
| `13_attendance`, `16_doubts`, `18_todo_items` | Removed from the clean schema because active app references were not found. |
| `17_payment_logs` | Removed because the app did not use it. No boolean payment data is converted into money amounts or ledger entries. |
| `03` (missing sequence slot) and old `migrations.zip` archive | No canonical objects; the archive was removed to prevent stale duplicate SQL instructions. |

The source cleanup does not migrate or delete any hosted records. In particular, a live database that already has `payment_logs` or any legacy schema needs a separately planned, data-aware migration before adopting this clean bootstrap.

## Identity and authorization model

Clerk is the sole end-user authentication provider. Supabase validates the Clerk JWT as a third-party issuer; `auth.jwt()->>'sub'` is mapped deterministically to `public.users.clerk_user_id`, then to Orbit's internal UUID and database role by `app.current_user_id()` / `app.current_user_role()`. The schema has no `auth.users` foreign key, trigger, or `auth.uid()` identity dependency. Profile creation/linking occurs through the server profile route after Clerk verification.

`012` first revokes inherited API privileges, forces RLS on every public table, then grants only the app's required columns/tables and a narrow RPC allowlist. Role and PIN-hash columns cannot be changed through client table grants. Email/phone and Clerk subject identifiers are not directly selectable by the browser; the own-profile RPC returns only the signed-in user's approved profile fields. Teachers see data only for owned batches/exams, while students see only their own rows and active enrollment scope. Calendar writes are constrained to the owning teacher's batch. Student exam/key data is read through the safe views; RLS on base `exams` and `questions` returns no rows for student identities. Private teacher notes are not in student views.

Calendar is split by source of truth: `calendar_schedules` stores batch-scoped class sessions only, with a required batch foreign key and no duplicated batch label or exam timestamps. The teacher calendar combines those rows with teacher-owned exams using `exams.scheduled_at`, `duration_minutes`, and status; the student calendar uses `student_exams_view`, which includes published exams only and omits `exam_key`/`exam_pin`. Teachers can manage only their own batch sessions; enrolled students can read sessions only while their enrollment is active. Deleting a batch cascades its class sessions. The old `assignments` / `assignment_submissions` workflow is excluded because the current app has no assignment-submission route/service. The separate `assignment` study-material category remains active and is not a workflow table.

Exam submit/autosave locks the attempt row; `start_exam` serializes against the exam row; submissions ignore foreign/malformed question IDs, deduplicate repeated IDs by last payload order, keep late payloads out, and make retries idempotent. Question, section, and exam content edits lock out after an attempt; status/lifecycle changes remain permitted. Grading and result views remain hidden until explicit release when manual grading is enabled. Attempt and grade audit tables and the fee ledger are append-only at the SQL boundary.

## App and test alignment

`src/shared/types/database.types.ts` matches the extensible question/section/attempt fields. Study-material type schemas/components include links and recordings. Calendar batch scope is required, and teacher/student visibility is enforced by `012`. Assignment-submission tables and homework route/service types have no active app consumers; the study-material `assignment` content label remains in use.

`supabase/tests/` uses synthetic Clerk subjects in `request.jwt.claims` and fixtures in `public.users`; it does not seed `auth.users`. Coverage includes a schema baseline and `x1`–`x9` suites for attempt authorization, safe views, profile/enrollment/calendar security, autosave, manual grading/release, fee-ledger flows, paper immutability/rollback, score math, and expiry finalization.

## Verification status and deployment boundary

Static source checks in this workspace are not a substitute for running SQL on PostgreSQL. At the time of this cleanup, `supabase`, `psql`, `pg_prove`, and a running Docker daemon were unavailable, so no fresh `db reset` and no pgTAP suite result can honestly be reported. `bun run lint` completed with 0 errors and 19 warnings; `bun run build` completed successfully, including TypeScript checking; `bun run test` passed 2 files / 9 tests. Use the Supabase CLI against a disposable local database to execute:

```powershell
supabase db reset
supabase test db
bun run lint
bun run build
```

These clean-bootstrap files are **not deployment-safe against an existing hosted project**: hosted schema/migration history was previously inconsistent and has not been reconciled against this new schema. Do not `db push`, paste these files into the hosted SQL editor, or reset a hosted database. First capture the hosted catalog and prepare a reviewed, data-preserving transition plan. The local Clerk domain in `supabase/config.toml` is public issuer metadata only; no Clerk/Supabase secret belongs in migrations or config.

## Known follow-up boundaries

- Study-material rows are batch-scoped, but the current application stores external/public URLs and no Storage bucket/object policies are defined by this schema. Private document storage needs a separate bucket/policy and app URL-flow change before confidential documents are uploaded.
- The old fee `payment_logs` table has no safe mapping to amount-bearing ledger rows; it is intentionally not inferred or backfilled.
- SQL syntax, RLS behavior, concurrent locking, and pgTAP outcomes still require the local PostgreSQL verification gate above.
