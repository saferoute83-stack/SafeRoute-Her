-- SafeHer Route — messaging persistence (Task 4).
-- Owner-scoped, cross-user-isolated records for automatic WhatsApp messaging.
-- Apply in an isolated/staging database first. Idempotent (IF NOT EXISTS).
--
-- Automatic messaging stays DISABLED until approved; these tables only back the
-- secure implementation so that consent, delivery records, de-duplication and
-- statuses survive restarts once the feature is enabled.

-- Recipient-confirmed consent: a contact is messageable only after the recipient
-- confirms via a one-time token. Owner-scoped; one row per (owner, contact).
create table if not exists public.message_consent (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  contact_id    text not null,
  status        text not null default 'pending'       -- pending | granted | revoked
                 check (status in ('pending','granted','revoked')),
  token_hash    text,                                 -- sha256 of the confirm token (never the token)
  confirmed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, contact_id)
);

-- Per-message delivery records. idempotency_key prevents duplicate emergency
-- messages across restarts; provider_message_id links provider webhooks back to
-- the owning record. Statuses are the canonical set from messaging/status.js.
create table if not exists public.message_deliveries (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  contact_id          text not null,
  session_id          text not null,
  kind                text not null default 'emergency'      -- emergency | arrival
                       check (kind in ('emergency','arrival')),
  idempotency_key     text not null,
  provider_message_id text,
  status              text not null default 'preparing',
  attempts            int  not null default 0,
  last_error          text,
  cancelled           boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (idempotency_key)                                   -- cross-restart de-dup
);

create index if not exists message_deliveries_user_session_idx
  on public.message_deliveries (user_id, session_id);
create index if not exists message_deliveries_provider_idx
  on public.message_deliveries (provider_message_id);
create index if not exists message_consent_user_idx
  on public.message_consent (user_id);

-- Row Level Security: a user sees only their own rows; the service role
-- (server) bypasses RLS for webhook-driven updates.
alter table public.message_consent   enable row level security;
alter table public.message_deliveries enable row level security;

drop policy if exists message_consent_owner on public.message_consent;
create policy message_consent_owner on public.message_consent
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists message_deliveries_owner on public.message_deliveries;
create policy message_deliveries_owner on public.message_deliveries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
