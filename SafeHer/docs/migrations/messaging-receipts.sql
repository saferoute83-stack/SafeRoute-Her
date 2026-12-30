-- Proposal for an isolated database after messaging.sql. Keep providers off.
-- Store transitions only, without webhook bodies, addresses, links or tokens.
begin;
create unique index if not exists message_deliveries_owner_id_idx
  on public.message_deliveries(id, user_id);

create table if not exists public.message_receipts (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null,
  user_id text not null,
  status text not null check (status in (
    'not_sent','preparing','ready','provider_accepted','delivered','read','failed','delivery_unknown'
  )),
  attempts integer not null check (attempts >= 0),
  cancelled boolean not null,
  received_at timestamptz not null default clock_timestamp(),
  foreign key (delivery_id, user_id) references public.message_deliveries(id, user_id) on delete cascade
);

create index if not exists message_receipts_delivery_idx on public.message_receipts(delivery_id,received_at);
create index if not exists message_receipts_user_idx on public.message_receipts(user_id);
create index if not exists message_receipts_received_idx on public.message_receipts(received_at);
create index if not exists message_deliveries_created_idx on public.message_deliveries(created_at);

alter table public.message_receipts enable row level security;
-- Replace inherited default table grants as well as browser permissions.
revoke all on public.message_receipts from public, anon, authenticated, service_role;
grant select, insert on public.message_receipts to service_role;

-- Record attempts, cancellation and status changes in the transaction that
-- changes the delivery. An unchanged webhook status adds no duplicate row.
create or replace function public.safeher_record_receipt()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if row(new.status,new.attempts,new.cancelled) is not distinct from
       row(old.status,old.attempts,old.cancelled) then return new; end if;
  end if;
  insert into public.message_receipts(delivery_id,user_id,status,attempts,cancelled)
    values (new.id,new.user_id,new.status,new.attempts,new.cancelled);
  return new;
end;
$$;
revoke all on function public.safeher_record_receipt() from public, anon, authenticated;
create or replace trigger safeher_delivery_history
after insert or update of status, attempts, cancelled on public.message_deliveries
for each row execute function public.safeher_record_receipt();
commit;
