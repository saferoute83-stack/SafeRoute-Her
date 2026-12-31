# Data retention review (Phase 4)

How each kind of personal data is kept, cleaned and deleted today, and where the
cleanup lives. The DB-side
purges are **review-only proposals** that need separate owner approval. This
review distinguishes the application behavior from the proposals in PRs #10 and #12.

## Summary

| Data | Store | Deleted on account deletion? | Ongoing cleanup | Status |
|---|---|---|---|---|
| Location history / live shares | `share_sessions` (JSONB, capped) | Yes (explicit + cascade) | App purge after 24h; **PR #10** proposes cleanup after restarts | app live + proposal under review |
| Verification / reset / email-change links | `account_links` (digest only) | Yes (cascade) | Consumed on use; expiry+version enforced; **the account link proposal** purges expired | app live + proposal under review |
| SOS records | `sos_events` | Yes (cascade) when `user_id` set; **legacy `user_id IS NULL` rows survive** | Proposed cleanup of old, explicitly closed orphaned rows | app live + proposal under review |
| Notifications | `notifications` | Yes (explicit + cascade) | Retained; optional age purge (not built) | retained |
| Activity logs | `activity_logs` | No owner FK (masked email + opaque id in text) | **retention-sweep** (default 90d) | app cap live + proposal under review |
| Audit logs | `audit_logs` | Security record (kept longer for audit integrity) | **retention-sweep** (default 365d) | app live + proposal under review |
| Legacy live sessions | `live_sessions` | No owner link; verify usage before approval | Proposed cleanup of inactive rows with confirmed expiry | proposal under review |
| Messaging receipts | `message_receipts` (append-only) | Yes (cascade) | Optional age purge in README-messaging-deploy | disabled feature |
| Deleted accounts | account-linked rows | — | `safeher_delete_account` transaction | excludes independent logs and backups |

## Per-type notes

**Location history / live shares.** `share_sessions` stores the latest fix plus a
capped history as JSONB; `active`/`expires_at` are columns so startup hydrates
only live, unexpired rows. Links expire on access, and the app purges ended/old
rows after `SHARE_PURGE_HOURS` (24h). The audit found that the hourly app purge
can miss persisted rows after a restart or while the web service sleeps. Codex's
PR #10 adds a DB-side, bounded, owner-run purge that closes this gap without any
runtime change. See the pending proposals below.

**Verification / reset / email-change links.** `account_links` stores only a
sha256 digest of the secret (never the token), one row per `(user, purpose)`,
with an expiry and a token version. A link is consumed atomically on use
(`DELETE … RETURNING`) and rejected if expired or version-stale. It is removed
when the account is deleted (FK cascade). The only residue is an **expired,
unused** link for a user who never requests another — a digest-only row with no
secret. `account-links-retention.proposal.sql` (review only) removes
expired rows in bounded batches, mirroring PR #10's pattern in the same private
`safeher_retention` schema with distinct objects. Rehearsed on isolated
PostgreSQL: preview, bounded 500-row batches, repeat=0, fresh links preserved,
rollback clean.

**SOS records.** New `sos_events` are bound to an owner (`user_id`, cascade) and
removed on account deletion. SOS history stays linked to the account so users can retain evidence.
A test on isolated PostgreSQL confirmed that
owner-linked events cascade-delete but **legacy rows with `user_id IS NULL`
(created before the column existed) survive every deletion** and hold precise
`lat`/`lng`. `retention-sweep.proposal.sql` only targets ownerless records marked
RESOLVED, CANCELLED or CLOSED. Both creation and event timestamps must be
known and older than the threshold (default 30 days). Open, ambiguous and
owner-linked events are excluded.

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
(default 365d, preserving the admin trail) — and also clears legacy
`live_sessions` rows only when explicitly inactive, both timestamps are
known and the positive lifetime has elapsed since the later timestamp.
The owner-only function was rehearsed on isolated PostgreSQL. Still decide final windows, redaction of free-text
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
preview and batched maintenance function.

The separate `retention-sweep.proposal.sql` defines an owner-run function
`safeher_retention.purge_expired_records(integer, integer, integer)`.
Each call removes at most 500 qualifying rows per table, skipping locked rows.
The arguments are positive, non-null day counts for activity logs, audit logs and
closed ownerless SOS events respectively. The legacy session rule uses each
record's own lifetime. The function runs with invoker rights. The schema and
objects exclude PUBLIC, anon, authenticated and service_role. Keep the schema
out of the exposed API schemas.

Before any production use, confirm the approved windows, inspect counts with
the exact predicates in the function (including the SOS date filter and audit
log window), check legal holds and verify a restorable backup. Installation,
execution and scheduling each require explicit approval. No schedule is created.
Check the counts returned by each batch. A zero count can also mean rows were
locked. The rollback script removes the proposed objects, leaving the private
schema for other proposals. Recovering deleted records requires a backup.

### Companion: retention-indexes.proposal.sql (review-only)

`retention-sweep` scans `activity_logs.timestamp`, `audit_logs.timestamp` and the
orphaned `sos_events` subset — none of which are indexed in the base schema, so
each sweep call scans the whole telemetry table. `retention-indexes.proposal.sql`
adds three additive, reversible indexes so those scans are index-backed:
`activity_logs(timestamp, id)`, `audit_logs(timestamp, id)` and a **partial**
`sos_events(created_at) WHERE user_id IS NULL` (kept tiny; it never competes with
the owner index on the hot path). It changes no table, column, policy, grant or
row. Apply it alongside the sweep for a maintenance window; on a populated table,
prefer `CREATE INDEX CONCURRENTLY` (outside a transaction) to avoid locking.
`retention-indexes.rollback.sql` drops only the three indexes. The synthetic
rehearsal `retention-indexes.test.sql` proves the indexes exist, the SOS index is
partial, each age-out scan uses its index, the sweep's results are unchanged, and
rollback leaves the owner index intact; it refuses to run on a networked server.
