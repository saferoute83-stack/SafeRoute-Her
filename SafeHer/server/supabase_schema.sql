-- ==============================================================================
-- SafeHer Route - Complete & Robust Supabase Database Setup
-- ==============================================================================
-- Instructions:
-- 1. Open your Supabase Dashboard and select YOUR project:
--    https://supabase.com/dashboard/project/<your-project-ref>
--    (the project ref is the value you also put in SUPABASE_URL in server/.env)
-- 2. Go to "SQL Editor" on the left menu.
-- 3. Click "New Query", paste this ENTIRE script (Ctrl+A then Ctrl+V), and click "Run".
--
-- The server runs fine with NO Supabase configured (live in-memory store). When
-- SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set, the server mirrors writes
-- (users/roles/status, facilities, announcements, notifications, logs, audit)
-- into these tables as a best-effort durable backing store.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PROFILES TABLE (User Profile & Safety Settings)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL DEFAULT 'Priya',
    phone TEXT DEFAULT '+91 98765 43210',
    avatar_url TEXT DEFAULT 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
    emergency_notes TEXT DEFAULT 'Asthma patient, allergic to penicillin. Emergency contact: Mom (+91 98401 23456)',
    home_address TEXT DEFAULT '42 Rose Garden, Anna Nagar, Chennai',
    work_address TEXT DEFAULT 'Tidel Park, Tharamani, Chennai',
    battery_level INTEGER DEFAULT 72,
    status TEXT DEFAULT 'Safe',
    settings JSONB DEFAULT '{"night_mode": false, "offline_maps": true, "voice_guidance": true, "auto_share_on_sos": true, "vibration_alert": true}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles_open_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_service_only" ON public.profiles;
CREATE POLICY "profiles_service_only" ON public.profiles FOR ALL USING (false) WITH CHECK (false);

INSERT INTO public.profiles (id, full_name, email, phone, avatar_url, emergency_notes, home_address, work_address, battery_level, status)
VALUES (
    'user-priya-01',
    'Priya',
    'priya@email.com',
    '+91 98765 43210',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
    'Asthma patient, allergic to penicillin. Emergency contact: Mom (+91 98401 23456)',
    '42 Rose Garden, Anna Nagar, Chennai',
    'Tidel Park, Tharamani, Chennai',
    72,
    'Safe'
)
ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    emergency_notes = EXCLUDED.emergency_notes;


-- ------------------------------------------------------------------------------
-- 2. NEARBY FACILITIES TABLE (Police, Hospitals, 24/7 Pharmacies, Metro, etc.)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.nearby_facilities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    address TEXT NOT NULL,
    phone TEXT,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    distance_km DOUBLE PRECISION DEFAULT 1.0,
    is_open_24_7 BOOLEAN DEFAULT TRUE,
    rating DOUBLE PRECISION DEFAULT 4.5,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.nearby_facilities ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "facilities_open_policy" ON public.nearby_facilities;
DROP POLICY IF EXISTS "facilities_service_only" ON public.nearby_facilities;
CREATE POLICY "facilities_service_only" ON public.nearby_facilities FOR ALL USING (false) WITH CHECK (false);

INSERT INTO public.nearby_facilities (id, name, category, address, phone, lat, lng, distance_km, is_open_24_7, rating)
VALUES
    ('facility-1', 'Anna Nagar Police Station', 'Police', '6th Avenue, Anna Nagar East, Chennai', '+91 44 2621 3450', 13.0872, 80.2135, 0.4, true, 4.8),
    ('facility-2', 'All Women Police Station (W-26)', 'Police', '2nd Avenue, Near Roundtana, Anna Nagar', '+91 44 2621 0100', 13.0841, 80.2185, 0.8, true, 4.9),
    ('facility-3', 'Apollo Hospital & Emergency Casualty', 'Hospitals', 'Greams Road / Off Poonamallee High Rd', '+91 44 2829 0200', 13.0760, 80.2220, 1.2, true, 4.7),
    ('facility-4', 'MGM Healthcare 24/7 Casualty', 'Hospitals', 'No. 72, Nelson Manickam Road, Aminjikarai', '+91 44 4524 2424', 13.0725, 80.2180, 1.5, true, 4.6),
    ('facility-5', 'Anna Nagar Tower Metro Station', 'Metro', 'Tower Park Junction, 3rd Avenue', '+91 44 2435 3000', 13.0880, 80.2110, 0.5, false, 4.8),
    ('facility-6', 'Anna Nagar East Metro Station', 'Metro', '2nd Avenue, Block C, Anna Nagar East', '+91 44 2435 3001', 13.0845, 80.2240, 0.9, false, 4.7),
    ('facility-7', 'Chennai Central Suburban Railway', 'Railway', 'EVR Periyar Salai, Park Town', '+91 44 2535 7398', 13.0827, 80.2757, 5.4, true, 4.3),
    ('facility-8', 'Apollo 24/7 Pharmacy', 'Pharmacies', 'Shop No 14, 2nd Avenue, Anna Nagar', '+91 44 2620 5511', 13.0848, 80.2140, 0.3, true, 4.9),
    ('facility-9', 'MedPlus 24 Hours Chemist', 'Pharmacies', '4th Avenue, Shanthi Colony, Anna Nagar', '+91 44 2626 7788', 13.0830, 80.2105, 0.6, true, 4.5),
    ('facility-10', 'Dr. Mohan Speciality Clinic', 'Clinics', 'Near Shanthi Colony, Anna Nagar', '+91 44 4396 8888', 13.0820, 80.2120, 0.7, false, 4.6),
    ('facility-11', 'Anna Nagar West Bus Terminus', 'Bus Stops', 'Inner Ring Road, Anna Nagar West', '+91 44 2345 5801', 13.0910, 80.2030, 1.1, true, 4.2),
    ('facility-12', 'Indian Oil 24/7 Petrol Station & QuickMart', 'Petrol Stations', '2nd Avenue, Block F, Anna Nagar', '+91 44 2621 8899', 13.0855, 80.2175, 0.5, true, 4.7),
    ('facility-13', 'Bharat Petroleum 24 Hours Service', 'Petrol Stations', '100 Feet Road, Near Metro Junction', '+91 44 2622 1100', 13.0875, 80.2090, 0.8, true, 4.5),
    ('facility-14', 'Shell Select 24/7 Well-Lit Fuel Station', 'Petrol Stations', 'Poonamallee High Road, Kilpauk', '+91 44 2836 4455', 13.0785, 80.2280, 1.4, true, 4.9)
ON CONFLICT (id) DO NOTHING;


-- ------------------------------------------------------------------------------
-- 4. TRUSTED CONTACTS TABLE (Emergency SOS Circle)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trusted_contacts (
    id TEXT PRIMARY KEY,
    user_id TEXT DEFAULT 'user-priya-01',
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    relationship TEXT NOT NULL DEFAULT 'Family',
    is_active BOOLEAN DEFAULT TRUE,
    avatar TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.trusted_contacts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "contacts_open_policy" ON public.trusted_contacts;
DROP POLICY IF EXISTS "contacts_service_only" ON public.trusted_contacts;
CREATE POLICY "contacts_service_only" ON public.trusted_contacts FOR ALL USING (false) WITH CHECK (false);

INSERT INTO public.trusted_contacts (id, user_id, name, phone, relationship, is_active, avatar)
VALUES
    ('contact-1', 'user-priya-01', 'Mom (Radha)', '+91 98401 23456', 'Mother', true, 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80'),
    ('contact-2', 'user-priya-01', 'Ananya (Sister)', '+91 98402 34567', 'Sister', true, 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80'),
    ('contact-3', 'user-priya-01', 'Dad (Karthik)', '+91 98403 45678', 'Father', true, 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80'),
    ('contact-4', 'user-priya-01', 'Sarah (Roommate)', '+91 98404 56789', 'Friend', true, 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80'),
    ('contact-5', 'user-priya-01', 'Neha (Office Colleague)', '+91 98405 67890', 'Colleague', false, 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=150&q=80')
ON CONFLICT (id) DO NOTHING;


-- ------------------------------------------------------------------------------
-- 5. LIVE SESSIONS TABLE (Real-Time GPS Tracking & Share Link)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_sessions (
    id TEXT PRIMARY KEY,
    user_name TEXT NOT NULL DEFAULT 'Priya',
    avatar_url TEXT DEFAULT 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
    current_lat DOUBLE PRECISION NOT NULL,
    current_lng DOUBLE PRECISION NOT NULL,
    destination_name TEXT DEFAULT 'Central Street, Anna Nagar',
    destination_lat DOUBLE PRECISION DEFAULT 13.0850,
    destination_lng DOUBLE PRECISION DEFAULT 80.2150,
    current_address TEXT DEFAULT 'Near Central Street, Anna Nagar, Chennai',
    battery_percent INTEGER DEFAULT 72,
    is_active BOOLEAN DEFAULT TRUE,
    expires_in_hours INTEGER DEFAULT 2,
    sharing_duration TEXT DEFAULT 'Active now',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.live_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sessions_open_policy" ON public.live_sessions;
DROP POLICY IF EXISTS "sessions_service_only" ON public.live_sessions;
CREATE POLICY "sessions_service_only" ON public.live_sessions FOR ALL USING (false) WITH CHECK (false);

INSERT INTO public.live_sessions (id, user_name, current_lat, current_lng, destination_name, destination_lat, destination_lng, current_address, battery_percent, is_active, expires_in_hours, sharing_duration)
VALUES (
    '7f3a9d24',
    'Priya',
    13.0820,
    80.2100,
    'Central Street, Anna Nagar',
    13.0850,
    80.2150,
    'Near Central Street, Anna Nagar, Chennai',
    72,
    true,
    2,
    'Active now'
)
ON CONFLICT (id) DO NOTHING;


-- ------------------------------------------------------------------------------
-- 6. SOS EVENTS TABLE (Emergency Signals & Dispatch Status)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sos_events (
    id TEXT PRIMARY KEY,
    user_name TEXT NOT NULL DEFAULT 'Priya',
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    location_name TEXT NOT NULL DEFAULT 'Current Location',
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    trusted_contacts_count INTEGER DEFAULT 0,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.sos_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sos_open_policy" ON public.sos_events;
DROP POLICY IF EXISTS "sos_service_only" ON public.sos_events;
CREATE POLICY "sos_service_only" ON public.sos_events FOR ALL USING (false) WITH CHECK (false);


-- ------------------------------------------------------------------------------
-- 7. SUPPORT ZONES TABLE (Emergency Safe Corridors & Safe Havens)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_zones (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    safety_score INTEGER DEFAULT 95,
    cctv_coverage TEXT DEFAULT '95%',
    lighting_rating TEXT DEFAULT 'Optimal High-Lumen LED',
    police_patrol_freq TEXT DEFAULT 'Every 10 mins',
    polygon JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.support_zones ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zones_open_policy" ON public.support_zones;
DROP POLICY IF EXISTS "zones_service_only" ON public.support_zones;
CREATE POLICY "zones_service_only" ON public.support_zones FOR ALL USING (false) WITH CHECK (false);

INSERT INTO public.support_zones (id, name, description, safety_score, cctv_coverage, lighting_rating, police_patrol_freq, polygon)
VALUES
    ('zone-1', 'Anna Nagar Women Safe Corridor', 'Continuous street illumination (95%), 24/7 CCTV surveillance, active police PCR vans every 10 mins', 96, '94%', 'Optimal High-Lumen LED', 'Every 8-10 mins', '[[13.0810, 80.2080], [13.0900, 80.2090], [13.0910, 80.2230], [13.0830, 80.2250]]'::jsonb),
    ('zone-2', 'Central Transit Safe Haven Zone', 'High footfall public transit hub with constant railway protection force & CCTV monitoring', 91, '98%', 'Good (88%)', 'Stationary Booths + 24/7 Staff', '[[13.0800, 80.2700], [13.0860, 80.2700], [13.0860, 80.2800], [13.0800, 80.2800]]'::jsonb)
ON CONFLICT (id) DO NOTHING;


-- ------------------------------------------------------------------------------
-- 8. SYSTEM USERS TABLE (User Management & Roles)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    -- Optional registration details. Both nullable: a user may skip them, and
    -- Google sign-ins never supply them.
    date_of_birth DATE,
    gender TEXT,
    role TEXT DEFAULT 'user',
    status TEXT DEFAULT 'Active',
    -- bcrypt hash of the password (never the plaintext). Nullable: Google-only
    -- accounts have no local password. The server reads/writes this with the
    -- SERVICE-ROLE key, which bypasses RLS; see the restrictive policy below.
    password_hash TEXT,
    auth_provider TEXT DEFAULT 'password',
    google_sub TEXT,
    -- Bumped to invalidate every previously-issued JWT for this user (password
    -- change/reset, suspension, "sign out everywhere"). The signed token carries
    -- its version; the middleware rejects a token whose version is stale.
    token_version INTEGER DEFAULT 0,
    -- Whether the email address has been verified (Phase 4.2).
    email_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_active TIMESTAMPTZ DEFAULT NOW()
);
-- Bring an older users table up to date.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS auth_provider TEXT DEFAULT 'password';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS google_sub TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS token_version INTEGER DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;

-- SECURITY: the users table holds password hashes, so it must NOT be readable
-- with the public (anon) key. The server uses the service-role key, which
-- bypasses RLS entirely, so a policy that denies RLS-constrained access blocks
-- the anon key while leaving the server fully functional. Never expose the
-- service-role key in frontend code.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users_open_policy" ON public.users;
DROP POLICY IF EXISTS "users_service_only" ON public.users;
CREATE POLICY "users_service_only" ON public.users FOR ALL USING (false) WITH CHECK (false);

-- Bypassing RLS still requires table privileges on newer Supabase projects.
GRANT SELECT, INSERT, UPDATE ON TABLE public.users, public.profiles TO service_role;
-- Server-only access. Existing row level security and browser roles stay unchanged.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trusted_contacts TO service_role;
GRANT INSERT ON public.sos_events TO service_role;


-- Role model: 'user' < 'admin' < 'super_admin'. super_admin is seed-only and is
-- never grantable through the API. These seeds mirror server/src/mockData.js.
INSERT INTO public.users (id, full_name, email, phone, role, status)
VALUES
    ('user-priya-01', 'Priya', 'priya@email.com', '+91 98765 43210', 'user', 'Active'),
    ('user-admin-01', 'Ananya (Super Admin)', 'admin@safeher.org', '+91 98402 34567', 'super_admin', 'Active'),
    ('user-admin-02', 'Divya (Admin)', 'manager@safeher.org', '+91 98402 11223', 'admin', 'Active'),
    ('user-meera-02', 'Meera Sundaram', 'meera.s@example.com', '+91 98411 99221', 'user', 'Active'),
    ('user-kavitha-03', 'Kavitha Ramasamy', 'kavitha.r@example.com', '+91 98400 11445', 'user', 'Active')
ON CONFLICT (id) DO NOTHING;


-- ------------------------------------------------------------------------------
-- 9. ACTIVITY & ERROR LOGS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
    id TEXT PRIMARY KEY,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    level TEXT DEFAULT 'INFO',
    category TEXT DEFAULT 'SYSTEM',
    message TEXT NOT NULL
);

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "logs_open_policy" ON public.activity_logs;
DROP POLICY IF EXISTS "logs_service_only" ON public.activity_logs;
CREATE POLICY "logs_service_only" ON public.activity_logs FOR ALL USING (false) WITH CHECK (false);


-- ------------------------------------------------------------------------------
-- 10. ADMIN AUDIT TRAIL TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id TEXT PRIMARY KEY,
    admin_id TEXT,              -- real actor id (null for legacy/system entries)
    admin_name TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT,                -- nullable: some actions have no single target
    details TEXT,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);
-- Bring an older audit_logs table up to date (added columns / relaxed NOT NULL).
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS admin_id TEXT;
ALTER TABLE public.audit_logs ALTER COLUMN target DROP NOT NULL;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "audit_open_policy" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_service_only" ON public.audit_logs;
CREATE POLICY "audit_service_only" ON public.audit_logs FOR ALL USING (false) WITH CHECK (false);


-- ------------------------------------------------------------------------------
-- 11. ANNOUNCEMENTS TABLE (Admin broadcasts)
-- ------------------------------------------------------------------------------
-- An announcement is created as a DRAFT and notifies nobody. PUBLISHING it is
-- the only action that fans out notifications (see table 12). Severity is one
-- of 'info' | 'warning' | 'critical'.
CREATE TABLE IF NOT EXISTS public.announcements (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info',
    status TEXT NOT NULL DEFAULT 'draft',   -- 'draft' | 'published'
    created_by_id TEXT,
    created_by_name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    published_at TIMESTAMPTZ
);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "announcements_open_policy" ON public.announcements;
DROP POLICY IF EXISTS "announcements_service_only" ON public.announcements;
CREATE POLICY "announcements_service_only" ON public.announcements FOR ALL USING (false) WITH CHECK (false);


-- ------------------------------------------------------------------------------
-- 12. NOTIFICATIONS TABLE (Per-user, generated by PUBLISHED announcements only)
-- ------------------------------------------------------------------------------
-- Routine admin actions never create notifications; only publishing an
-- announcement fans one row out per user.
CREATE TABLE IF NOT EXISTS public.notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    announcement_id TEXT,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info',
    read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON public.notifications (user_id);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notifications_open_policy" ON public.notifications;
DROP POLICY IF EXISTS "notifications_service_only" ON public.notifications;
CREATE POLICY "notifications_service_only" ON public.notifications FOR ALL USING (false) WITH CHECK (false);



-- ------------------------------------------------------------------------------
-- 13. LIVE-SHARE SESSIONS (SOS → Trusted Contacts tracking links)
-- ------------------------------------------------------------------------------
-- Persists active tracking sessions so a tracking link survives a server
-- restart (Phase 3.1). The session blob is stored as JSONB (latest fix + a
-- capped history); `active`/`expires_at` are promoted to columns so startup
-- hydration can cheaply load only live, unexpired sessions. The data belongs to
-- the owner who created it; RLS denies every client and only the backend's
-- service-role key (which bypasses RLS) reads/writes it. Ended/old rows are
-- purged by the app after SHARE_PURGE_HOURS.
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


-- ------------------------------------------------------------------------------
-- 13b. USER PERSONALIZATION (Phase 5: saved routes & personalization)
-- ------------------------------------------------------------------------------
-- One row per user holding ALL of their personalization in a single JSONB
-- document: saved routes, favourite places, recent searches, home/work
-- addresses, journey history, and notification / emergency-contact / privacy
-- preferences. A single document keeps the migration minimal and matches the
-- share_sessions JSONB approach; the app caps list sizes so the row stays small.
-- RLS denies every client; only the backend's service-role key reads/writes it,
-- and every app query is scoped to the owning user_id so no user can ever reach
-- another user's data.
CREATE TABLE IF NOT EXISTS public.user_personalization (
    user_id TEXT PRIMARY KEY,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.user_personalization ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_personalization_service_only" ON public.user_personalization;
CREATE POLICY "user_personalization_service_only" ON public.user_personalization FOR ALL USING (false) WITH CHECK (false);


-- ------------------------------------------------------------------------------
-- 14. SERVICE-ROLE GRANTS
-- ------------------------------------------------------------------------------
-- RLS above denies every role by policy. The backend connects with the
-- service_role key, which BYPASSES RLS, but it still needs table-level GRANTs
-- to read and write. Supabase normally grants these automatically; we restate
-- them explicitly so a fresh setup (or a project where the defaults were
-- revoked) always lets the server read/write, hydrate and mirror, while anon
-- and authenticated remain blocked by the policies above.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
