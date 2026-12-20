-- Additive. No existing accounts, historical SOS events or links are removed.
-- Bind future SOS records to an account. Never infer ownership from a display name.
alter table public.sos_events add column if not exists user_id text references public.users(id) on delete cascade;
create index if not exists sos_events_owner_idx on public.sos_events(user_id);
create index if not exists trusted_contacts_owner_idx on public.trusted_contacts(user_id, created_at desc);
create index if not exists share_sessions_owner_idx on public.share_sessions(owner_id);
create unique index if not exists users_google_subject_unique on public.users(google_sub) where google_sub is not null;
create unique index if not exists users_normalized_email_unique on public.users(lower(btrim(email)));

-- One unexpired link per account and purpose. Store only a digest of the secret.
create table if not exists public.account_links (
  user_id text not null references public.users(id) on delete cascade,
  purpose text not null check (purpose in ('verify','reset','email_change')),
  digest text not null unique,
  email text not null,
  version integer not null,
  expires_at timestamptz not null,
  primary key(user_id, purpose)
);
alter table public.account_links enable row level security;
revoke all on public.account_links from public, anon, authenticated;
grant select, insert, update, delete on public.account_links to service_role;

-- Account deletion runs in one transaction, only on an explicit, authenticated
-- delete request. service_role is the sole API role with execute permission.
create or replace function public.safeher_delete_account(owner_key text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.users where id = owner_key for update;
  if not found then return false; end if;
  delete from public.share_sessions where owner_id = owner_key;
  delete from public.user_personalization where user_id = owner_key;
  delete from public.notifications where user_id = owner_key;
  delete from public.trusted_contacts where user_id = owner_key;
  delete from public.profiles where id = owner_key;
  delete from public.users where id = owner_key;
  return found;
end $$;
revoke all on function public.safeher_delete_account(text) from public, anon, authenticated;
grant execute on function public.safeher_delete_account(text) to service_role;

create or replace function public.safeher_protect_share() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.owner_id is distinct from new.owner_id or
    (new.active and (not old.active or old.expires_at <= now())) then
    raise exception 'Tracking session ended or owner changed';
  end if;
  return new;
end $$;
revoke all on function public.safeher_protect_share() from public, anon, authenticated;
create or replace trigger safeher_protect_share before update on public.share_sessions
  for each row execute function public.safeher_protect_share();

create or replace function public.safeher_sync_email() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email, updated_at = now() where id = new.id;
  end if;
  return new;
end $$;
revoke all on function public.safeher_sync_email() from public, anon, authenticated;
create or replace trigger safeher_sync_email after update of email on public.users
  for each row execute function public.safeher_sync_email();

-- Guard against a delayed save recreating private rows after an account is
-- removed. NOT VALID leaves historical rows untouched and checks new writes.
do $$
declare source text;
declare column_name text;
declare constraint_name text;
begin
  foreach source in array array['trusted_contacts','profiles','user_personalization','share_sessions','notifications'] loop
    column_name := case source when 'profiles' then 'id' when 'share_sessions' then 'owner_id' else 'user_id' end;
    constraint_name := source || '_safeher_owner_fk';
    if not exists (select 1 from pg_constraint where conname=constraint_name and conrelid=('public.'||source)::regclass) then
      execute format('alter table public.%I add constraint %I foreign key (%I) references public.users(id) not valid',
        source,constraint_name,column_name);
    end if;
  end loop;
end $$;
