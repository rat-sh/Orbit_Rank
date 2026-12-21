# Orbit Phase 2 — implementation progress

> Database migration numbers mentioned in this historical UI report refer to the retired SQL set. Current local schema files and their mapping are documented in [DATABASE_ARCHITECTURE.md](../../DATABASE_ARCHITECTURE.md); hosted deployment status remains separate.

**Status: implementation in progress; mandatory visual QA is blocked.** Phase 2 screens now use existing Supabase hooks, services, and policies where available. None is marked visually complete: the available app browser is unauthenticated, and protected routes resolve to sign-in or student onboarding. No app screenshots or side-by-side comparison images were captured, so the diff list is **not verified / not empty** for every row below.

The reference prototypes are the source of truth. Prototype sample people, batches, amounts, dates, and test content were not introduced into the app. No auth, schema, RLS, or dependency changes were made in this phase.

## Screen register

| Screen | Route | Prototype | Implementation and known differences | Evidence / diff status |
| --- | --- | --- | --- | --- |
| Teacher home | `/teacher` | `2-1` | Live greeting, schedule, upcoming tests, batches, recent submissions, real-data onboarding checklist, and a fee summary from the Fee Desk RPC. It shows loading, no-activity, and unavailable states without invented totals; migration 35 deployment remains unverified. | No app screenshot; diff not verified. |
| Teacher calendar — week | `/teacher/calendar` | `2-2` | Existing schedule data, week/month switch, filters, event selection, edit/reschedule/delete. | No app screenshot; diff not verified. |
| Teacher calendar — month | `/teacher/calendar` | `2-3` | Same functional calendar, month view. | No app screenshot; diff not verified. |
| Upcoming tests | `/teacher/upcoming` | `2-4` | Published upcoming tests, real batch enrollment counts, next-seven-days view. | No app screenshot; diff not verified. |
| Tests list | `/teacher/exams` | `3-1` | Status filters, search, responsive table, live question/submission counts, existing actions, and a route to persistent paper review. Quick extraction inside the question editor remains a separate immediate-add flow; persistent review is disabled until its RPC is reachable. | No app screenshot; diff not verified. |
| Test setup | `/teacher/exams` | `3-5` | Existing create/edit form and real batches retained. | No app screenshot; diff not verified. |
| Questions | `/teacher/exams` | `3-6` | Existing question builder, extraction, save and validation retained. | No app screenshot; diff not verified. |
| Preview and publish | `/teacher/exams` | `3-7` | Existing preview and publish/key-generation flow retained. | No app screenshot; diff not verified. |
| Test published | `/teacher/exams` | `3-8` | Dynamic key/PIN, saved test details, and a copyable `/student/exams/[examId]/take` entry URL. Students still need Clerk sign-in and an active enrollment. QR and invited count remain omitted; no invitation-count contract exists. | No app screenshot; diff not verified. |
| Question bank | `/teacher/bank` | `3-9` | Existing real exam/question browsing and actions retained. | No app screenshot; diff not verified. |
| Results | `/teacher/results` | `4-2` | Real submissions, search/exam filter, score summaries, PDF export. | No app screenshot; diff not verified. |
| Student result | `/teacher/results` | `4-3` | Existing per-student result detail panel. | No app screenshot; diff not verified. |
| Batches | `/teacher/batches` | `5-1` | Live batch/student totals and batch cards. Join requests, device approvals, and fees are Phase 3 backend work. | No app screenshot; diff not verified. |
| Batch students | `/teacher/batches` | `5-2` | Batch-card drill-in, live roster, join code, batch filter, and remove action. Requests, performance history, device details, fees, and share-link behavior are not backed by current feature contracts. | No app screenshot; diff not verified. |
| Teacher study materials | `/teacher/materials` | `7-1` | Existing folder/material CRUD, upload, and link behavior retained. | No app screenshot; diff not verified. |
| Teacher profile | `/teacher/profile` | `7-2` | Editable full name, institute, subject and phone; email remains managed by Clerk. Notification preferences save to a teacher-owned RLS row (migration 31 deployment status unknown). | No signed-in app screenshot; visual diff not verified. |
| Student home | `/student` | `s2-1` | Live tests, batches, results, week strip, and learning entry point. Class schedule items are unavailable through the current student feature contract. | No app screenshot; diff not verified. |
| Student calendar — month | `/student/calendar` | `s2-2` | New month view from the student’s real published tests. It does not show teacher class events. | No app screenshot; diff not verified. |
| Student calendar — week | `/student/calendar` | `s2-3` | Week view over the same real test data. | No app screenshot; diff not verified. |
| Student tests list | `/student/exams` | `s3-1` | All/upcoming/completed filters, real question counts, status, score, and actions. | No app screenshot; diff not verified. |
| Instructions | `/student/exams` (in-page state; deep-link entry `/student/exams/[examId]/take`) | `s3-2` | Actual duration, marks, save behavior, availability, and start action. PIN entry and hall ticket are omitted because the current student exam contract does not provide them; lobby belongs to Phase 3. | No app screenshot; diff not verified. |
| Entry readiness | `/student/exams` (in-page state; reached from instructions) | `s3-3` | Real student identity and RLS-visible test/batch details are shown before the existing server-authoritative start action. It states that no separate ticket/lobby record is available; no ticket number or QR is fabricated. | No app screenshot; diff not verified. |
| Test screen | `/student/exams` (in-page state; deep-link entry `/student/exams/[examId]/take`) | `s3-4` | Existing timed test runner, autosave, question navigation, and answer state retained. No camera or microphone feature was added. | No app screenshot; diff not verified. |
| Submit review | `/student/exams` (in-page state; deep-link entry `/student/exams/[examId]/take`) | `s3-5` | Real answered/unanswered review and confirmation before submit. | No app screenshot; diff not verified. |
| Submitted | `/student/exams` (in-page state; deep-link entry `/student/exams/[examId]/take`) | `s3-6` | Real submission outcome and score state. | No app screenshot; diff not verified. |
| Student results | `/student/results` | `s4-1` | Existing live results list. | No app screenshot; diff not verified. |
| Result detail | `/student/results` | `s4-2` | Existing selected-result detail panel. | No app screenshot; diff not verified. |
| Review answers | `/student/results` | `s4-3` | Existing question-level answer review within the selected result. | No app screenshot; diff not verified. |
| Student study materials | `/student/materials` | `s4-4` | Folder browsing now queries folders visible to the authenticated student under existing RLS; loading, empty, and error states are represented. | No app screenshot; diff not verified. |
| Join a batch | `/student/join` | `s1-5` | Existing auth gate and Supabase join-code RPC retained. The authenticated form uses shared Orbit controls and an inline invalid-code state. The unauthenticated route remains the existing account-creation flow. Batch preview/guardian details and approval/device workflow are not represented by current contracts and remain Phase 3 work. | No app screenshot; diff not verified. |

## Changes in this phase

- Added the student month/week calendar route and enabled Calendar navigation.
- Reworked the teacher upcoming-tests and tests-list views; the test list now uses live status filters, search, counts, and a table.
- Added the published-test confirmation view using the actual saved key/PIN and test data.
- Added student test instructions, review-before-submit, submitted state, and a filtered tests table while retaining the existing timed runner/autosave behavior.
- Fixed student materials discovery to rely on the database’s existing RLS-visible folders rather than an unset teacher-ID list.
- Added a batch-to-roster drill-in and restyled the teacher profile with existing profile data.
- Replaced the read-only teacher profile with validated, atomic profile editing and persisted, teacher-scoped notification preferences in migration 31.
- Restyled the authenticated student batch-code form using shared UI components and added an inline error state without changing the existing join RPC or signup flow.
- Continued to use shared Orbit tokens and UI primitives. The Phase 2 baseline added no schema, RLS, or dependencies; migration 31 was added afterward for the teacher profile/settings screen. No packages were added.

## Verification

- `npm.cmd test` — passed: 2 test files, 9 tests.
- `npm.cmd run lint` — passed with 0 errors and 24 warnings. Warnings are existing image-optimization and unused-code findings outside the changes above.
- `git diff --check` — passed; Git emitted only working-tree LF/CRLF normalization notices.
- The dev server compiled `/teacher/exams` and `/student/exams`, both returning HTTP 200 before the client redirected to `/login` (teacher) or `/student/join` (student) without an authenticated browser session.
- The host editor diagnostic reported no errors in the updated student join component.
- Remote Google font fetching was removed so production builds work offline. The design uses local system sans/serif fallbacks until bundled font assets are added.

## Remaining work before Phase 2 can be handed off

1. Share already signed-in local Orbit teacher and student browser tabs so protected screens can be captured without inserting mock records or using credentials. The current app browser is signed out; no credentials were used.
2. Capture app/prototype pairs at 1440 × 866 for every screen above, exercise relevant selected/empty/loading/error states, record real diffs, and iterate until each screen’s diff list is empty or explicitly documented.
3. Re-run verification and update this report with screenshot paths and final differences. The [Phase 3 proposal](../phase-3/PROPOSAL.md) was approved for source implementation. A prior session records migrations 00–30 as executed through the Supabase Dashboard; that is a historical record, not a fresh live-schema check. Phase 2 visual evidence remains unverified.

## Transition and scope audit

- Teacher test creation flows from test list → details → questions → preview/publish. The published view exposes the saved key/PIN and a real student entry URL; server-side enrollment and availability checks remain authoritative.
- Paper extraction inside the question editor adds reviewed questions directly to the current test draft. The separate `/teacher/exams/import` route is for persistent review history and only enables upload after its database RPC is reachable (migration 36 status is not confirmed).
- Student test flow is list → instructions → timed attempt → answer review → submitted. A direct test URL opens instructions only when the signed-in student's real RLS-visible exam list includes that test.
- The PDF's separate hall-ticket/lobby state is not implemented. No fake ticket, PIN gate, QR, invited count, or sample data is substituted for a missing backend contract.
- The teacher home checklist and data-backed fee summary are present; the fee summary depends on the canonical Fee Desk RPC in migration 011 being available remotely. The canonical local calendar schema requires `batch_id` and enforces owner/active-enrollment RLS. The student calendar currently reads published exams only; it does not yet display class-session rows. The hosted catalog still requires reconciliation before deployment.




