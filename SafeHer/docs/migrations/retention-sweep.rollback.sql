-- Removes this proposal only. Cannot recover any previously deleted rows.
begin;
drop function if exists safeher_retention.purge_expired_records(integer, integer, integer);
drop view if exists safeher_retention.expired_activity_logs;
drop view if exists safeher_retention.orphan_sos_events;
drop view if exists safeher_retention.expired_legacy_sessions;
commit;
