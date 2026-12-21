# Orbit Phase 3 — progress

> **Historical UI/feature report.** Its prior migration numbers refer to the retired overlapping SQL set. The source-of-truth map is now [the canonical database architecture](../../DATABASE_ARCHITECTURE.md); none of the old migration execution notes prove that the new clean-bootstrap migrations are deployed.

**Status: source work present; deployment and authenticated visual QA incomplete.** The previously recorded Phase 2 type/lint/build checks are historical checks, not a fresh verification of the current tree. No authenticated app screenshots were available in this review, so neither Phase 2 nor Phase 3 is marked visually complete.

## Source features and recorded backend status

### Teacher results, manual grading, and analytics

- Grading/analytics/release RPCs are now consolidated in [migration 010](../../../supabase/migrations/010_teacher_authoring_and_live_rpcs.sql), with storage in 007 and access policy in 012.
- Objective-only historical results are backfilled as completed and released so existing student results remain available.
- Added the test-setup control for manual grading. The server keeps scores and answer keys out of direct student table reads, withholds manual-exam results from student views until the owning teacher releases them, and locks graded submissions after release.
- Added teacher Results, question Analytics, and Manual Grading screens. Written-response scores are bounded by question marks, feedback is optional, the queue includes unanswered written questions, and result release is blocked until every written response is graded.
- Added student-facing review of released teacher feedback.

### Teacher live exam console

- Live-console RPCs are now in [migration 010](../../../supabase/migrations/010_teacher_authoring_and_live_rpcs.sql); heartbeat storage and capture are in 007/009.
- Added a live teacher console with 15-second polling, joined/answering/submitted/not-joined counts, answer progress, per-student time remaining, tab-switch signals, join-key copy, bounded extension controls, and a confirmation step before ending a test.
- The student test runner sends a heartbeat every 15 seconds and when answers save. The console describes tab switches as signals, not proof, and does not introduce camera or microphone monitoring.

### Batch join approval

- Batch join approval is now consolidated in [migration 004](../../../supabase/migrations/004_batches_and_enrollments.sql), with centralized RLS in 012 and lookup indexes in 013.
- Added `request_batch_join_by_code`, which rate-limits each signed-in student to 10 attempts per 15 minutes, returns a generic invalid-code result for missing/inactive batches, is idempotent for an existing pending request, and does not enroll the student.
- Added teacher request-list and decision RPCs. Approval creates the active enrollment in the same transaction as the request decision; rejection records the decision without creating an enrollment.
- Revoked execution of the legacy immediate-enrollment RPC in the migration so it cannot bypass the approval queue at cutover.
- Updated the authenticated student join form to show pending, already-enrolled, invalid-code, removed, and rate-limited outcomes. It restores the latest pending request after reload.
- Added a batch-level teacher request panel with approve/reject actions and a roster refresh after approval.

### Teacher-private roster notes

- Added private teacher notes scoped to an owned batch and its active enrollments. Notes are hidden from student and parent roles by RLS and can be added, edited, or removed from the teacher roster.

## Files changed in this slice

- `supabase/migrations/004_batches_and_enrollments.sql`
- `src/contexts/StudentContext.tsx`
- `src/features/student-join/components/StudentJoinPage.tsx`
- `src/features/student-join/services/student-join.service.ts`
- `src/features/batch-manager/components/BatchManagerPage.tsx`
- `src/features/batch-manager/components/JoinRequestsPanel.tsx`
- `src/features/batch-manager/services/batch-manager.service.ts`
- `src/features/batch-manager/types/batch.types.ts`
- `supabase/migrations/004_batches_and_enrollments.sql`
- `src/features/batch-manager/components/StudentTable.tsx`
- `src/shared/types/database.types.ts`
- `docs/design-qa/phase-2/README.md`
- `docs/design-qa/phase-3/PROPOSAL.md`
- `docs/design-qa/phase-3/README.md`
- `supabase/migrations/010_teacher_authoring_and_live_rpcs.sql`
- `src/features/teacher-results/components/TeacherResultsPage.tsx`
- `src/features/teacher-results/components/TeacherAnalyticsPage.tsx`
- `src/features/teacher-results/components/ManualGradingPage.tsx`
- `src/features/teacher-results/services/teacher-results.service.ts`
- `src/features/live-exam-console/components/TeacherLiveConsolePage.tsx`
- `src/features/live-exam-console/services/live-exam-console.service.ts`
- `app/teacher/results/analytics/page.tsx`
- `app/teacher/results/grading/page.tsx`
- `app/teacher/live/page.tsx`
- `src/features/exam-creator/components/ExamDetailsStep.tsx`
- `src/features/student-exams/components/StudentExamsPage.tsx`
- `src/features/student-results/components/StudentResultsPage.tsx`
- `src/shared/types/database.types.ts`

## Verification and limitations

- `npm.cmd test` – passed: 2 files, 9 tests.
- `tsc --noEmit` – passed after the results and live-console source changes.
- Targeted ESLint – 0 errors; 3 existing `<img>` warnings remain in the student exam runner.
- `npm.cmd run build` – passed after replacing build-time Google Fonts fetching with the design system's local system-font fallbacks.
- Local production HTTP check – `/teacher/live` returned HTTP 200. The integrated browser client disconnected while entering the long SQL migration, so signed-in visual inspection was not completed.
- `git diff --check` – passed; only existing LF/CRLF normalization notices.
- A prior session recorded execution of the retired migration sequence in the Supabase Dashboard. This does not establish that the new canonical 001–013 files are present remotely. No schema query or migration was run during this UI pass; reconcile the hosted catalog before preparing any deployment.
- No signed-in app/prototype screenshots were captured. Phase 2 still needs teacher and student authenticated browser sessions for mandatory visual QA. Clerk is the sole auth provider; Supabase Auth is not used as an application login or fallback.
- Current local grading/console source is represented by canonical migrations 007–010; hosted deployment of this replacement schema remains unverified. No test/student records were seeded.
- Canonical migrations 003–004 and 010–011 cover teacher settings, student records/imports, Fee Desk, and paper-import flows. Hosted deployment is unknown. See [hosted migration safety](../../deployment.md).

## Remaining Phase 3 work

- Device approvals, student-record views, and CSV import now have source files in the repository. This does not establish that migrations 34–36 were deployed or that the features work against the hosted database.
- Fee Desk and student payment/access screens also have source files; hosted availability remains unverified until the canonical 011 contract is reconciled and adopted if needed.
- The teacher test list links to `/teacher/exams/import`. Persistent review/upload is disabled until its RPC is reachable; canonical migration 010 deployment is unknown. Inline extraction in the normal test editor remains a separate flow.
- The publish-complete screen includes a copyable real student entry URL. It does not represent a ticket or bypass sign-in, enrollment, availability windows, or server checks.
- Sending a teacher-to-class live message is not wired because no message-delivery contract exists; the live console covers persisted roster/progress and server-authoritative controls.
- Hall tickets, exam lobby, and scoped parent links remain unimplemented.
- Signed-in visual QA still requires teacher and student browser sessions. Current unauthenticated checks cannot verify the protected portal layouts or remote database-backed flows.

## Route and transition audit

- Teacher tests: list → details → questions → preview/publish → copyable student entry link. Persistent paper-review history is a separate route and is backend-gated; direct question extraction in the editor remains available.
- Student tests: real exam list → instructions → timed attempt → answer review → submitted state. The direct URL is only a convenience entry; RLS-visible exam membership and the server-authoritative `start_exam` transition still govern access.
- The student entry-readiness transition now uses real account/test/batch data, but does not issue a ticket or simulate a waiting-room admission. Hall-ticket issuance, lobby admission, parent links, and student class-event calendar remain incomplete and are recorded as gaps rather than filled with mock values. The teacher's real-data fee summary and onboarding checklist are present, gated by the unresolved migration 35 status.

The adopted local schema and current verification boundary are in [the database architecture report](../../DATABASE_ARCHITECTURE.md). [PROPOSAL.md](./PROPOSAL.md) is retained as historical design context only. No external invitation, payment, or file-provider action has been triggered.

## Next phase

The teacher/student UI is ready for the data-contract and authenticated-validation handoff. [Phase 4](../phase-4/README.md) is in progress. An authenticated Dashboard session is now available and Phase 4 has performed read-only catalog checks; no migration or data-changing SQL was run. See the Phase 4 live findings and deployment drift notes before enabling dependent screens.
