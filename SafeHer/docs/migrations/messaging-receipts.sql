-- SafeHer Route — messaging provider-receipt audit log (ADDITIVE, Phase 2).
--
-- Builds on docs/migrations/messaging.sql. Apply AFTER it, in an isolated /
-- staging database FIRST. Idempotent (IF NOT EXISTS). Automatic messaging stays
-- DISABLED; this only adds an append-only audit trail so that provider receipts
-- and retry history survive and can be reconstructed once the feature is on.
--
-- Why: public.message_deliveries keeps only the CURRENT status of a message.
-- This table keeps the FULL history of provider receipts (accepted → delivered
-- → read, or failed) and retry attempts — for auditing, debugging and honest
-- status reconstruction after a restart. It never stores a link, phone number
-- or message body.

create table if not exists public.message_receipts (
  id                  uuid primary key default gen_random_uuid(),
  delivery_id         uuid not null references public.message_deliveries(id) on delete cascade,
  user_id             text not null references public.users(id) on delete cascade,
  provider_message_id text,
  status              text not null,     -- canonical status (messaging/status.js)
  raw_status          text,              -- the provider's own string (e.g. WhatsApp "sent")
  detail              text,              -- optional short error code/detail — NO PII, NO links
  received_at         timestamptz not null default now()
);

-- Reads are "all receipts for a delivery, in order" and "all receipts for an
-- owner"; the received_at indexes also support age-based retention purges.
create index if not exists message_receipts_delivery_idx  on public.message_receipts (delivery_id, received_at);
create index if not exists message_receipts_user_idx      on public.message_receipts (user_id);
create index if not exists message_receipts_received_idx  on public.message_receipts (received_at);
create index if not exists message_deliveries_created_idx on public.message_deliveries (created_at);

-- Same posture as the base messaging tables: no browser identity may touch
-- these; only trusted server code (service_role). Append-only — grant insert +
-- select, but NOT update or delete, so a receipt can never be rewritten.
alter table public.message_receipts enable row level security;
revoke all on public.message_receipts from public, anon, authenticated;
grant select, insert on public.message_receipts to service_role;

-- ---------------------------------------------------------------------------
-- Data retention (OPTIONAL — do not enable without owner approval).
-- Emergency receipts are operational data, not something to keep forever. If
-- pg_cron is available you can purge old rows; run manually otherwise. Tune the
-- interval to your policy. This is commented out on purpose.
--
-- delete from public.message_receipts  where received_at < now() - interval '180 days';
-- delete from public.message_deliveries where created_at  < now() - interval '180 days' and status in ('delivered','read','failed','not_sent');
-- ---------------------------------------------------------------------------
