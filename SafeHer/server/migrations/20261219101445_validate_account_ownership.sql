-- Only the trusted server needs link storage. Explicitly deny browser roles.
create policy account_links_no_browser_access on public.account_links
  as restrictive for all to anon, authenticated using (false) with check (false);
alter table public.trusted_contacts validate constraint trusted_contacts_safeher_owner_fk;
alter table public.profiles validate constraint profiles_safeher_owner_fk;
alter table public.notifications validate constraint notifications_safeher_owner_fk;
alter table public.share_sessions validate constraint share_sessions_safeher_owner_fk;
alter table public.user_personalization validate constraint user_personalization_safeher_owner_fk;
