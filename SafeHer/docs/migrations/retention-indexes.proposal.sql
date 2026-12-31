-- Review only. Production installation requires separate owner approval.
--
-- Additive indexes that make the retention maintenance sweep
-- (docs/migrations/retention-sweep.proposal.sql) and time-ordered log reads
-- index-backed instead of full-table scans. The sweep's bounded batches select:
--   activity_logs : WHERE timestamp < cutoff ORDER BY timestamp, id
--   audit_logs    : WHERE timestamp < cutoff ORDER BY timestamp, id
--   sos_events    : WHERE user_id IS NULL ... (orphaned emergency rows only)
-- None of these columns are indexed in the base schema, so every sweep call
-- scans the whole telemetry table. These indexes keep the sweep cheap as those
-- tables grow, and also speed any "recent activity" / "recent audit" admin read.
--
-- SAFETY: additive only — no table, column, policy, grant or row is changed.
-- Fully reversible via retention-indexes.rollback.sql.
--
-- LIVE PRODUCTION NOTE: on a populated table, prefer
--   CREATE INDEX CONCURRENTLY ...   (run each statement OUTSIDE a transaction)
-- to avoid holding a write lock while the index builds. The IF NOT EXISTS form
-- below (inside a transaction) is for a maintenance window, a fresh project, and
-- the synthetic rehearsal. Keep this change out of the hot path either way.
begin;

-- Age-out scan for activity_logs: composite (timestamp, id) matches the sweep's
-- ORDER BY timestamp, id and its WHERE timestamp < cutoff range.
create index if not exists activity_logs_timestamp_idx
  on public.activity_logs (timestamp, id);

-- Same for the admin audit trail.
create index if not exists audit_logs_timestamp_idx
  on public.audit_logs (timestamp, id);

-- Orphaned-SOS sweep only touches rows WHERE user_id IS NULL. A PARTIAL index on
-- exactly that subset supports the age-out without competing with the existing
-- owner index (sos_events_owner_idx on user_id) on the hot owner-scoped path,
-- and stays tiny because owner-linked rows are excluded.
create index if not exists sos_events_orphan_created_idx
  on public.sos_events (created_at)
  where user_id is null;

commit;
