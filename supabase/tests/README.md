# Database regression tests

These files are pgTAP regression tests, not deployment migrations or one-off SQL Editor queries. They create fixed test fixtures inside a transaction and roll them back at the end. Keep them under `supabase/tests/`; do not paste them into the hosted SQL Editor or apply them as migrations.

| File | Coverage |
| --- | --- |
| `baseline.sql` | Required core tables and RPCs exist; unused assignment workflow tables stay absent; anonymous users cannot read calendar schedules. |
| `x1.sql` | Exam start/submission authorization, grading, late submissions, malformed/foreign question filtering, and idempotent retries. |
| `x2.sql` | Student-safe exam, unpublished draft isolation, answer-review, and result views and release timing. |
| `x3.sql` | In-progress answer autosave authorization and payload validation. |
| `x4.sql` | Profile privacy, role/PIN protection, and calendar teacher ownership, active-enrollment reads, outsider denial, and removed-student denial. |
| `x5.sql` | Manual grading authorization, audit immutability, and release-gated results. |
| `x6.sql` | Fee-plan/invoice/payment-claim flow, ledger-derived balances, and append-only ledger protection. |
| `x7.sql` | Exam-paper save/rollback behavior, attempt locks, and exam duplication. |
| `x8.sql` | Negative-marking score calculations and result metadata. |
| `x9.sql` | Expired-submission finalization and execution privileges. |

Fixtures use `public.users` with synthetic Clerk subject strings in `request.jwt.claims`; they do not create rows in `auth.users` or depend on Supabase Auth triggers. The `xN` names are historical. Run database tests only against a disposable local database or an explicitly selected staging database, never against production student data.

Calendar schedules represent batch class sessions only. Tests are read from the exam-safe view and use `exams.scheduled_at`; there is no duplicate exam timestamp in `calendar_schedules`. The former `assignments` and `assignment_submissions` workflow is intentionally absent because no live homework submission route or service uses it. The `assignment` study-material type is a separate active content label, not an assignment workflow table.
