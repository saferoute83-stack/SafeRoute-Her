#!/usr/bin/env bash
# Synthetic backup rehearsal. No network listener, credentials or production rows.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
scratch=$(mktemp -d /tmp/safeher-drill.XXXXXXXX)
# Ignore inherited connection settings and bind to our private UNIX socket only.
for key in ${!PG@}; do unset "$key"; done
export PGHOST="$scratch" PGPORT=56432 PGUSER=fixture PGDATABASE=postgres
cleanup() {
  if [[ -e "$scratch/source/postmaster.pid" ]]; then
    pg_ctl -D "$scratch/source" -m fast -w stop >/dev/null || return
  fi
  python3 -c 'import shutil,sys;shutil.rmtree(sys.argv[1])' "$scratch"
}
trap cleanup EXIT
initdb --auth-host=reject --auth-local=trust --no-locale --encoding=UTF8 -U fixture -D "$scratch/source" >/dev/null
pg_ctl -D "$scratch/source" -l "$scratch/log" -o "-c listen_addresses='' -k $scratch -p $PGPORT" -w start >/dev/null
export PGOPTIONS='-c client_min_messages=warning'
sql() { psql -X -q --set ON_ERROR_STOP=1 "$@"; }
sql -c 'create role anon; create role authenticated; create role service_role bypassrls'
createdb original
createdb recovered
python3 - <<'PY' | sql -d original
import pathlib,re
schema=pathlib.Path("server/supabase_schema.sql").read_text()
print(re.sub(r'^INSERT INTO .*?;', '', schema, flags=re.M|re.S))
PY
for script in server/migrations/*.sql; do sql -d original -f "$script"; done
sql -d original <<'SQL'
SET ROLE service_role;
INSERT INTO users(id,full_name,email) VALUES ('owner','Test','owner@example.invalid');
INSERT INTO profiles(id,full_name,email) VALUES ('owner','Test','owner@example.invalid');
INSERT INTO trusted_contacts(id,user_id,name,phone) VALUES ('contact','owner','Test','000000000');
INSERT INTO share_sessions(token,owner_id,data,expires_at) VALUES ('link','owner','{}',now()+interval '1 hour');
UPDATE share_sessions SET active=false WHERE token='link';
INSERT INTO announcements(id,title,body,status) VALUES ('notice','Test','Fixture','published');
INSERT INTO notifications(id,user_id,announcement_id,title,body) VALUES ('inbox','owner','notice','Test','Fixture');
SQL
pg_dump --format=custom --no-owner -f "$scratch/archive" original
pg_restore --exit-on-error --no-owner -d recovered "$scratch/archive"
sql -d recovered <<'SQL'
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND rowsecurity) <> 14
  OR EXISTS (SELECT FROM pg_tables WHERE schemaname='public' AND
      (NOT rowsecurity OR has_table_privilege('anon', 'public.'||tablename,'select')
       OR has_table_privilege('authenticated','public.'||tablename,'select')))
  OR NOT has_table_privilege('service_role','public.notifications','insert')
  OR NOT EXISTS (SELECT FROM users u JOIN profiles p ON p.id=u.id
      JOIN trusted_contacts c ON c.user_id=u.id JOIN notifications n ON n.user_id=u.id
      JOIN announcements a ON a.id=n.announcement_id WHERE u.id='owner' AND a.status='published')
  OR NOT EXISTS (SELECT FROM share_sessions WHERE token='link' AND active IS FALSE)
  THEN RAISE EXCEPTION 'Recovery checks failed'; END IF;
END $$;
SQL
echo "Synthetic dump and restore passed for accounts, contacts, revoked shares, announcements, inbox, RLS and grants."
