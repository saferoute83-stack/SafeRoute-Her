-- Rollback for messaging-receipts.sql (Phase 2 additive migration).
-- Removes ONLY what that migration added. Leaves the base messaging tables
-- (message_consent, message_deliveries) and all data intact.

drop table if exists public.message_receipts;          -- drops its indexes + RLS with it
drop index if exists public.message_deliveries_created_idx;
