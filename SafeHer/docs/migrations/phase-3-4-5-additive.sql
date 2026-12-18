-- SafeHer Route — additive migration for Phases 3, 4 and 5
-- =============================================================================
-- SAFE / ADDITIVE / IDEMPOTENT. This script only CREATEs new objects and ADDs
-- new nullable columns with defaults — it drops no table, column or data, so it
-- preserves every existing record and can be re-run without harm.
--
-- Run it once against the live Supabase project (SQL editor or psql) BEFORE (or
-- together with) deploying the new backend. Until it runs, the app still works
-- entirely in memory; after it runs, these three features gain durable storage
-- and survive restarts/deploys.
--
-- Row-Level Security is ENABLED on every new table with a service-role-only
-- policy (USING(false) WITH CHECK(false)); the backend reaches them with the
-- SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS. No anon/authenticated access.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- Phase 4 — users: session-invalidation counter + email-verified flag
-- ----------------------------------------------------------------------------
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS token_version INTEGER DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;

-- ----------------------------------------------------------------------------
-- Phase 3 — live-location share sessions (persist tracking across restarts)
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- Phase 5 — per-user personalization (one JSONB document per user)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_personalization (
    user_id TEXT PRIMARY KEY,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.user_personalization ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_personalization_service_only" ON public.user_personalization;
CREATE POLICY "user_personalization_service_only" ON public.user_personalization FOR ALL USING (false) WITH CHECK (false);

-- ----------------------------------------------------------------------------
-- Service-role grants (restated; Supabase usually grants these already)
-- ----------------------------------------------------------------------------
GRANT ALL ON public.share_sessions, public.user_personalization TO service_role;

-- Verify afterwards (optional):
--   SELECT table_name FROM information_schema.tables
--   WHERE table_schema='public'
--     AND table_name IN ('share_sessions','user_personalization');
--   SELECT column_name FROM information_schema.columns
--   WHERE table_schema='public' AND table_name='users'
--     AND column_name IN ('token_version','email_verified');
