-- SafeHer Route — messaging persistence (Task 4).
-- Owner-scoped, cross-user-isolated records for automatic WhatsApp messaging.
-- Apply in an isolated/staging database first. Idempotent (IF NOT EXISTS).
--
-- Automatic messaging stays DISABLED until approved; these tables only back the
-- secure implementation so that consent, delivery records, de-duplication and
-- statuses survive restarts once the feature is enabled.

-- Bind contact IDs to their actual owner. A user FK and a contact FK in
-- isolation would also permit another account's contact.
create unique index if not exists trusted_contacts_id_owner_idx
  on public.trusted_contacts (id, user_id);

-- Recipient-confirmed consent: a contact is messageable only after the recipient
-- confirms via a one-time token. Owner-scoped; one row per (owner, contact).
create table if not exists public.message_consent (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null references public.users(id) on delete cascade,
  contact_id    text not null,
  foreign key (contact_id,user_id) references public.trusted_contacts(id,user_id) on delete cascade,
  status        text not null default 'pending'       -- pending | granted | revoked
                 check (status in ('pending','granted','revoked')),
  contact_digest text,
  expires_at    timestamptz,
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
  user_id             text not null references public.users(id) on delete cascade,
  contact_id          text not null,
  foreign key (contact_id,user_id) references public.trusted_contacts(id,user_id) on delete cascade,
  session_id          text not null,
  kind                text not null default 'emergency'      -- emergency | arrival
                       check (kind in ('emergency','arrival')),
  idempotency_key     text not null,
  provider_message_id text,
  status              text not null default 'preparing'
    check (status in ('not_sent','preparing','ready','provider_accepted','delivered','read','failed','delivery_unknown')),
  attempts            int  not null default 0 check (attempts>=0),
  last_error          text,
  cancelled           boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (idempotency_key)                                   -- cross-restart de-dup
);

create index if not exists message_deliveries_user_session_idx
  on public.message_deliveries (user_id, session_id);
create unique index if not exists message_deliveries_provider_idx
  on public.message_deliveries (provider_message_id);
create index if not exists message_consent_user_idx
  on public.message_consent (user_id);

create unique index if not exists message_consent_token_idx
  on public.message_consent (token_hash) where token_hash is not null;

-- The application uses private Express sessions, not Supabase browser identities.
-- Only trusted server code may record consent and provider receipts.
alter table public.message_consent enable row level security;
alter table public.message_deliveries enable row level security;
revoke all on public.message_consent, public.message_deliveries from public, anon, authenticated, service_role;
grant select, insert, update on public.message_consent, public.message_deliveries to service_role;
