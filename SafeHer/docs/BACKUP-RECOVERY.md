# Backup & recovery (Supabase free plan)

SafeHer's data lives in one Supabase Postgres project. The free plan has **no
point-in-time recovery** and only short automated snapshots, so a deliberate,
encrypted, off-box **logical backup** is the safety net. This doc and the two
scripts under `scripts/` give the owner a safe-by-default procedure. Nothing
here runs automatically, exports production data, or performs a real restore —
the operator runs it with their own credentials and explicit intent.

- `scripts/backup-db.sh` — read-only `pg_dump` with safe defaults + encryption + checksum + retention.
- `scripts/verify-restore.sh` — isolated backup→restore→verify rehearsal on **synthetic** data.

## What is backed up
`pg_dump` captures the whole `public` schema and its data: accounts, profiles,
trusted contacts, SOS events, share sessions, personalization, announcements,
notifications, account-link digests, and (once installed) the messaging tables,
plus the `safeher_*` functions/triggers. Dumps use `--no-owner --no-privileges
--no-acl` so they restore cleanly into any target without the managed project's
role grants. Supabase's own `auth.*`/`storage.*` schemas are managed by Supabase
and are out of scope here.

## 1. Credentials (never on the command line)
Use the **direct** connection string (not the pooler) from the Supabase
dashboard → Project Settings → Database. Put the password in `~/.pgpass`
(`chmod 600`) and export the parts, or pass the whole URL on a trusted machine:

```bash
export PGHOST=db.<ref>.supabase.co PGPORT=5432 PGUSER=postgres PGDATABASE=postgres
# password read from ~/.pgpass — never typed on argv or committed
```

## 2. Encryption (required by the script)
Backups contain personal data and must be encrypted **before** they leave the
machine. Preferred is asymmetric (the private key never sits next to the
backups):

```bash
export BACKUP_GPG_RECIPIENT=ops@your-org.example      # gpg public key imported
BACKUP_DIR=/secure/backups bash scripts/backup-db.sh
```

Symmetric is also supported (`BACKUP_GPG_PASSPHRASE_FILE=/path`, `chmod 600`).
The script refuses to run unencrypted unless you set `BACKUP_ALLOW_PLAINTEXT=1`
on purpose (only ever for a throwaway local copy).

## 3. Retention policy
- **Cadence:** at least daily while the service is live; also on demand before any migration.
- **Keep:** last 7 daily archives minimum (`BACKUP_MIN_KEEP`), and drop encrypted
  archives older than 14 days (`BACKUP_RETENTION_DAYS`) — tune to your storage.
- **Location:** copy each `*.dump.gpg` + its `.sha256` to storage **off** the app
  host (e.g. object storage with versioning + lifecycle). Never keep the only
  copy on the server being backed up.
- **Keys:** store the GPG private key / passphrase separately from the backups,
  with its own rotation. A backup you cannot decrypt is not a backup.
- **Access:** backups and keys are personal data under the project's privacy
  policy; limit access to the named operator(s).

## 4. Recovery runbook
Rehearse on an **isolated** database first — never restore over production
without approval and a current fresh backup.

1. Fetch the chosen `safeher-<ts>.dump.gpg` and its `.sha256` from off-box storage.
2. Verify integrity: `sha256sum -c safeher-<ts>.dump.gpg.sha256`.
3. Decrypt: `gpg --output restore.dump --decrypt safeher-<ts>.dump.gpg`.
4. Restore into a **new/empty** target (not production):
   `pg_restore --exit-on-error --no-owner -d "$TARGET_URL" restore.dump`.
5. Run the validation checklist below.
6. Only after approval and validation, cut over (see rollback).

## 5. Recovery validation checklist
`scripts/verify-restore.sh` automates all of these on synthetic data; for a real
recovery, confirm each on the restored copy before cutover:
- [ ] `pg_restore` completed with `--exit-on-error` and no errors.
- [ ] Every `public` table has **RLS enabled**; `anon`/`authenticated` have **no** read grant.
- [ ] Referential integrity holds (a user joins to its profile, contacts, notifications, personalization, SOS events).
- [ ] Revoked/ended share sessions are still `active = false` (no link silently reopens).
- [ ] Account-link rows are digests only (no raw tokens anywhere).
- [ ] `safeher_delete_account(<id>)` still cascades fully on the restored copy.
- [ ] Row counts for key tables match the source (or the expected point in time).
- [ ] App boots against the restored DB and `/api/ready` is healthy.

## 6. Rollback / cutover
- Take a **fresh backup of production first**, even when it looks broken — it is your undo.
- Prefer restoring into a **new** database and repointing `SUPABASE_URL`/keys, so the
  original is untouched and you can switch back by reverting the env.
- If you must restore in place, do it in a maintenance window, keep the pre-restore
  backup, and verify the checklist before reopening traffic.
- A restore **cannot** undo already-committed deletions made after the backup; the
  backup's point in time is the recovery floor. Note expected data loss up front.
- Keep revocations and elapsed expirations intact; never reactivate an expired share
  as a side effect of recovery.

## Rehearsal evidence
`scripts/verify-restore.sh` builds the real production schema (`supabase_schema.sql`
+ `server/migrations/*.sql`) in a throwaway PostgreSQL cluster, inserts synthetic
rows, runs `backup-db.sh` (encrypted + checksummed), verifies the checksum,
decrypts, `pg_restore`s into a clean database, and asserts the full checklist
including the deletion cascade. It touches no real data and tears the cluster
down afterwards. Run it as a non-root user with PostgreSQL + gpg installed.
