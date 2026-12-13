# Launch prep — honesty, cleanup, persistence & Render deployment

This round makes SafeHer honest about what it does, removes dead/leftover code,
makes real user data survive restarts, and prepares a one-service Render deploy.
All existing working features were preserved.

## 1. Emergency honesty (safety-critical)
The app previously **claimed** it dispatched alerts to police and contacts. It
never did. Fixed so every emergency path is truthful:

- **`SOSDistressModal.tsx` rewritten.** Removed "Distress Alert Dispatched! Police
  Control Room (112) & your 5 trusted contacts have been sent your live location…
  help is on the way." The modal now keeps the siren/countdown, then opens real
  actions — **Call 112** and **Share live location on WhatsApp** — and states
  plainly: *SafeHer does not automatically contact police or send messages; you
  press Send; SafeHer is not a replacement for official emergency services.*
- **`sos.js`** server response/broadcast no longer says "dispatched to Police and
  Trusted Contacts"; it reflects in-app activation only.
- **`notified_contacts_count` → `trusted_contacts_count`** (event, type, schema):
  it counts contacts you *have*, never implies any were messaged.

## 2. WhatsApp sharing — matches the agreed flow (no paid SMS)
The WhatsApp live-location flow already existed and was preserved; hardened to
your spec:
- Secure, unguessable live-location link; WhatsApp opens with a prepared message;
  **the user presses Send** — nothing is sent automatically.
- Share with **one** contact or **all** selected (sequential queue).
- **Req #5 (honesty):** a contact is shown **"Shared ✓" only after the user
  confirms** they actually sent it ("Did you press Send? → Yes, I sent it").
  Opening WhatsApp is not treated as sent.
- **Req #7 (errors):** contacts without a valid WhatsApp number are skipped with a
  clear message; pop-up/opening failures show a clear error instead of failing
  silently.
- Active sharing shows an **"ON" banner with a Stop button** (already present).

## 3. Cleanup
- **Deleted dead `client/src/services/supabase.ts`** — it was imported nowhere but
  carried a stale hardcoded project ref and publishable key. **No service-role key
  exists anywhere in the frontend.** (Added `client/src/vite-env.d.ts` to keep the
  Vite `import.meta.env` types that file used to provide.)
- **Removed all remaining Community Alerts wording/code:** Profile "Community
  Reports"/"community-verified" copy, the unused `community_notifications` setting
  (types, seed, schema default), and the demo `COMMUNITY` hazard log line. Also
  corrected the About screen's tech credits (OpenStreetMap, not Google Maps) and
  "instant SOS dispatch" wording.

## 4. Deployment hardening
- **`app.set('trust proxy', 1)`** so rate-limiting and client IPs are correct
  behind Render's HTTPS proxy.
- **Rewrote the broken `Dockerfile`** — it copied an old `index.html`/`js`/`css`
  layout that no longer exists and never built the client. It's now a correct
  multi-stage build (build `client/dist`, then run the server serving it).
- **Fixed root `package.json`** scripts (were Windows-only `npm.cmd`, which fail on
  Render/Linux/macOS) and added `build`/`start`.

## 5. Real Supabase persistence + startup hydration
So **user accounts and trusted contacts survive restarts/redeploys**:
- **`persistUserRow()`** writes full user rows **including the bcrypt
  `password_hash`** (previously the hash was stripped, so password login couldn't
  survive). Wired into registration, email-token provisioning, and Google
  provisioning/linking.
- **`hydrateFromSupabase()`** runs once at startup (before accepting traffic) and
  loads users (incl. hashes), trusted contacts, announcements, notifications and
  facilities back into memory. Fully best-effort: any table/error is caught and
  the server still starts on the in-memory seed. Demo accounts always remain
  loginable.
- **Schema:** `users` gains `password_hash`, `auth_provider`, `google_sub`; and is
  **locked to service-role only** (RLS `USING(false)`) so password hashes are
  never readable with the public anon key. (`announcements`/`notifications`/
  `audit_logs` additions from the previous round remain.)

## 6. Docs
- **`DEPLOY.md`** — beginner-friendly Render guide (Supabase + Google OAuth +
  env vars + custom domain + Android + troubleshooting + the safety statement).
- **`server/.env.example`** documents every variable, incl. which are secret.

## Verification
- `node --test` (server): **35/35 pass**.
- `client` production build: **clean**.
- Server boots cleanly; `/api/health` 200; register → login works; **SPA served at
  `/`** with client-route fallback and hashed assets (same relative layout the
  Docker image uses).
- `mobile prepare:www` regenerates `www/` from the fresh build.
- No Supabase credentials here, so **live hydration against a real Supabase could
  not be exercised in this environment** — the code paths are inert without creds
  and verified structurally. Please run `supabase_schema.sql` and set the two env
  vars, then confirm an account created pre-redeploy can still log in.

## Open / unfinished items (honest status)
- **Docker image not built here** (no Docker daemon in this environment). The
  Dockerfile is validated by replicating its steps; please confirm the first
  Render build succeeds.
- **Live Supabase hydration** needs your real project to fully confirm end-to-end
  (see above).
- **No real SMS/push** to contacts — by design (no paid service). Sharing is
  WhatsApp-manual-send only, as agreed.
- **Profiles persistence** is best-effort and not part of startup hydration (the
  `profiles` table shape predates per-user profiles); accounts + contacts are the
  guaranteed-durable data. Can be added if you want profiles to persist too.
- **Open RLS policies** remain on non-sensitive demo tables (facilities, zones,
  logs, etc.). Only `users` is locked down. Tightening the rest is recommended
  before scaling but is not required for launch since the frontend no longer uses
  the anon key.
