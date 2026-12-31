-- Rollback for retention-sweep.proposal.sql.
-- Removes only this proposal's objects. Leaves the shared safeher_retention
-- schema in place (PR #10 and the account_links proposal also use it). No data
-- is affected — the function only ever deleted aged/orphaned telemetry when
-- explicitly called.
drop function if exists safeher_retention.purge_expired_records(integer, integer, integer);
drop view if exists safeher_retention.expired_activity_logs;
drop view if exists safeher_retention.orphan_sos_events;
