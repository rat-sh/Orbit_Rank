# Hosted Supabase migration safety

## Recorded database status

The Phase 3 QA record says migrations `00` through `30` were applied manually in the Supabase SQL Editor to the then-empty Orbit_Rank project. It also says no standard Supabase CLI migration ledger was present. This is a recorded deployment note, not a live verification of the database's current state.

- Migrations `32` and `33` are explicitly recorded as source-only and not applied.
- The repository does not record whether migration `31` or migrations `34` through `36` were applied. Treat their status as unknown until the target project's schema and migration history are inspected.
- Do not assume a linked project is the intended project. Verify the project reference before any operation that can modify it.

See [the Phase 3 QA record](./design-qa/phase-3/README.md) for the recorded application history and limitations.

## Migration ownership and cleanup

Apply migration files in filename order; they are a versioned history, not a bag of interchangeable SQL snippets.

- `04_batches.sql` owns the `batches` table and teacher batch policy.
- `05_batch_enrollments.sql` is the single definition of `batch_enrollments` and its read policies. It does not permit students to insert their own enrollment rows.
- `28_batch_join_requests.sql` is an additive approval workflow, not a duplicate of `05`: it owns join-request storage, rate limiting, approval RPCs, and removal of the legacy direct-join RPC. Enrollment writes are restricted to approved/trusted paths.
- The obsolete `join_batch_by_code` implementation was repeated in earlier files. Those copies were removed; `28` drops any copy left by a previously applied database.
- Repeated `CREATE OR REPLACE` definitions for other functions/views are intentional later revisions in the ordered history. Do not delete them merely because the same object name appears earlier.

Editing a migration file only cleans the local source history; it does not change a database where that file was already run. Verify the target schema and recorded history before applying any reconciliation.

## Reconciliation before deployment

Do not run `supabase db push` against a linked project until its migration history and live schema have been reconciled. In particular, do not mark migrations as applied based only on this document.

1. Confirm the linked project reference and inspect the CLI migration history. These commands inspect project state; do not repair or push yet:

   ```sh
   supabase link --project-ref <project-ref>
   supabase migration list --linked
   ```

2. Inspect the live schema against the recorded `00`–`30` baseline, accounting for the fact that it was applied manually. Review any schema diff and the Dashboard SQL history if available.

3. Resolve every mismatch before using `supabase migration repair`. Only record a version as applied after verifying that the live schema contains the effects of that exact migration. Do not use a blanket repair command to silence pending migrations.

4. Inspect the live schema and migration history to establish whether `31` and `34`–`36` are already present. Migrations `32` and `33` are recorded as unapplied in the Phase 3 QA note, but still verify the target before proceeding.

5. Review each confirmed-pending migration and its dependencies in order. Apply only after the intended target and effects are clear. Never run the teacher migrations against an unknown production schema as a cleanup shortcut.

6. Run the repository's database/RLS checks against a disposable local database or an explicitly selected staging environment. Record the target, migration versions, and results; do not use real student records as test fixtures.
