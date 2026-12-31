-- ============================================================================
-- PROPOSAL (NOT APPLIED TO PRODUCTION) — scheduled telemetry retention sweep
-- ============================================================================
-- Phase 4 of the backend production closure. REVIEW ARTIFACT: this work does NOT
-- run it against production. The operator (or Codex, as release owner) decides
-- whether and when to apply it and how often to call it.
--
-- Additive; installs nothing automatic and changes no data on load. It reuses
-- the private safeher_retention schema used by PR #10 (share_sessions) and the
-- account_links proposal, and defines DISTINCT objects — it does not touch their
-- tables. The operator owns the schema; never expose it through the Data API.
--
-- WHY — what account deletion does NOT reach (confirmed on isolated PostgreSQL,
-- see retention-sweep.test.sql):
--   * safeher_delete_account cascades a user's own rows (incl. user-linked
--     sos_events and account_links via ON DELETE CASCADE). That is correct.
--   * NOT reachable per-account, and otherwise unbounded:
--       - activity_logs  : no owner column; messages carry MASKED emails and
--                          opaque user ids. Short retention (default 90d).
--       - audit_logs     : admin trail (admin_id, target). Longer retention for
--                          audit integrity (default 365d).
--       - sos_events WHERE user_id IS NULL : legacy rows predating the user_id
--                          column; hold precise lat/lng; cannot cascade. Aged out
--                          on their own timer (default 30d). Owner-linked events
--                          are never touched here (guarded by user_id IS NULL).
--       - live_sessions  : legacy table, no owner link; its writer methods are
--                          unused today (production holds only the demo row), but
--                          any row past its own expires_in_hours is cleared so a
--                          future re-wiring cannot orphan location data.
--
-- Safety: invoker-only, search_path '', bounded 500-row batches with FOR UPDATE
-- SKIP LOCKED (safe to overlap/retry), revoked from EVERY Data-API role incl.
-- service_role (owner-run only). It deletes ONLY aged/orphaned telemetry — never
-- users, profiles, contacts, shares, personalization, or any owner-linked live
-- record. Fully reversible (retention-sweep.rollback.sql).
-- ============================================================================
begin;
create schema if not exists safeher_retention;
revoke all on schema safeher_retention from public, anon, authenticated, service_role;

-- Preview views (no deletion) so the operator can inspect candidates first.
create or replace view safeher_retention.expired_activity_logs with (security_invoker = true) as
  select id, timestamp from public.activity_logs
  where timestamp < now() - interval '90 days';
revoke all on safeher_retention.expired_activity_logs from public, anon, authenticated, service_role;

create or replace view safeher_retention.orphan_sos_events with (security_invoker = true) as
  select id, coalesce(created_at, timestamp) as at from public.sos_events
  where user_id is null;
revoke all on safeher_retention.orphan_sos_events from public, anon, authenticated, service_role;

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
  if p_activity_log_days < 1 or p_audit_log_days < 1 or p_orphan_sos_days < 1 then
    raise exception 'retention windows must be at least 1 day';
  end if;

  with batch as materialized (
    select id from public.activity_logs
    where timestamp < now() - make_interval(days => p_activity_log_days)
    order by timestamp limit 500 for update skip locked
  ), removed as (
    delete from public.activity_logs a using batch b where a.id = b.id returning 1
  ) select count(*) into v_a from removed;

  with batch as materialized (
    select id from public.audit_logs
    where timestamp < now() - make_interval(days => p_audit_log_days)
    order by timestamp limit 500 for update skip locked
  ), removed as (
    delete from public.audit_logs a using batch b where a.id = b.id returning 1
  ) select count(*) into v_au from removed;

  -- Orphaned emergency events ONLY (user_id IS NULL). Owner-linked events are
  -- never touched here.
  with batch as materialized (
    select id from public.sos_events
    where user_id is null
      and coalesce(created_at, timestamp) < now() - make_interval(days => p_orphan_sos_days)
    order by coalesce(created_at, timestamp) limit 500 for update skip locked
  ), removed as (
    delete from public.sos_events a using batch b where a.id = b.id returning 1
  ) select count(*) into v_s from removed;

  -- Legacy live_sessions past their own declared expiry.
  with batch as materialized (
    select id from public.live_sessions
    where coalesce(updated_at, created_at, now())
          + make_interval(hours => coalesce(expires_in_hours, 2)) < now()
    order by coalesce(updated_at, created_at) limit 500 for update skip locked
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
