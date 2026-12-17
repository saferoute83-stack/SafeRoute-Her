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

## One-tap SOS: automatic SMS on Android (WhatsApp on web)

The SOS emergency panel's "share live location" action alerts every trusted
contact in one tap. The channel depends on where the app runs:

- **Website / PWA:** opens WhatsApp for each contact with an SOS message and the
  live tracking link. The user presses **Send** (WhatsApp links can never
  auto-send). Each contact is only marked "sent" after the user confirms.
- **Packaged Android app:** sends the SOS text **directly from the user's SIM**
  with no compose screen and no tap, via `cordova-sms-plugin`
  (`client/src/services/nativeSms.ts` probes the runtime globals `window.Capacitor`
  and `window.sms`; the web bundle never imports it, so the website is
  unchanged). If SMS is blocked or fails, it falls back to the WhatsApp flow.

The app still contacts **no one on its own** and is **not** a replacement for
official emergency services — on Android the user triggers SOS, the text then
goes to the contacts they chose.

### Build notes / caveats
- `mobile/package.json` adds `cordova-sms-plugin`; `npm run sync` (and
  `add:android`) run `scripts/patch-android.mjs`, which injects
  `android.permission.SEND_SMS` into the generated `AndroidManifest.xml` (the
  plugin itself only declares the telephony *feature*, not the permission).
- Standard carrier SMS rates apply to the user's own number.
- **Google Play restricts SMS-sending apps** (`SEND_SMS`). This is fine for a
  sideloaded / internally-distributed APK; a Play Store listing would need
  Google's SMS-permission declaration/approval. The web build carries no SMS
  permission and is unaffected.
- Not verifiable in CI/headless: sending a real SMS needs a device with a SIM.
