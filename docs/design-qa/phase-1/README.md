# Orbit Phase 1 — visual QA

Desktop captures are 1440 × 866. In every comparison image, the implemented app is on the left and the prototype reference is on the right. The prototype's top selector and bottom flow navigation are reference-player chrome, not product UI. The small Next.js badge visible in some app captures is development-only.

These captures are historical visual evidence from the earlier auth presentation. Clerk is now the sole auth provider; the sign-in provider transition has not been re-captured in an authenticated browser session.

## Screen comparison

| Flow | App route | Prototype frame | Side-by-side evidence | Remaining visible differences |
| --- | --- | --- | --- | --- |
| Role choice | `/` | Teacher 1.1 | [Compare](./compare-welcome.png) · [App](./welcome-1440.png) · [Prototype](./prototype-welcome-1440.png) | The app includes an `OrbitRank` sublabel and has slightly different headline sizing/vertical placement. Role descriptions and choices remain data-free and functional. |
| Teacher sign in | `/login` | Teacher 1.2 | [Compare](./compare-login.png) · [App](./login-1440.png) · [Prototype](./prototype-login-1440.png) | Clerk owns sign-in. Prototype shows a sample account and “Keep me signed in”; the app uses empty fields and omits that preference because no persisted remember-me option exists. The app's password visibility control is an icon. |
| Teacher sign up | `/signup` | Teacher 1.3 | [Compare](./compare-signup.png) · [App](./signup-1440.png) · [Prototype](./prototype-signup-1440.png) | Clerk sign-up collects name, email, optional mobile/subject, and password. The prototype's school/coaching-name and terms-consent fields are not represented because the current profile flow has no handling for them. The app keeps real, empty form state rather than prototype sample values. |
| Teacher reset | `/forgot-password` | Teacher 1.4 | [Compare](./compare-forgot-password.png) · [App](./forgot-password-1440.png) · [Prototype](./prototype-forgot-password-1440.png) | Layout and copy are close. The success state was not captured: submitting would send an actual reset email, so the evidence run stopped before that external effect. |
| Student sign in | `/login?role=student` | Student s1.2 | [Compare](./compare-student-login.png) · [App](./student-login-1440.png) · [Prototype](./student-prototype-login-1440.png) | Student sign-in uses Clerk email/password. Supabase is the application-data store and receives the Clerk session JWT for RLS; Supabase Auth is not used as a second sign-in system. Phone sign-in and new-device approval are not implemented. The screenshot uses empty fields instead of prototype credentials. |
| Student reset | `/forgot-password?role=student` | Student s1.3 | [Compare](./compare-student-forgot-password.png) · [App](./student-forgot-password-1440.png) · [Prototype](./student-prototype-forgot-password-1440.png) | Reset remains email-only; the prototype's phone option is not supported by the existing auth service. No email was sent during capture. |
| Student sign up | `/student/join` | Student s1.4 | [Compare](./compare-student-signup.png) · [App](./student-signup-1440.png) · [Prototype](./student-prototype-signup-1440.png) | Clerk sign-up uses name/email/password (email required). The prototype has phone required, email optional, and terms consent; those fields are not part of the current auth/profile contract. Prototype sample values are omitted. |

The student join-batch frame (s1.5) is shown only as context in [its reference capture](./student-prototype-join-batch-1440.png); the join-batch workflow belongs to a later phase.

## Phase 1 implementation

- Added the design tokens, font setup, shared styling primitives, and responsive auth/page foundations.
- Reworked the welcome/role-choice page and teacher and student authentication presentation. Clerk owns sign-in; Supabase stores application data under the Clerk JWT and RLS.
- Added the shared UI primitives and responsive teacher/student portal shell for use by subsequent phases. Ask Orbit remains disabled as previously approved; the dark theme toggle remains available with an extrapolated dark palette.
- Phase 1 itself made no backend/schema changes. Phone-based student login/device approval, teacher school name/terms persistence, and remember-me behavior remain out of scope until supported by auth contracts.

## Verification

- `npm.cmd test` — passed: 2 test files, 9 tests.
- `npm.cmd run lint` — passed with 0 errors and 28 warnings. Warnings are pre-existing and outside this Phase 1 auth/layout work (unused imports, image optimization, and a location-link warning in feature screens).
- The host `problems` diagnostic could not connect to its client; it is not counted as a successful validation. ESLint and tests completed successfully.
- The local Next.js dev server could not download the configured Google font in this network-restricted environment and fell back to the system stack. The font request should be rechecked where network access is available.
- Visual evidence is desktop-only at 1440 × 866. Differences above are explicitly non-empty; this is not a claim of pixel-perfect parity. Mobile/responsive behavior is implemented but not included in this capture set.

## Phase boundary

This is the historical Phase 1 visual handoff. Phase 2 and Phase 3 source work is documented separately; the comparison captures do not establish current authenticated end-to-end completion.
