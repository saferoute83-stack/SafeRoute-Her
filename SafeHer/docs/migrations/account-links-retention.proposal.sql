-- Review proposal only. Additive; installs nothing automatic and changes no data
-- on load. Complements (does not touch) PR #10's share_sessions retention: it
-- reuses the private safeher_retention schema but defines distinct objects.
-- The operator owns the schema. Never expose it through the Data API.
begin;
create schema if not exists safeher_retention;
revoke all on schema safeher_retention from public, anon, authenticated, service_role;

-- Expired verify/reset/email_change links linger until the row is overwritten or
-- the account is deleted. Each holds only a sha256 digest (no secret) and is
-- already rejected on use by expiry + token version; volume is tiny (one row per
-- user per purpose). This removes them once expired. expires_at is NOT NULL and
-- is a real timestamptz, so no malformed-value handling is needed.
create or replace view safeher_retention.expired_account_links with (security_invoker = true) as
select user_id, purpose from public.account_links
where expires_at < statement_timestamp();
revoke all on safeher_retention.expired_account_links from public, anon, authenticated, service_role;

-- Invoker-only maintenance, bounded per transaction, safe for overlap.
create or replace function safeher_retention.purge_expired_links()
returns bigint language sql security invoker set search_path = '' as $$
  with batch as materialized (
    select user_id, purpose from public.account_links
    where expires_at < statement_timestamp()
    order by expires_at, user_id, purpose limit 500 for update skip locked
  ), removed as (
    delete from public.account_links a using batch b
    where a.user_id = b.user_id and a.purpose = b.purpose
    returning 1
  )
  select count(*) from removed;
$$;
revoke all on function safeher_retention.purge_expired_links() from public, anon, authenticated, service_role;
commit;
