# Checkpoint 5 — Android wrapper refresh & Supabase persistence

This checkpoint makes the single React codebase ship cleanly to the packaged
Android app, and gives the new admin data (users/roles, announcements,
notifications, logs) an optional durable Supabase backing store. Nothing here
changes app behaviour when Supabase is not configured.

## One codebase → web + Android

The React build in `client/dist` is the single canonical UI. The website serves
it at `/` (SPA fallback); Capacitor bundles the very same build into Android via
`mobile/scripts/prepare-www.mjs` (`npm run prepare:www`). `mobile/www/` and
`mobile/android/` stay git-ignored and are regenerated from the build.

### Build-time backend URL for the packaged app
A packaged app runs from a `file://` / `capacitor://` origin, so it **cannot**
use the website's relative `/api` or same-origin sockets. The client now reads
two **build-time** Vite vars (both default to same-origin, so the web build is
unchanged):

- `VITE_API_BASE` — e.g. `https://your-backend.example.com/api`
  (`client/src/services/api.ts`; trailing slashes trimmed).
- `VITE_SOCKET_URL` — e.g. `https://your-backend.example.com`
  (`client/src/services/socket.ts`).

Build the Android bundle against a deployed backend like so, then sync:

```bash
VITE_API_BASE=https://your-backend.example.com/api \
VITE_SOCKET_URL=https://your-backend.example.com \
  npm --prefix client run build
npm --prefix mobile run prepare:www   # then add:android / sync / open in Android Studio
```

These vars are **not secret** (they ship in the bundle) — never put secrets in
`VITE_*`. The web build needs neither var.

## Optional Supabase persistence (best-effort mirror)

When `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set in `server/.env`, the
server now mirrors writes for the new admin data into Supabase, in addition to
the live in-memory store. When they are unset, the server runs entirely on the
in-memory store exactly as before.

- **The in-memory store is always the source of truth for a running process.**
  Every mirror call is wrapped in `if (supabase) { try … catch }` and only logs
  a warning on failure — a Supabase outage or schema mismatch never breaks the
  request or changes the in-memory result.
- Writes mirrored this checkpoint: `updateUserStatus`, `deleteUser`,
  `updateUserRole`, `createAnnouncement`, `updateAnnouncement`,
  `deleteAnnouncement`, `publishAnnouncement` (announcement row **and** the
  per-user notification fan-out), `markNotificationRead`,
  `markAllNotificationsRead`, `addActivityLog`, `addAuditLog`. (Profiles,
  contacts, facilities, live sessions and SOS events were already mirrored.)
- Camel-case in-memory objects with epoch-millis timestamps are mapped to
  snake-case rows with ISO timestamps by `serializeAnnouncement` /
  `serializeNotification` before writing.

### Schema
Run `server/supabase_schema.sql` once in your project's SQL Editor. This
checkpoint adds/updates:

- **`announcements`** table (`status` `draft`|`published`, `severity`,
  `created_by_id`/`created_by_name`, `published_at`).
- **`notifications`** table (per user, `read` flag, indexed on `user_id`) — rows
  are created **only** by publishing an announcement.
- **`audit_logs`**: added `admin_id` (real actor id) and made `target`
  **nullable** (some actions have no single target). `ALTER … IF NOT EXISTS` /
  `DROP NOT NULL` statements bring an older table up to date in place.
- **`users`** seed now matches `server/src/mockData.js`: `admin@safeher.org`
  is `super_admin`, `manager@safeher.org` (`user-admin-02`) is `admin`.
- The instruction header no longer hard-codes a specific project ref.

The service-role key is secret — keep it only in `server/.env` (git-ignored),
never in client code, `VITE_*` vars, or git.

## Security / spec notes
- Role rules are unchanged and still backend-enforced: new accounts are always
  `user`; `super_admin` is seed-only and never API-assignable; publishing is the
  only action that notifies users.
- No fake data introduced. No secrets committed. `.gitignore` already covers
  `.env*`, `mobile/www/`, `mobile/android/`.

## Verification
- `node --test` (server): **35/35 pass**.
- `npm --prefix client run build`: clean production build.
- `npm --prefix mobile run prepare:www`: copies the fresh build into
  `mobile/www/` (verified `index.html` + hashed assets present).
- Supabase path exercised with no credentials (mirror calls are inert) — in-
  memory behaviour and all tests unaffected.
