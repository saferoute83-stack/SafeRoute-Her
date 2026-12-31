-- Synthetic rehearsal for retention-indexes.proposal.sql.
-- Run on an ISOLATED PostgreSQL after applying, in order:
--   supabase_schema.sql
--   migrations/20261219101040_production_integrity.sql
--   docs/migrations/retention-sweep.proposal.sql
--   docs/migrations/retention-indexes.proposal.sql
-- Uses synthetic rows only. Wrapped in a transaction and rolled back, so it
-- leaves no data behind. Any failed assertion aborts with an error.
\set ON_ERROR_STOP on
begin;

-- Safety guard: refuse to run against a networked (production) server, and
-- require the operator to opt in by setting safeher.rehearsal=on at connection
-- time (e.g. PGOPTIONS="-c safeher.rehearsal=on"). The test itself must not set
-- it, so this cannot be bypassed by running the file directly on a real DB.
do $$
begin
  if inet_server_addr() is not null
     or current_setting('safeher.rehearsal', true) is distinct from 'on' then
    raise exception 'Run only on an isolated rehearsal cluster (local socket + safeher.rehearsal=on)';
  end if;
end $$;

-- 1. All three indexes exist.
do $$
begin
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='activity_logs_timestamp_idx')
    then raise exception 'missing index activity_logs_timestamp_idx'; end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='audit_logs_timestamp_idx')
    then raise exception 'missing index audit_logs_timestamp_idx'; end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='sos_events_orphan_created_idx')
    then raise exception 'missing index sos_events_orphan_created_idx'; end if;
  raise notice 'OK 1: all three retention indexes present';
end $$;

-- 2. The partial SOS index is defined only over orphaned rows (user_id IS NULL).
do $$
declare def text;
begin
  select indexdef into def from pg_indexes
    where schemaname='public' and indexname='sos_events_orphan_created_idx';
  if position('user_id IS NULL' in def) = 0 then
    raise exception 'sos_events_orphan_created_idx is not partial on user_id IS NULL: %', def;
  end if;
  raise notice 'OK 2: SOS orphan index is partial (user_id IS NULL)';
end $$;

-- 3. The sweep's scan queries are index-backed (seqscan disabled forces the
--    planner onto the index that the proposal added; the index name must appear
--    in the chosen plan).
do $$
declare plan jsonb; txt text;
begin
  set local enable_seqscan = off;

  execute 'explain (format json) select id from public.activity_logs '
       || 'where timestamp < now() - interval ''90 days'' order by timestamp, id limit 500'
    into plan;
  txt := plan::text;
  if position('activity_logs_timestamp_idx' in txt) = 0 then
    raise exception 'activity_logs age-out does not use its index: %', txt; end if;

  execute 'explain (format json) select id from public.audit_logs '
       || 'where timestamp < now() - interval ''365 days'' order by timestamp, id limit 500'
    into plan;
  txt := plan::text;
  if position('audit_logs_timestamp_idx' in txt) = 0 then
    raise exception 'audit_logs age-out does not use its index: %', txt; end if;

  execute 'explain (format json) select id from public.sos_events '
       || 'where user_id is null and created_at < now() - interval ''30 days'' order by created_at, id limit 500'
    into plan;
  txt := plan::text;
  if position('sos_events_orphan_created_idx' in txt) = 0 then
    raise exception 'orphan sos_events age-out does not use its partial index: %', txt; end if;

  raise notice 'OK 3: activity/audit/orphan-SOS age-out scans are index-backed';
end $$;

-- 4. Functional correctness is unchanged by the indexes: an owner-linked SOS and
--    a fresh orphan survive; only an old RESOLVED orphan and old logs age out.
do $$
declare r record;
begin
  insert into public.users(id, full_name, email)
    values ('idx-owner', 'Idx Owner', 'idx-owner@example.com');

  -- Old orphan, resolved -> should be swept.
  insert into public.sos_events(id, user_name, lat, lng, status, created_at, timestamp)
    values ('sos-old-orphan', 'anon', 13.0, 80.2, 'RESOLVED', now() - interval '60 days', now() - interval '60 days');
  -- Old orphan but still ACTIVE -> must NOT be swept (status filter).
  insert into public.sos_events(id, user_name, lat, lng, status, created_at, timestamp)
    values ('sos-old-active', 'anon', 13.0, 80.2, 'ACTIVE', now() - interval '60 days', now() - interval '60 days');
  -- Owner-linked old+resolved -> must NOT be swept (user_id not null).
  insert into public.sos_events(id, user_id, user_name, lat, lng, status, created_at, timestamp)
    values ('sos-owned', 'idx-owner', 'Idx Owner', 13.0, 80.2, 'RESOLVED', now() - interval '60 days', now() - interval '60 days');
  -- Old + new logs.
  insert into public.activity_logs(id, timestamp, message) values ('al-old', now() - interval '200 days', 'old');
  insert into public.activity_logs(id, timestamp, message) values ('al-new', now() - interval '1 day', 'new');
  insert into public.audit_logs(id, admin_name, action, timestamp) values ('au-old','sys','x', now() - interval '400 days');
  insert into public.audit_logs(id, admin_name, action, timestamp) values ('au-new','sys','x', now() - interval '1 day');

  select * into r from safeher_retention.purge_expired_records(90, 365, 30);
  if r.activity_logs_deleted <> 1 then raise exception 'expected 1 activity log aged out, got %', r.activity_logs_deleted; end if;
  if r.audit_logs_deleted    <> 1 then raise exception 'expected 1 audit log aged out, got %', r.audit_logs_deleted; end if;
  if r.orphan_sos_deleted    <> 1 then raise exception 'expected 1 orphan SOS aged out, got %', r.orphan_sos_deleted; end if;

  if not exists (select 1 from public.sos_events where id='sos-old-active')
    then raise exception 'an ACTIVE orphan was swept — must be preserved'; end if;
  if not exists (select 1 from public.sos_events where id='sos-owned')
    then raise exception 'an OWNER-linked SOS was swept — must be preserved'; end if;
  if not exists (select 1 from public.activity_logs where id='al-new')
    then raise exception 'a fresh activity log was swept'; end if;
  raise notice 'OK 4: sweep results unchanged by indexes; active/owned/fresh rows preserved';
end $$;

-- 5. Rollback removes exactly the three indexes and nothing else.
do $$
begin
  drop index if exists public.activity_logs_timestamp_idx;
  drop index if exists public.audit_logs_timestamp_idx;
  drop index if exists public.sos_events_orphan_created_idx;
  if exists (select 1 from pg_indexes where schemaname='public'
             and indexname in ('activity_logs_timestamp_idx','audit_logs_timestamp_idx','sos_events_orphan_created_idx'))
    then raise exception 'rollback did not drop all three indexes'; end if;
  -- The owner index added by the integrity migration must still be present.
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='sos_events_owner_idx')
    then raise exception 'rollback wrongly removed the owner index'; end if;
  raise notice 'OK 5: rollback drops only the three proposed indexes';
end $$;

rollback;
