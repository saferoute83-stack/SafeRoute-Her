#!/usr/bin/env bash
# SafeHer Route — recovery rehearsal on SYNTHETIC data only.
#
# Exercises the whole backup → encrypt → checksum → decrypt → restore → verify
# loop against a throwaway local PostgreSQL cluster. It never touches a real
# database, never reads production rows, opens no network listener and uses only
# invented records. Run it to validate scripts/backup-db.sh and the recovery
# runbook before trusting them. Requires PostgreSQL client+server tools and gpg,
# and must be run as a NORMAL user (initdb refuses to run as root).
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."   # SafeHer root

[[ "$(id -u)" != "0" ]] || { echo "Run as a non-root user (initdb refuses root)." >&2; exit 2; }
for t in python3 initdb pg_ctl psql createdb pg_dump pg_restore gpg sha256sum; do
  command -v "$t" >/dev/null || { echo "Missing tool: $t" >&2; exit 2; }
done

scratch=$(mktemp -d /tmp/safeher-verify.XXXXXXXX)
for key in "${!PG@}" "${!BACKUP_@}"; do unset "$key"; done
unset SAFEHER_DB_URL DRY_RUN
export PGHOST="$scratch" PGPORT=56433 PGUSER=fixture PGDATABASE=postgres
export GNUPGHOME="$scratch/gnupg"; mkdir -p "$GNUPGHOME"; chmod 700 "$GNUPGHOME"
cleanup() {
  [[ -e "$scratch/src/postmaster.pid" ]] && pg_ctl -D "$scratch/src" -m fast -w stop >/dev/null 2>&1 || true
  python3 -c 'import shutil,sys;shutil.rmtree(sys.argv[1],ignore_errors=True)' "$scratch" 2>/dev/null || rm -rf "$scratch"
}
trap cleanup EXIT

initdb --auth-local=trust --auth-host=reject --no-locale --encoding=UTF8 -U fixture -D "$scratch/src" >/dev/null
pg_ctl -D "$scratch/src" -l "$scratch/log" -o "-c listen_addresses='' -k $scratch -p $PGPORT" -w start >/dev/null
export PGOPTIONS='-c client_min_messages=warning'
sql() { psql -X -q --set ON_ERROR_STOP=1 "$@"; }

sql -c "create role anon; create role authenticated; create role service_role bypassrls"
createdb original
createdb recovered

# Build the real production shape: schema (seeds stripped) + server migrations.
python3 - <<'PY' | sql -d original
import pathlib,re
s=pathlib.Path("server/supabase_schema.sql").read_text()
print(re.sub(r'^INSERT INTO .*?;','',s,flags=re.M|re.S))
PY
for m in server/migrations/*.sql; do sql -d original -f "$m"; done

# Synthetic records only — invented IDs, no real people, no real coordinates.
sql -d original <<'SQL'
CREATE SCHEMA unrelated;
CREATE TABLE unrelated.private_fixture(id integer);
SET ROLE service_role;
INSERT INTO users(id,full_name,email,role,status) VALUES ('own','Synthetic User','own@example.invalid','user','active');
INSERT INTO profiles(id,full_name,email) VALUES ('own','Synthetic User','own@example.invalid');
INSERT INTO trusted_contacts(id,user_id,name,phone) VALUES ('ct','own','Synthetic Contact','000000000');
INSERT INTO sos_events(id,user_id,lat,lng) VALUES ('ev','own',0,0);
INSERT INTO share_sessions(token,owner_id,data,expires_at) VALUES ('tok','own','{}',now()+interval '1 hour');
UPDATE share_sessions SET active=false WHERE token='tok';
INSERT INTO user_personalization(user_id,data) VALUES ('own','{"theme":"forest"}');
INSERT INTO announcements(id,title,body,status) VALUES ('an','T','B','published');
INSERT INTO notifications(id,user_id,announcement_id,title,body) VALUES ('nt','own','an','T','B');
INSERT INTO account_links(user_id,purpose,digest,email,version,expires_at)
  VALUES ('own','reset','deadbeef','own@example.invalid',0,now()+interval '1 hour');
SQL

# Back up `original` through the shipped script, encrypted (symmetric) + checksummed.
printf '%s\n' 'synthetic-rehearsal-pass' > "$scratch/pass"
PGDATABASE=original BACKUP_DIR="$scratch/backups" BACKUP_GPG_PASSPHRASE_FILE="$scratch/pass" \
  bash scripts/backup-db.sh >/dev/null
archive=$(ls "$scratch"/backups/safeher-*.dump.gpg)

# Verify checksum, then decrypt and restore into a clean database.
( cd "$scratch/backups" && sha256sum -c "$(basename "$archive").sha256" >/dev/null )
gpg --batch --yes --pinentry-mode loopback --passphrase-file "$scratch/pass" \
    --decrypt --output "$scratch/archive.dump" "$archive" 2>/dev/null
# A schema-scoped archive may include CREATE SCHEMA public on PostgreSQL 17.
pg_restore --list "$scratch/archive.dump" | sed "/ SCHEMA - public /d" > "$scratch/restore.list"
pg_restore --use-list="$scratch/restore.list" --exit-on-error --no-owner -d recovered "$scratch/archive.dump"

# An unrelated schema and its content must stay outside the application backup.
[[ $(sql -d recovered -Atc "select to_regnamespace('unrelated') is null") == t ]]

# Rehearse only the proposed expiry policy on synthetic restored data.
sql -d recovered -f docs/migrations/account-links-retention.proposal.sql
sql -d recovered <<'SQL'
INSERT INTO users (id,full_name,email,role,status)
SELECT 'fixture-'||i,'Test',i||'@example.invalid','user','active' FROM generate_series(1,501) i;
INSERT INTO account_links(user_id,purpose,digest,email,version,expires_at)
SELECT id,'reset',id,email,0,now()-interval '1 hour' FROM users WHERE id LIKE 'fixture-%';
DO $$
BEGIN
  IF has_function_privilege('service_role','safeher_retention.purge_expired_links()','execute')
    OR has_schema_privilege('anon','safeher_retention','usage')
    OR has_schema_privilege('authenticated','safeher_retention','usage')
    THEN RAISE EXCEPTION 'Retention access is too broad'; END IF;
  IF (SELECT count(*) FROM safeher_retention.expired_account_links) <> 501 THEN RAISE EXCEPTION 'Preview mismatch'; END IF;
  IF safeher_retention.purge_expired_links() <> 500 THEN RAISE EXCEPTION 'Batch size mismatch'; END IF;
  IF safeher_retention.purge_expired_links() <> 1 THEN RAISE EXCEPTION 'Remaining batch mismatch'; END IF;
  IF safeher_retention.purge_expired_links() <> 0 THEN RAISE EXCEPTION 'Not idempotent'; END IF;
END $$;
SQL
sql -d recovered -f docs/migrations/account-links-retention.rollback.sql
[[ $(sql -d recovered -Atc "select to_regprocedure('safeher_retention.purge_expired_links()') is null") == t ]]
echo "Isolated account link preview, 500/1/0 purge batches and rollback passed."

# Recovery validation checklist (fails loudly on any gap).
sql -d recovered <<'SQL'
DO $$
BEGIN
  IF NOT has_table_privilege('service_role','public.notifications','insert')
     OR NOT has_table_privilege('service_role','public.account_links','delete')
     OR NOT has_function_privilege('service_role','public.safeher_delete_account(text)','execute')
     OR has_function_privilege('anon','public.safeher_delete_account(text)','execute')
     OR has_function_privilege('authenticated','public.safeher_delete_account(text)','execute')
     THEN RAISE EXCEPTION 'Incorrect restored permissions'; END IF;
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity) < 14
     THEN RAISE EXCEPTION 'RLS not fully restored'; END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='public' AND c.relkind='r'
         AND (NOT c.relrowsecurity
           OR has_table_privilege('anon', c.oid, 'select,insert,update,delete')
           OR has_table_privilege('authenticated', c.oid, 'select,insert,update,delete')))
     THEN RAISE EXCEPTION 'RLS off or browser roles can read restored tables'; END IF;
  IF NOT EXISTS (SELECT FROM users u JOIN profiles p ON p.id=u.id
       JOIN trusted_contacts c ON c.user_id=u.id
       JOIN user_personalization z ON z.user_id=u.id
       JOIN notifications n ON n.user_id=u.id JOIN announcements a ON a.id=n.announcement_id
       JOIN sos_events e ON e.user_id=u.id
       WHERE u.id='own' AND a.status='published')
     THEN RAISE EXCEPTION 'Referential integrity lost on restore'; END IF;
  IF NOT EXISTS (SELECT FROM share_sessions WHERE token='tok' AND active IS FALSE)
     THEN RAISE EXCEPTION 'Revoked share not preserved'; END IF;
  IF NOT EXISTS (SELECT FROM account_links WHERE user_id='own' AND purpose='reset')
     THEN RAISE EXCEPTION 'Account link row lost'; END IF;
  -- Deletion still cascades on the recovered copy.
  PERFORM safeher_delete_account('own');
  IF EXISTS (SELECT FROM profiles WHERE id='own')
     OR EXISTS (SELECT FROM trusted_contacts WHERE user_id='own')
     OR EXISTS (SELECT FROM share_sessions WHERE owner_id='own')
     OR EXISTS (SELECT FROM notifications WHERE user_id='own')
     OR EXISTS (SELECT FROM user_personalization WHERE user_id='own')
     OR EXISTS (SELECT FROM account_links WHERE user_id='own')
     OR EXISTS (SELECT FROM sos_events WHERE user_id='own')
     THEN RAISE EXCEPTION 'Account deletion did not fully cascade on recovered copy'; END IF;
END $$;
SQL
echo "Recovery rehearsal passed: encrypted backup, checksum, decrypt, restore, RLS, grants, integrity and deletion cascade on synthetic data."

# Test the separate telemetry proposal only in this private, disposable cluster.
sql -d recovered -f docs/migrations/retention-sweep.proposal.sql
PGOPTIONS='-c safeher.rehearsal=on -c client_min_messages=warning' sql -d recovered -f docs/migrations/retention-sweep.test.sql
sql -d recovered -f docs/migrations/retention-sweep.rollback.sql
[[ $(sql -d recovered -Atc "select to_regprocedure('safeher_retention.purge_expired_records(integer,integer,integer)') is null and to_regclass('safeher_retention.expired_legacy_sessions') is null") == t ]]
echo "Owner-only telemetry rehearsal and object rollback passed."
