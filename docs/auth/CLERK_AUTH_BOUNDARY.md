# Orbit authentication boundary: Clerk + Supabase Postgres

## Ownership and request flow

- **Clerk is the only authentication provider.** Clerk owns sign-up, sign-in, password recovery, email verification, MFA/session lifecycle, and the external user identity. The application does not call Supabase Auth for login or use it as a fallback.
- **Supabase is the application-data platform.** Postgres, RLS, Storage, and RPCs use the signed-in Clerk session JWT through Supabase Third-Party Auth.
- Orbit keeps `public.users.id` as its internal UUID so existing foreign keys remain stable. `public.users.clerk_user_id` maps the Clerk `sub` to that row. Policies and database functions resolve the internal UUID through `public.current_app_user_id()`; they must not treat `auth.uid()` as the Clerk-to-Orbit profile mapping.
- On first authenticated app access, the server profile-linking route provisions or links the Orbit role/profile row. Ordinary browser reads/writes then use the publishable Supabase key and the Clerk session JWT under RLS.
- Clerk secret keys and the Supabase server-only secret key must never reach browser code. The browser uses only the public Clerk publishable key and Supabase publishable key.

## Local configuration and dashboard setup

- Local keys belong in ignored `.env.local`; this document intentionally contains no key values.
- Clerk was manually connected to the Supabase project as a Third-Party Auth provider in the earlier setup. The JWT must identify an authenticated application user with the claims expected by the configured provider; do not paste a Supabase legacy JWT secret into Clerk.
- A protected Orbit route redirects to the Clerk-hosted sign-in page. That verifies the redirect boundary only; it does not prove a successful sign-in or signed-in RLS access.

## Migration and legacy-user status

- The historical rollout notes report migrations 00–30 were executed through Supabase Dashboard SQL Editor and catalog-checked at that time. The record is not a fresh live-schema verification. Do not treat “currently empty” as the present database state, and do not blindly re-run or push migrations.
- The earlier target baseline was reported to have no Supabase Auth users. No Supabase Auth user export/import or Clerk legacy-user import was performed. Do not run a user migration unless a real legacy Supabase Auth account set is identified and separately reviewed.
- The Clerk cutover migration preserves Orbit UUIDs, adds the Clerk ID mapping, removes the `auth.users` foreign-key/creation-trigger dependency, and rewrites policies/functions/views that previously used `auth.uid()` directly.
- Deployment status for later migrations is tracked in the [Phase 3 progress report](../design-qa/phase-3/README.md). A source migration file is not evidence that it is deployed.

## Current source and verification status

- Source includes the Clerk SDK/provider, session-token bridge to Supabase, profile-linking route, and the Clerk identity cutover migration.
- No `supabase.auth` calls are part of the intended application flow. Supabase JS is used for database/RPC access with the Clerk session token.
- A production Next.js build and targeted lint for the teacher test, persistent paper-review, and student exam screens passed in this UI pass. Three existing `<img>` optimization warnings remain in the student exam runner.
- Browser QA confirmed the public landing page renders and a protected teacher route redirects to Clerk sign-in. No credentials were entered and no signed-in app session or RLS operation was verified. The preview also logged blocked Clerk client-probe/telemetry requests, so authenticated visual QA remains open.
- No Supabase migration, external invitation, user import, payment, or production action was performed in this UI pass.

## References

- [Clerk + Supabase third-party auth](https://supabase.com/docs/guides/auth/third-party/clerk)
- [Clerk's Supabase user migration](https://clerk.com/docs/guides/development/migrating/supabase)
- [Clerk Next.js SDK](https://clerk.com/docs/reference/nextjs/overview)
