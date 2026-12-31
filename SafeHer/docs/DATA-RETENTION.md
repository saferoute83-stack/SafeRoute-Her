# Data retention review (Phase 4)

How each kind of personal data is kept, cleaned and deleted today, and where the
cleanup lives. Nothing here runs against production automatically; the DB-side
purges are **review-only proposals** that need separate owner approval. This
review also records the independent verification of Codex's PR #10.

## Summary

| Data | Store | Deleted on account deletion? | Ongoing cleanup | Status |
|---|---|---|---|---|
| Location history / live shares | `share_sessions` (JSONB, capped) | Yes (explicit + cascade) | App purge after 24h; **PR #10** closes the restart gap | app live + proposal under review |
| Verification / reset / email-change links | `account_links` (digest only) | Yes (cascade) | Consumed on use; expiry+version enforced; **this PR's proposal** purges expired | app live + proposal under review |
| SOS records | `sos_events` | Yes (cascade) when `user_id` set; **legacy `user_id IS NULL` rows survive** | **retention-sweep** ages out orphaned rows | app live + proposal under review |
| Notifications | `notifications` | Yes (explicit + cascade) | Retained; optional age purge (not built) | retained |
| Activity logs | `activity_logs` | No owner FK (masked email + opaque id in text) | **retention-sweep** (default 90d) | app cap live + proposal under review |
| Audit logs | `audit_logs` | Security record (kept longer for audit integrity) | **retention-sweep** (default 365d) | app live + proposal under review |
| Legacy live sessions | `live_sessions` | No owner link; writer methods unused (demo row only) | **retention-sweep** clears rows past `expires_in_hours` | proposal under review |
| Messaging receipts | `message_receipts` (append-only) | Yes (cascade) | Optional age purge in README-messaging-deploy | disabled feature |
| Deleted accounts | account-linked rows | — | `safeher_delete_account` transaction | excludes independent logs and backups |

## Per-type notes

**Location history / live shares.** `share_sessions` stores the latest fix plus a
capped history as JSONB; `active`/`expires_at` are columns so startup hydrates
only live, unexpired rows. Links expire on access, and the app purges ended/old
rows after `SHARE_PURGE_HOURS` (24h). The audit found that the hourly app purge
can miss persisted rows after a restart or while the web service sleeps. Codex's
PR #10 adds a DB-side, bounded, owner-run purge that closes this gap without any
runtime change. See the review verdict below.

**Verification / reset / email-change links.** `account_links` stores only a
sha256 digest of the secret (never the token), one row per `(user, purpose)`,
with an expiry and a token version. A link is consumed atomically on use
(`DELETE … RETURNING`) and rejected if expired or version-stale. It is removed
when the account is deleted (FK cascade). The only residue is an **expired,
unused** link for a user who never requests another — a digest-only row with no
secret. `account-links-retention.proposal.sql` (this PR, review-only) removes
expired rows in bounded batches, mirroring PR #10's pattern in the same private
`safeher_retention` schema with distinct objects. Rehearsed on isolated
PostgreSQL: preview, bounded 500-row batches, repeat=0, fresh links preserved,
rollback clean.

**SOS records.** New `sos_events` are bound to an owner (`user_id`, cascade) and
removed on account deletion. A woman's own SOS history is retained by design
while her account lives — deleting it silently could remove evidence she may
need. The Phase-5 (Cycle 5) audit confirmed, on isolated PostgreSQL, that
owner-linked events cascade-delete but **legacy rows with `user_id IS NULL`
(created before the column existed) survive every deletion** and hold precise
`lat`/`lng`. `retention-sweep.proposal.sql` ages out ONLY those orphaned rows
(default 30 days), never owner-linked ones.

**Notifications.** Retained for the account's lifetime and removed on deletion
(explicit delete + owner FK). An optional age-based purge (e.g. read + older than
N days) is reasonable but not built; it is a product decision, not a safety one.

**Activity and audit logs.** The activity table has no owner column (messages
carry MASKED emails `p***@domain` and opaque user ids) and the audit table has
no cascading relationship with the account (it keeps `admin_id`/`target` for
audit integrity). A limit on the in-memory list does not expire persisted
records, so both tables grow without bound and retain identifiers of deleted
users. `retention-sweep.proposal.sql` (review-only) time-bounds both —
activity_logs at a shorter window (default 90d) and audit_logs at a longer one
(default 365d, preserving the admin trail) — and also clears any legacy
`live_sessions` row past its own expiry. Service-role only; rehearsed on
isolated PostgreSQL (cascade + survival gap + sweep + idempotency + RLS + grants
+ input validation all pass). Still decide final windows, redaction of free-text
fields, and the backup erasure procedure with the operator before relying on a
complete deletion claim.

**Messaging receipts.** `message_receipts` is an append-only history populated by
the `safeher_record_receipt` trigger; it never stores webhook bodies, phone
numbers, links or tokens — only status transitions. It cascade-deletes with its
delivery and the owner. Optional retention purges are documented, approval-gated,
in `README-messaging-deploy.md`. The feature remains disabled.

**Deleted accounts.** `safeher_delete_account(owner_key)` removes, in one
transaction, the account's `share_sessions`, `user_personalization`,
`notifications`, `trusted_contacts`, `profiles` and `users`; `sos_events`,
`account_links` and the messaging tables follow by `ON DELETE CASCADE`. The
in-memory fallback also purges messaging via `store.purgeUser`. The synthetic restore exercises linked rows in the base schema.
Optional messaging tables have a separate fixture in `tests/restore-drill.sh`.
The delete function does not remove independent logs or backups.

## Pending retention proposals

PR #10 proposes an operator-only cleanup for ended shares. That draft is separate
from this release. Check timestamps, malformed records, concurrency, legal holds
and recovery before approving any cleanup. The account link SQL only defines a
preview and batched maintenance function. `retention-sweep.proposal.sql` (Cycle 5)
adds a single `safeher_purge_expired_records(activity_days, audit_days,
orphan_sos_days)` function for the telemetry tables and orphaned/expired location
rows, with `retention-sweep.rollback.sql`. Running any of these proposals in
production — installation, scheduling or deletion — requires separate permission.
Rolling back a function cannot recover deleted records.

**Owner scheduling (when approved).** Apply `retention-sweep.proposal.sql`, then
call e.g. `select * from public.safeher_purge_expired_records();` on a daily
schedule (Supabase `pg_cron`, or any external job using the service role). The
function returns the per-table delete counts so each run can be logged honestly.
Start with a dry inspection (`select count(*) …` with the same predicates) before
the first live run.
