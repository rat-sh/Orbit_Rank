# Orbit Phase 4 — data integration and authenticated validation

> Migration numbers in this historical live-catalog report describe the superseded SQL set. Current local schema is [canonical migrations 001–013](../../DATABASE_ARCHITECTURE.md); historic hosted catalog observations below must be rechecked before any deployment decision.

**Status: in progress — authenticated live catalog check complete; deployment drift and protected-screen QA remain unresolved.** The teacher/student screen-flow source is in place. Phase 4 reconciles real backend contracts and validates the protected screens against the PDF using real accounts/data only. It does not assume that a local migration file has been applied.

## Progress in this start

- The local migration inventory has since been consolidated to canonical migrations 001–013. No `psql` or Supabase CLI is installed in this workspace.
- A historical static source scan found matching public RPC names. The canonical set has since replaced migrations 31–36; current source-name coverage does not prove signature compatibility, grants, RLS behavior, or deployment.
- On 2026-12-20, the signed-in Supabase Dashboard for the intended project was available. Only read-only `SELECT` catalog queries were run; no schema or data was changed.
- The live `public` schema reports 23 base tables. `teacher_notification_preferences` is present and has RLS enabled. Core marker objects for migrations 32–36 are absent: `submission_grade_events`, `exam_session_heartbeats`, student profile/device/import tables, Fee Desk tables, and paper-import tables. The matching grading, live-console, student-import, fee-desk, and paper-import RPC names were not present in the filtered public routine catalog. Migration 31 has positive markers (`teacher_notification_preferences` and `save_my_teacher_profile`), but the complete migration is not certified from these markers alone.
- `calendar_schedules` is absent from the live `public` relation list even though the local feature expects it; schedule screens must remain unavailable/empty until the intended schedule relation and its batch-scoped authorization are reconciled.
- Migration 32 is specifically out of sync with the local source: the live database lacks `submission_grade_events`, `exam_submissions.results_released_at`, `exams.manual_grading_required`, and `submission_answers.manual_feedback`. Live `student_result_view` and `student_answer_review_view` definitions use `current_app_user_id()` but do not gate results on `results_released_at`. Treat grading/result-release behavior as unavailable until the migration history and live definitions are reconciled.
- The four student-facing views checked grant no `SELECT` to `anon` and do grant it to `authenticated`. Their catalog options are empty (the views are not marked `security_invoker`), while the live definitions include `current_app_user_id()` filters. Verify those filters against a Clerk-authenticated request before treating the views as a validated tenant boundary; no student rows were queried.
- `to_regclass('supabase_migrations.schema_migrations')` returned `NULL`. The Dashboard Database → Migrations page showed its “Run your first migration” CLI onboarding state and no recorded migration entries. Applied status therefore cannot be reconstructed from a migration ledger here; object presence/absence is evidence of catalog state, not proof that a whole migration was applied atomically.
- The local `/teacher/exams` route redirected to the Clerk sign-in page. No credentials were entered, so signed-in teacher/student visual QA remains pending; no screenshots or claims of authenticated route completion are recorded.
- The live catalog check recorded `calendar_schedules` as missing at that time. The canonical local schema now requires `batch_id` and applies owner/active-enrollment-scoped RLS; do not treat that local definition as evidence that the hosted project has it.

## Phase 3 UI handoff

- Teacher test flow: list → details → questions → publish → copy the real student entry URL. Persistent paper-review upload is gated until its RPC is reachable; quick editor extraction remains separate.
- Student test flow: visible test list → instructions → entry readiness → server-authoritative start → attempt → answer review → submit. The readiness screen uses real profile/test/batch details and clearly states that no separate ticket/lobby is configured.
- Teacher home uses the Fee Desk RPC for weekly payment/outstanding summaries. It renders loading, empty, and unavailable states without sample totals. The local canonical RPC is in migration 011; hosted availability is unverified.
- The local canonical calendar includes `batch_id` and a database policy that checks batch ownership/enrollment. The student calendar query and hosted catalog still need independent validation; client-side filtering alone is not an authorization boundary.
- Auth documentation now states Clerk owns authentication; Supabase is only the data platform. See the [Clerk boundary](../../auth/CLERK_AUTH_BOUNDARY.md) and [Phase 3 progress](../phase-3/README.md).

## Work sequence

1. **Finish read-only deployment reconciliation:** live object markers contradict the old historical notes for migration 32, and neither the SQL ledger nor Dashboard page contains migration records. Compare the current hosted catalog with [the canonical migrations](../../DATABASE_ARCHITECTURE.md) and prepare a data-preserving transition plan before any deployment. Do not run `db push` or replay SQL blindly.
2. **Resolve data contracts:** ensure student class schedules are scoped by an enrollment relation (not a batch-name string); design ticket/lobby tables and RPC transitions so tickets are short-lived, hashed, scoped, and cannot bypass enrollment/time checks in `start_exam`.
3. **Enable source-backed screens:** confirm teacher profile/settings, imports, Fee Desk, grading/live console, and paper review RPCs exist with the intended grants/RLS before enabling their actions. Continue to show explicit unavailable states until then.
4. **Authenticated visual QA:** share signed-in local teacher and student browser sessions. Capture the routes in the Phase 2 screen register against the PDF at desktop and mobile sizes; use empty/loading/error states where no real records exist, never seeded prototype records.
5. **Release checks:** test RLS for owner/non-owner and student/non-enrolled access, validate atomic state changes, run lint/build, and report exact screenshots and unresolved differences.

## Exit criteria

- Every feature action uses a verified, version-matched backend contract and real RLS-protected data; no mock values or unverified migration claims.
- Student class schedule data is tenant/batch scoped at the server/database boundary.
- Hall-ticket/lobby behavior is implemented only with server-issued records and atomic authorization checks, or explicitly removed from the active product scope.
- Teacher and student protected screens have signed-in visual evidence, responsive checks, and any remaining PDF differences listed here.
- Deployment state and required SQL changes are reconciled before any migration is applied. This UI pass has not changed the Supabase database.
