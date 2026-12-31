# Back up and recover SafeHer

The free database plan needs a separately verified backup process. Check the latest successful backup, retention, storage coverage and restore options with the project owner. The scripts here do not set a schedule or export any data on deployment. A production export, restore or cutover requires approval.

## Scope

The logical dump includes the public schema, rows, role grants, policies and functions. It can include accounts, contact numbers, live tracking data, SOS records, location history and account link digests. Treat both the source and every copy as private. Supabase-managed auth, storage objects, cluster roles, secrets and private maintenance schemas need separate recovery arrangements. Check additional extensions and cross-schema dependencies on an isolated target before relying on a dump.

## Practice without production access

Run `bash scripts/verify-restore.sh` on Linux as a normal user with PostgreSQL 17 tools, Python 3 and GnuPG available. The script clears inherited database and backup settings and uses a new cluster listening only on its private Unix socket. It inserts invented records, encrypts the dump, verifies the checksum, restores it, checks application grants and RLS, exercises the proposed account-link cleanup and rollback, and tests deletion. It also checks that an unrelated schema was excluded. Finally, the script exercises the proposed owner-only retention sweep and rolls back its objects on that same disposable cluster. See [Data retention](DATA-RETENTION.md) for the protected rows and approval steps. This does not establish that production has a usable backup.

## Approved operator export

1. Use a trusted host. Set separate `PGHOST`, `PGPORT`, `PGUSER` and `PGDATABASE` values from the direct connection settings. For remote exports use `PGSSLMODE=verify-full` and a trusted CA certificate via `PGSSLROOTCERT`. Keep the password in a private 0600 pgpass file. Use an absolute path for `PGPASSFILE`. The script rejects a connection URL, a password environment variable and plaintext output.
2. Choose a private 0700 directory outside the repository and set its absolute path as `BACKUP_DIR`. Set `BACKUP_GPG_RECIPIENT` to a trusted, verified full key fingerprint in the operator keyring. Alternatively use `BACKUP_GPG_PASSPHRASE_FILE` with an absolute path to a private nonempty 0400 or 0600 file. Keep recovery keys separate and test their availability.
3. Run `DRY_RUN=1 bash scripts/backup-db.sh` to check the plan without connecting. After approval, run `bash scripts/backup-db.sh` with the settings above. The script streams the dump into GPG. Check the exit status and inspect the encrypted file and checksum before copying both to access-controlled off-site storage. Keep a trusted checksum manifest separate from the copies.
4. Agree on maximum data loss, recovery time and a responsible operator. Daily backups plus a backup before approved migrations are a starting proposal. Alert on missing or failed runs. Pruning is off by default. Only after the owner approves a retention policy, set `BACKUP_RETENTION_DAYS` and `BACKUP_MIN_KEEP` (default 7). These controls apply to complete encrypted local archive pairs created by this script. They do not manage off-site copies or legal holds.

## Restore to isolation

Use a trusted archive and a fresh isolated database with reviewed roles and dependencies. Point libpq at that target using separate settings and verify its identity first. Never restore a dump from an untrusted source. Use a private working directory on an encrypted volume. Set `ARCHIVE` to the encrypted filename in that directory.

```bash
set -euo pipefail
umask 077
sha256sum --check "$ARCHIVE.sha256"
gpg --output restore.dump --decrypt "$ARCHIVE"
pg_restore --list restore.dump | sed '/ SCHEMA - public /d' > restore.list
pg_restore --use-list=restore.list --exit-on-error --no-owner --dbname="$PGDATABASE" restore.dump
```

The list assumes the empty target already has the public schema. It omits only the schema creation entry. Retain the grants and inspect the result. Remove decrypted material from the private working area after the rehearsal.

- Compare schema versions and aggregate counts. Check relationships, RLS and server permissions. Verify browser roles have no table privileges or account deletion function access.
- Confirm the database-backed readiness probe, account isolation and deletion with synthetic fixtures. Disable outgoing notifications and public access throughout recovery.
- Reconcile deletions, revocations, changed passwords, withdrawn consent and expired links since the snapshot. Prevent old links and sessions from becoming valid again. Include older backups in the deletion and retention policy.
- Obtain separate approval before reconnecting traffic. Keep a verified fallback and document the elapsed time, recovery point and access controls. Application rollback and database recovery are separate operations.

See [Operations](OPERATIONS.md) for the release and rollback checks.

## Production evidence and role review

Before launch, record the latest successful production backup time, its
retention window, the restore destination available for the plan and who
controls recovery keys. The project health and SQL interfaces alone do not
establish these facts. Check Supabase Database → Backups. If managed recovery
is unavailable, obtain explicit approval for a scheduled encrypted export,
private off-site storage and a restore rehearsal on an isolated target.
Record the recovery time and any transactions the snapshot would lose.

The service role currently has direct TRUNCATE, REFERENCES and TRIGGER grants
on the application tables. The web server uses row operations. Review all
other consumers before reducing these grants. Capture the existing grants
without application data in staging, use a separate migration role for DDL,
and test the full account, session, notification and deletion flows with the
proposed reduced privileges. Preserve the prior grant list for rollback.
Production role changes require approval. Browser roles should retain no
direct access. Check the current grant list with this read-only query.

```sql
select table_name, privilege_type
from information_schema.table_privileges
where table_schema = 'public' and grantee = 'service_role'
  and privilege_type in ('TRUNCATE','REFERENCES','TRIGGER')
order by table_name, privilege_type;
```
