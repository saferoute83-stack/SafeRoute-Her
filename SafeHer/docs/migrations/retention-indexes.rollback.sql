-- Rollback for retention-indexes.proposal.sql. Drops only the three additive
-- indexes; no table, column, policy, grant or row is affected.
--
-- LIVE PRODUCTION NOTE: prefer DROP INDEX CONCURRENTLY (outside a transaction)
-- on a busy table to avoid blocking concurrent queries.
begin;
drop index if exists public.activity_logs_timestamp_idx;
drop index if exists public.audit_logs_timestamp_idx;
drop index if exists public.sos_events_orphan_created_idx;
commit;
