-- Review proposal only. No jobs, activation or data changes on installation.
-- The operator owns the schema. Never expose this schema through the Data API.
begin;
create schema if not exists safeher_retention;
revoke all on schema safeher_retention from public, anon, authenticated, service_role;

-- An inactive link can be removed after a full day since its last update.
-- A row still flagged active must also have expired at least a day ago.
-- Respect later timestamps in the stored session and skip malformed times.
create or replace view safeher_retention.eligible_shares with (security_invoker = true) as
select s.token, s.updated_at
from public.share_sessions s
where s.updated_at < statement_timestamp() - interval '24 hours'
  and (s.active is false or
       (s.active is true and s.expires_at < statement_timestamp() - interval '24 hours'))
  and case
    when s.data->>'endedAt' is null then true
    when s.data->>'endedAt' ~ '^[0-9]{1,16}$' then
      (s.data->>'endedAt')::bigint < extract(epoch from statement_timestamp() - interval '24 hours') * 1000
    else false end
  and case
    when s.active is false or s.data->>'expiresAt' is null then true
    when s.data->>'expiresAt' ~ '^[0-9]{1,16}$' then
      (s.data->>'expiresAt')::bigint < extract(epoch from statement_timestamp() - interval '24 hours') * 1000
    else false end;
revoke all on safeher_retention.eligible_shares from public, anon, authenticated, service_role;

-- Invoker-only maintenance, bounded per transaction and safe for overlap.
-- The row locks keep concurrent edits from being erased by a stale selection.
create or replace function safeher_retention.purge_batch()
returns bigint language sql security invoker set search_path = '' as $$
  with batch as materialized (
    select token from safeher_retention.eligible_shares
    order by updated_at, token limit 250 for update skip locked
  ), removed as (
    delete from public.share_sessions s using batch b where s.token=b.token
    returning 1
  )
  select count(*) from removed;
$$;
revoke all on function safeher_retention.purge_batch() from public, anon, authenticated, service_role;
commit;
