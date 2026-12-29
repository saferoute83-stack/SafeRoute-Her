# Messaging migrations — deployment & rollback (for Codex)

Automatic messaging stays **disabled**; these migrations only prepare durable,
owner-scoped storage so consent, delivery records, de-duplication, provider
receipts and retry history survive restarts once the feature is approved.
**Do not apply to production without owner approval.** Apply to an isolated /
staging database first.

## Files & apply order
1. `messaging.sql` — base: `message_consent`, `message_deliveries` (already in
   the repo; already written-to by `messaging/store.js`).
2. `messaging-receipts.sql` — **additive (Phase 2)**: `message_receipts`
   append-only provider-receipt / retry-history log, retention helper indexes.
3. Rollback: `messaging-receipts.rollback.sql` (removes only the additive parts).

```bash
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f messaging.sql
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f messaging-receipts.sql
# rollback the additive migration if needed (base tables/data untouched):
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f messaging-receipts.rollback.sql
```

Both are idempotent (`IF NOT EXISTS`), so re-running is safe.

## Verified in isolation (evidence)
Applied against a throwaway **PostgreSQL 16** cluster with synthetic data
(stub `users` / `trusted_contacts` parents + roles `anon`/`authenticated`/
`service_role`). All checks passed:
- duplicate `idempotency_key` insert → rejected (unique violation) ⇒ de-dup holds;
- bad `status` / bad `kind` inserts → rejected (check constraints);
- **deleting a user row cascades** and removes that owner's `message_consent`,
  `message_deliveries` **and** `message_receipts` (account-deletion cleanup);
- rollback drops only `message_receipts` (+ its index); base tables & data remain.

(No production or staging Supabase was touched; this was a local cluster with
synthetic data, torn down after the run.)

## Account-deletion compatibility — ACTION FOR CODEX
All three tables have `... references public.users(id) on delete cascade`, so
they are cleaned up **only if the account-deletion path deletes the `users`
row**. Confirm the `safeher_delete_account(owner_key)` RPC either:
- deletes the `public.users` row (cascade then removes all messaging rows), **or**
- explicitly deletes `message_consent` / `message_deliveries` / `message_receipts`
  for the owner.

The application layer also now purges these records on deletion
(`store.purgeUser`, called from `deleteAccount`), which covers the in-memory
fallback and is a defensive explicit delete on Supabase.

## Wiring `message_receipts` (optional, when the feature is enabled)
The table is inert until something writes to it. When messaging is enabled, add a
single append in `messaging/store.js` (e.g. `recordReceipt({delivery_id, user_id,
provider_message_id, status, raw_status})`) and call it from
`SecureMessagingService.ingestWebhook` after each applied status update. Keep it
**append-only** (the grant is `select, insert` — no update/delete) and never
store a phone number, link or message body in `detail`.

## RLS / permissions
Every table has RLS enabled and all privileges revoked from
`public/anon/authenticated`; only `service_role` may read/write (receipts:
insert+select only). The app uses private Express sessions with the service-role
key server-side — never a browser identity.

## Retention
`messaging-receipts.sql` ends with commented, owner-approval-gated purge
statements and ships `received_at` / `created_at` indexes to support them. Do not
enable automatic purging without approval.
