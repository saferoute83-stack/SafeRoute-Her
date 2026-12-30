-- Isolated rehearsal only. Keep existing receipt history and its ownership FK.
-- Reapply messaging-receipts.sql to resume recording future transitions.
begin;
drop trigger if exists safeher_delivery_history on public.message_deliveries;
drop function if exists public.safeher_record_receipt();
revoke insert on public.message_receipts from service_role;
commit;
