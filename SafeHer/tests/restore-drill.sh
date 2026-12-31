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

# The retention proposal remains outside automatic deployment.
for round in 1 2; do
  sql -d recovered -f docs/migrations/share-retention.proposal.sql
done
sql -d recovered -f tests/share-retention-fixture.sql
# An in-flight owner operation has precedence over an overlapping purge.
sql -d recovered -c "insert into public.share_sessions(token,owner_id,active,updated_at,data)
  values ('locked-fixture','owner',false,now()-interval '2 days','{}')"
coproc share_lock { psql -X -qAt --set ON_ERROR_STOP=1 -d recovered; }
locker_pid=$share_lock_PID
echo "begin; select 'locked' from public.share_sessions where token='locked-fixture' for update;" >&"${share_lock[1]}"
read -r -t 10 marker <&"${share_lock[0]}"
[[ "$marker" == locked ]]
[[ "$(PGOPTIONS='-c statement_timeout=5000' sql -At -d recovered -c 'select safeher_retention.purge_batch()')" == 0 ]]
echo 'rollback;' >&"${share_lock[1]}"
echo '\q' >&"${share_lock[1]}"
wait "$locker_pid"
[[ "$(sql -At -d recovered -c 'select safeher_retention.purge_batch()')" == 1 ]]
echo 'Synthetic retention preview, role isolation, expiry, row locks, bounded batches and repeat cleanup passed.'

# Review the proposed messaging migrations on the disposable target only.
for round in 1 2; do
  sql -d recovered -f docs/migrations/messaging.sql
  sql -d recovered -f docs/migrations/messaging-receipts.sql
done
sql -d recovered <<'SQL'
SET ROLE service_role;
INSERT INTO users(id,full_name,email) VALUES ('other','Other','other@example.invalid');
INSERT INTO message_consent(user_id,contact_id) VALUES ('owner','contact');
INSERT INTO message_deliveries(user_id,contact_id,session_id,idempotency_key)
  VALUES ('owner','contact','session','test');
UPDATE message_deliveries SET attempts=1 WHERE idempotency_key='test';
UPDATE message_deliveries SET status='provider_accepted' WHERE idempotency_key='test';
UPDATE message_deliveries SET status='delivered' WHERE idempotency_key='test';
UPDATE message_deliveries SET status='delivered' WHERE idempotency_key='test';
DO $$
BEGIN
  IF (SELECT count(*) FROM message_receipts) <> 4
     OR has_table_privilege('service_role','message_receipts','UPDATE,DELETE,TRUNCATE')
     OR EXISTS (SELECT FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'message_%'
       AND (NOT rowsecurity OR has_table_privilege('anon','public.'||tablename,'SELECT,INSERT,UPDATE,DELETE')
       OR has_table_privilege('authenticated','public.'||tablename,'SELECT,INSERT,UPDATE,DELETE')))
     THEN RAISE EXCEPTION 'Unexpected history or permissions'; END IF;
  BEGIN
    INSERT INTO message_consent(user_id,contact_id) VALUES ('other','contact');
    RAISE EXCEPTION 'Cross-owner consent accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    INSERT INTO message_deliveries(user_id,contact_id,session_id,idempotency_key)
      VALUES ('other','contact','session','unrelated');
    RAISE EXCEPTION 'Cross-owner delivery accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    INSERT INTO message_receipts(delivery_id,user_id,status,attempts,cancelled)
      SELECT id,'other','read',1,false FROM message_deliveries;
    RAISE EXCEPTION 'Cross-owner receipt accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    UPDATE message_deliveries SET status='invalid';
    RAISE EXCEPTION 'Unknown delivery status accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO message_deliveries(user_id,contact_id,session_id,idempotency_key)
      VALUES ('owner','contact','session','test');
    RAISE EXCEPTION 'Duplicate delivery accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
SQL
sql -d recovered -f docs/migrations/messaging-receipts.rollback.sql
sql -d recovered <<'SQL'
SET ROLE service_role;
UPDATE message_deliveries SET status='read';
DO $$
BEGIN
  IF (SELECT count(*) FROM message_receipts) <> 4
     OR has_table_privilege('service_role','message_receipts','INSERT') THEN
    RAISE EXCEPTION 'Rollback changed history or retained insert permission';
  END IF;
END $$;
SQL
sql -d recovered -f docs/migrations/messaging-receipts.sql
sql -d recovered <<'SQL'
SET ROLE service_role;
UPDATE message_deliveries SET cancelled=true;
DO $$
BEGIN
  IF (SELECT count(*) FROM message_receipts) <> 5 THEN
    RAISE EXCEPTION 'Trigger did not resume'; END IF;
  PERFORM safeher_delete_account('owner');
  IF EXISTS (SELECT FROM message_consent) OR EXISTS (SELECT FROM message_deliveries)
    OR EXISTS (SELECT FROM message_receipts) OR NOT EXISTS (SELECT FROM users WHERE id='other')
    THEN RAISE EXCEPTION 'Account cleanup failed'; END IF;
END $$;
SQL
echo 'Optional messaging rehearsal passed for cross-owner constraints, history, grants, duplicate prevention, rollback and deletion.'
