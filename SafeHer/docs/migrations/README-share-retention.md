# Proposed cleanup for ended location shares

The web server expires links on access and restores only active, unexpired
shares on startup. The hourly process can therefore miss persisted rows after
a restart or while the web service sleeps. This proposal covers only rows in
`public.share_sessions`. It leaves accounts, SOS records and unrelated tables
alone. It changes neither the validity of live links nor the backup policy.

## Review and rehearsal

The SQL file lives outside the server migration path. No deployment invokes
it. The isolated PostgreSQL 17 rehearsal in `bash tests/restore-drill.sh`
covers the proposal on synthetic records. Confirm the 24-hour policy,
deletion authority, legal holds, recovery plan and responsible operator before
any production action. Confirm the target schema name is unused or contains
only the reviewed objects under the intended operator. Keep it outside all
exposed API schemas.

Installation creates a private eligibility view and an owner-run maintenance
function. It schedules nothing. It requires separate database approval.
For a read-only preview after approved installation use only an aggregate.

```sql
select count(*) as eligible from safeher_retention.eligible_shares;
```

A row must be inactive for a day by its update and end timestamps, or have
expired more than a day ago with no recent update or later recorded expiry.
A missing update time or malformed relevant JSON timestamp prevents removal.
Never copy row contents, phone numbers, tokens or coordinates into a report.

## Optional operation after explicit deletion approval

Approve the initial cleanup and any recurring schedule separately. Use the
database owner with an isolated maintenance connection. Each invocation of
`safeher_retention.purge_batch()` removes at most 250 eligible rows, skips
locked rows and returns a count. Run a single transaction, inspect only the
count, and roll back on unexpected results. Verify the remaining aggregate
after commit. Recheck skipped or malformed rows separately. If a schedule is
approved, use one owner-controlled hourly job independent of Render wakeups.
Track missed runs and counts. Never expose the function to a browser, HTTP
route or general application role.

Disable the job first if unexpected results occur. Revoke access to the job
and review the eligibility query. Removing the job or function cannot undo
committed deletions. Any approved recovery must be isolated and must preserve
revocations and elapsed expirations. Never reactivate an expired share.
