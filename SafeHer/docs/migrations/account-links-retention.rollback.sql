-- Removes only this proposal's objects. Leaves the safeher_retention schema in
-- place (PR #10's share_sessions retention may share it) and changes no data.
begin;
drop function if exists safeher_retention.purge_expired_links();
drop view if exists safeher_retention.expired_account_links;
commit;
