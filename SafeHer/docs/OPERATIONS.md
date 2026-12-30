# SafeHer web operations

## Recovery rehearsal

Check the Supabase project's actual backup window, last successful backup and
restore options with the owner. A free plan does not establish a recovery point.
Agree on acceptable data loss and downtime before relying on any backup.
Use restricted, encrypted storage and a retention schedule for authorized
exports. Keep secrets, exports, user addresses and live links out of source
control, build artifacts, tickets and chat.

From SafeHer with PostgreSQL 17 tools, Python 3 and Bash installed, run
`bash tests/restore-drill.sh` as an unprivileged user. This starts a disposable
cluster on a private Unix socket, strips demo inserts from the bootstrap,
applies the server migrations, creates synthetic rows, makes a custom-format
dump and restores it to a separate empty database. It checks account and
contact ownership, stopped shares, announcements, notifications, RLS and role
access. A separate stage rehearses the optional messaging proposals on the
restored fixture, including owner isolation, rollback and account deletion. The
`tests/database-integrity.mjs` exercises the optional messaging schema in
PGlite. Neither test accesses Supabase or establishes production recoverability.

For an authorized recovery exercise, choose a private isolated target and
disable outbound messaging, webhooks and access by normal clients. Restore
an approved backup there. Verify checksums, schema versions, row counts,
grants, constraints, ownership and aggregate integrity. Review any credentials
and objects stored outside the database. Reconcile deletions, revoked sessions,
ended links, consent withdrawals and post-backup changes before restoring
access. Record actual recovery point and elapsed time. Never restore over
production or apply migrations there without separate approval.

## Health and regression checks

Run from SafeHer with the full deployment SHA in the shell variable `revision`.

```sh
node scripts/verify-release.mjs "$revision" --wait
node scripts/verify-coverage.mjs "$revision"
```

The first command checks release metadata and public assets. The second makes
paced requests against public landmarks for the 100 packaged regions. Compare
each travel mode and Nearby. Some journeys share geometry across priorities.
Missing facility data cannot establish safety. Recheck map dates, OpenStreetMap
attribution, regional access restrictions and browser suggestions after a map
refresh. Keep genuine mode-specific routing outside packaged regions subject to
approved provider coverage and capacity. Evaluate larger Valhalla graphs offline
before any new hosting or data transfer.

Use Render events and application metrics for deploys, startup time, memory
headroom, restarts, repeated 5xx responses and failed database hydration.
Send alerts only to an approved operator channel. Record counts and timings
without coordinates, email addresses, tokens or full request URLs. Never send
an emergency message as a health check.

Measure a first visit after natural idle separately from repeat visits.
Correlate with startup logs. The end-to-end request includes network, platform
wake, process startup and data loading. A process startup measurement alone
does not establish the cold response time. Keep the current host and cost
unless the owner approves a change. See [Deployment](RENDER-AUTODEPLOY.md)
for trigger selection and rollback.

## Backups on the Free plan

[Supabase recommends regular off-site exports for Free projects](https://supabase.com/docs/guides/platform/backups).
Check the database Backups page for the latest usable restore point and retention.
When none is available, agree on a private destination, access, encryption,
retention and export authorization before scheduling an owner-run logical
backup. Include schema, role definitions and application data. Keep any
storage objects under a separate backup policy. Test a restore before relying
on the recovery window. A connected project and passing database queries
provide no evidence of backup retention.
