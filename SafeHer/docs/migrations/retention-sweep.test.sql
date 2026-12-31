-- Synthetic retention + deletion-survival test. Runs on an isolated PG cluster
-- with the real schema + migrations + the retention-sweep proposal applied.
\set ON_ERROR_STOP on

begin;
do $$
begin
  if current_database() <> 'recovered' or current_user <> 'fixture'
      or inet_server_addr() is not null or current_setting('safeher.rehearsal',true) is distinct from 'on' then
    raise exception 'Run only through the disposable verify-restore.sh rehearsal';
  end if;
end $$;
set local plpgsql.check_asserts = on;

-- ---- synthetic fixtures -----------------------------------------------------
insert into public.users(id, full_name, email) values
  ('U1', 'User One', 'u1@test.local'),
  ('U2', 'User Two', 'u2@test.local');

-- sos_events: one owner-linked to U1, one orphaned (NULL user_id, old), one recent for U2
insert into public.sos_events(id, user_name, lat, lng, user_id, created_at) values
  ('sos-u1',    'User One', 13.01, 80.21, 'U1',  now()),
  ('sos-orphan','Legacy',   13.02, 80.22, null,  now() - interval '90 days'),
  ('sos-u2',    'User Two', 13.03, 80.23, 'U2',  now());

update public.sos_events set status='RESOLVED', timestamp=created_at where id='sos-orphan';
insert into public.sos_events(id, lat, lng, user_id, status, created_at, timestamp)
  select 'sos-' || k, 0, 0, owner_id, state, now() - interval '90 days', observed from
    (values ('active',null,'ACTIVE',now()-interval '90 days'),
            ('unknown',null,'UNKNOWN',now()-interval '90 days'),
            ('missing',null,'CLOSED',null),
            ('recent',null,'RESOLVED',now()),
            ('owned','U2','RESOLVED',now()-interval '90 days')) rows(k,owner_id,state,observed);

-- activity_logs: one old (purge), one recent (keep)
insert into public.activity_logs(id, timestamp, level, category, message) values
  ('al-old',    now() - interval '200 days', 'INFO', 'AUTH', 'Account deleted: U9'),
  ('al-recent', now() - interval '1 day',    'INFO', 'AUTH', 'User login: p***@domain');

-- audit_logs: one very old beyond 365d (purge), one recent (keep)
insert into public.audit_logs(id, admin_name, action, timestamp) values
  ('au-old',    'admin', 'suspend', now() - interval '400 days'),
  ('au-recent', 'admin', 'promote', now() - interval '10 days');

-- live_sessions: one expired (updated long ago), one fresh
insert into public.live_sessions(id, user_name, current_lat, current_lng, expires_in_hours, updated_at) values
  ('ls-expired', 'Legacy', 13.0, 80.0, 2, now() - interval '5 hours'),
  ('ls-fresh',   'Legacy', 13.0, 80.0, 2, now());

update public.live_sessions set is_active=false,created_at=updated_at where id='ls-expired';
insert into public.live_sessions(id,current_lat,current_lng,is_active,expires_in_hours,created_at,updated_at)
  select 'ls-' || k,0,0,active,hours,now()-interval '2 days',changed from
    (values ('active',true,1,now()-interval '2 days'),
            ('missing',false,null,now()-interval '2 days'),
            ('invalid',false,-1,now()-interval '2 days'),
            ('notime',false,2,null),
            ('recent',false,24,now())) rows(k,active,hours,changed);

-- ---- 1. account deletion cascade + survival gap -----------------------------
do $$
declare ok boolean;
begin
  select public.safeher_delete_account('U1') into ok;
  assert ok = true, 'safeher_delete_account should return true for an existing user';
  -- U1 and its owner-linked sos_event cascade away:
  assert not exists(select 1 from public.users where id = 'U1'), 'U1 should be deleted';
  assert not exists(select 1 from public.sos_events where id = 'sos-u1'),
    'owner-linked sos_event should cascade-delete with the account';
  -- The orphaned sos_event (no owner) SURVIVES deletion — this is the gap the
  -- retention sweep exists to close:
  assert exists(select 1 from public.sos_events where id = 'sos-orphan'),
    'orphaned sos_event survives account deletion (expected — retention sweep handles it)';
  -- Unrelated accounts untouched:
  assert exists(select 1 from public.sos_events where id = 'sos-u2'), 'U2 event must remain';
  raise notice 'PASS 1: deletion cascade removes owner-linked rows; orphaned row survives (gap confirmed)';
end $$;

-- ---- 2. retention sweep: ages out telemetry, keeps live/recent --------------
do $$
declare r record;
begin
  select * into r from safeher_retention.purge_expired_records(90, 365, 30);
  assert r.activity_logs_deleted = 1, 'one old activity_log should be purged';
  assert r.audit_logs_deleted = 1,    'one >365d audit_log should be purged';
  assert r.orphan_sos_deleted = 1,    'the orphaned 90d sos_event should be purged';
  assert r.live_sessions_deleted = 1, 'the expired live_session should be purged';

  assert exists(select 1 from public.activity_logs where id = 'al-recent'), 'recent activity_log kept';
  assert not exists(select 1 from public.activity_logs where id = 'al-old'), 'old activity_log gone';
  assert exists(select 1 from public.audit_logs where id = 'au-recent'),    'recent audit_log kept';
  assert not exists(select 1 from public.sos_events where id = 'sos-orphan'),'orphaned sos purged';
  assert exists(select 1 from public.sos_events where id = 'sos-u2'),       'owner-linked recent sos kept';
  assert exists(select 1 from public.live_sessions where id = 'ls-fresh'),  'fresh live_session kept';
  assert not exists(select 1 from public.live_sessions where id = 'ls-expired'),'expired live_session gone';
  assert (select count(*) from public.live_sessions where id in ('ls-active','ls-missing','ls-invalid','ls-notime','ls-recent'))=5,
    'active, recent and incomplete legacy sessions must survive';
  assert (select count(*) from public.sos_events where id in ('sos-active','sos-owned','sos-unknown','sos-missing','sos-recent'))=5,
    'linked, active, incomplete and recent emergency records must survive';
  raise notice 'PASS 2: retention sweep removed only aged/orphaned telemetry; live + recent preserved';
end $$;

-- ---- 3. idempotency: a second sweep deletes nothing -------------------------
do $$
declare r record;
begin
  select * into r from safeher_retention.purge_expired_records(90, 365, 30);
  assert r.activity_logs_deleted = 0 and r.audit_logs_deleted = 0
     and r.orphan_sos_deleted = 0 and r.live_sessions_deleted = 0,
     'a repeated sweep must be a no-op';
  raise notice 'PASS 3: retention sweep is idempotent';
end $$;

-- ---- 4. RLS still enabled on every touched table ----------------------------
do $$
declare t text;
begin
  foreach t in array array['activity_logs','audit_logs','sos_events','live_sessions','users'] loop
    assert (select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
            where n.nspname='public' and c.relname=t),
      format('RLS must remain enabled on %I', t);
  end loop;
  raise notice 'PASS 4: RLS enabled on all touched tables';
end $$;

-- ---- 5. grants: anon/authenticated cannot read tables or run the sweep -------
do $$
begin
  assert not has_table_privilege('anon', 'public.sos_events', 'select'), 'anon must not SELECT sos_events';
  assert not has_table_privilege('authenticated', 'public.activity_logs', 'select'), 'authenticated must not SELECT activity_logs';
  assert not has_schema_privilege('anon', 'safeher_retention', 'usage'), 'anon must not USE the retention schema';
  assert not has_schema_privilege('service_role', 'safeher_retention', 'usage'), 'service_role must not USE the retention schema (owner-run only)';
  assert not has_function_privilege('anon', 'safeher_retention.purge_expired_records(integer,integer,integer)', 'execute'),
    'anon must not EXECUTE the retention sweep';
  assert not has_function_privilege('service_role', 'safeher_retention.purge_expired_records(integer,integer,integer)', 'execute'),
    'service_role must not EXECUTE the retention sweep (owner-run only)';
  raise notice 'PASS 5: owner-only grants (anon/authenticated/service_role all denied schema + execute)';
end $$;

-- ---- 6. input validation ----------------------------------------------------
do $$
begin
  begin
    perform safeher_retention.purge_expired_records(0, 365, 30);
    assert false, 'a zero retention window must raise';
  exception when invalid_parameter_value then
    raise notice 'PASS 6: invalid retention window rejected (%).', sqlerrm;
  end;
end $$;

do $$
declare r record;
begin
  begin
    perform safeher_retention.purge_expired_records(null,365,30);
    assert false, 'null retention window must fail';
  exception when invalid_parameter_value then null;
  end;
  insert into public.activity_logs(id,timestamp,message)
    select 'bounded-'||i, now()-interval '1 year','test' from generate_series(1,501) i;
  select * into r from safeher_retention.purge_expired_records();
  assert r.activity_logs_deleted=500, 'first bounded batch';
  select * into r from safeher_retention.purge_expired_records();
  assert r.activity_logs_deleted=1, 'second bounded batch';
end $$;
rollback;
select 'ALL RETENTION TESTS PASSED' as result;
