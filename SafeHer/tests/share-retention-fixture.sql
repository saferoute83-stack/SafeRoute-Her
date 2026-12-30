-- Synthetic rows only. The private recovery rehearsal loads this transaction.
begin;
do $$
declare
  actor text;
  n bigint;
begin
  foreach actor in array array['anon','authenticated','service_role'] loop
    if has_schema_privilege(actor,'safeher_retention','USAGE')
       or has_table_privilege(actor,'safeher_retention.eligible_shares','SELECT')
       or has_function_privilege(actor,'safeher_retention.purge_batch()','EXECUTE')
      then raise exception 'Unexpected access to retention maintenance'; end if;
  end loop;
  insert into public.share_sessions(token, active, updated_at, expires_at, data)
  values
    ('ended',false,now()-interval '2 days',now()+interval '1 hour','{}'),
    ('missed-expiry',true,now()-interval '3 days',now()-interval '2 days','{}'),
    ('in-use',true,now()-interval '3 days',now()+interval '1 hour','{}'),
    ('recent-end',false,now(),now()-interval '2 days','{}'),
    ('recent-expiry',true,now()-interval '2 days',now()-interval '2 hours','{}'),
    ('no-expiry',true,now()-interval '2 days',null,'{}'),
    ('unknown-update',false,null,now()-interval '2 days','{}'),
    ('recent-json-end',false,now()-interval '2 days',now()-interval '2 days',
      jsonb_build_object('endedAt',floor(extract(epoch from now())*1000)::bigint)),
    ('conflicting-expiry',true,now()-interval '2 days',now()-interval '2 days',
      jsonb_build_object('expiresAt',floor(extract(epoch from now())*1000)::bigint)),
    ('bad-time',false,now()-interval '2 days',now()-interval '2 days','{"endedAt":"malformed"}');
  if (select count(*) from safeher_retention.eligible_shares)<>2 then
    raise exception 'Unexpected preview'; end if;
  select safeher_retention.purge_batch() into n;
  if n<>2 or exists(select from public.share_sessions where token in ('ended','missed-expiry'))
     or not exists(select from public.share_sessions where token='in-use' and active)
     then raise exception 'Eligibility or deletion error'; end if;
  if safeher_retention.purge_batch()<>0 then raise exception 'Repeated deletion'; end if;
  insert into public.share_sessions(token,active,updated_at,data)
    select 'old-'||i,false,now()-interval '2 days','{}' from generate_series(1,251) i;
  if safeher_retention.purge_batch()<>250 then raise exception 'Unbounded batch'; end if;
  if safeher_retention.purge_batch()<>1 then raise exception 'Missing remainder'; end if;
end $$;
rollback;
