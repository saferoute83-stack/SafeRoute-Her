-- Review only. Production installation and execution require separate approval.
-- This script installs preview views and an owner-run function, with no schedule.
-- The proposed windows are policy choices. Rollback removes the objects only.
-- Deletions require a prior backup to recover. Keep this schema private.
begin;
create schema if not exists safeher_retention;
revoke all on schema safeher_retention from public, anon, authenticated, service_role;

-- Preview views (no deletion) so the operator can inspect candidates first.
create or replace view safeher_retention.expired_activity_logs with (security_invoker = true) as
  select id, timestamp from public.activity_logs
  where timestamp < now() - interval '90 days';
revoke all on safeher_retention.expired_activity_logs from public, anon, authenticated, service_role;

create or replace view safeher_retention.orphan_sos_events with (security_invoker = true) as
  select id, greatest(created_at, timestamp) as at from public.sos_events
  where user_id is null and upper(status) in ('RESOLVED','CANCELLED','CLOSED')
    and created_at is not null and timestamp is not null;
revoke all on safeher_retention.orphan_sos_events from public, anon, authenticated, service_role;

-- Only sessions explicitly ended with a valid duration and known last activity.
create or replace view safeher_retention.expired_legacy_sessions with (security_invoker = true) as
  select id from public.live_sessions
  where is_active is false and created_at is not null and updated_at is not null
    and expires_in_hours > 0
    and extract(epoch from (now() - greatest(created_at, updated_at))) > expires_in_hours::bigint * 3600;
revoke all on safeher_retention.expired_legacy_sessions from public, anon, authenticated, service_role;

-- Bounded, invoker-only maintenance. Deletes at most 500 rows per table per call
-- (owner loops / schedules until counts reach zero). Returns the per-table counts
-- so each run can be logged honestly.
create or replace function safeher_retention.purge_expired_records(
  p_activity_log_days integer default 90,
  p_audit_log_days    integer default 365,
  p_orphan_sos_days   integer default 30
)
returns table(
  activity_logs_deleted bigint,
  audit_logs_deleted    bigint,
  orphan_sos_deleted    bigint,
  live_sessions_deleted  bigint
)
language plpgsql security invoker set search_path = '' as $$
declare v_a bigint; v_au bigint; v_s bigint; v_l bigint;
begin
  if p_activity_log_days is null or p_audit_log_days is null or p_orphan_sos_days is null
     or p_activity_log_days < 1 or p_audit_log_days < 1 or p_orphan_sos_days < 1 then
    raise exception 'retention windows must be at least 1 day' using errcode='22023';
  end if;

  with batch as materialized (
    select id from public.activity_logs
    where timestamp < now() - make_interval(days => p_activity_log_days)
    order by timestamp, id limit 500 for update skip locked
  ), removed as (
    delete from public.activity_logs a using batch b where a.id = b.id returning 1
  ) select count(*) into v_a from removed;

  with batch as materialized (
    select id from public.audit_logs
    where timestamp < now() - make_interval(days => p_audit_log_days)
    order by timestamp, id limit 500 for update skip locked
  ), removed as (
    delete from public.audit_logs a using batch b where a.id = b.id returning 1
  ) select count(*) into v_au from removed;

  -- Orphaned emergency events ONLY (user_id IS NULL). Owner-linked events are
  -- never touched here.
  with batch as materialized (
    select id from safeher_retention.orphan_sos_events
    where at < now() - make_interval(days => p_orphan_sos_days)
    order by at, id limit 500 for update skip locked
  ), removed as (
    delete from public.sos_events a using batch b where a.id = b.id returning 1
  ) select count(*) into v_s from removed;

  -- Legacy live_sessions past their own declared expiry.
  with batch as materialized (
    select id from safeher_retention.expired_legacy_sessions
    order by id limit 500 for update skip locked
  ), removed as (
    delete from public.live_sessions a using batch b where a.id = b.id returning 1
  ) select count(*) into v_l from removed;

  return query select v_a, v_au, v_s, v_l;
end $$;
revoke all on function safeher_retention.purge_expired_records(integer, integer, integer)
  from public, anon, authenticated, service_role;

comment on function safeher_retention.purge_expired_records(integer, integer, integer) is
  'SafeHer telemetry retention sweep: ages out activity_logs, audit_logs, orphaned (user_id IS NULL) sos_events and expired legacy live_sessions in bounded batches. Owner-run only. See docs/DATA-RETENTION.md.';
commit;
