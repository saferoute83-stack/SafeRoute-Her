-- Add the columns and private stores used by the web branch.
-- This is a migration for an existing SafeHer Supabase project, without demo data.
BEGIN;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS token_version INTEGER DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.share_sessions (
    token TEXT PRIMARY KEY,
    owner_id TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    drill BOOLEAN NOT NULL DEFAULT FALSE,   -- practice session: tracked, never messages contacts
    data JSONB NOT NULL,                    -- full in-memory session (sans internal fields)
    expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS share_sessions_active_idx ON public.share_sessions (active, expires_at);

ALTER TABLE public.share_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "share_sessions_service_only" ON public.share_sessions;
CREATE POLICY "share_sessions_service_only" ON public.share_sessions FOR ALL USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.user_personalization (
    user_id TEXT PRIMARY KEY,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.user_personalization ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_personalization_service_only" ON public.user_personalization;
CREATE POLICY "user_personalization_service_only" ON public.user_personalization FOR ALL USING (false) WITH CHECK (false);

REVOKE ALL ON public.share_sessions, public.user_personalization FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.share_sessions, public.user_personalization TO service_role;

COMMIT;
