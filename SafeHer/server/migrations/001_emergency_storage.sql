-- Server-only access. Existing row level security and browser roles stay unchanged.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trusted_contacts TO service_role;
GRANT INSERT ON public.sos_events TO service_role;
