# SafeHer Route — SOS & Live Location Sharing

Complete implementation of SOS, trusted contacts, individual + all-contacts
WhatsApp sharing, secure live tracking with a standalone recipient page, and
Emergency Support (police + hospitals). Backend, frontend, security and tests
are all included.

---

## 1. Files created

| File | Purpose |
|------|---------|
| `server/src/routes/share.js` | Location-sharing API: create session, public token read, owner-only location update, owner-only stop. |
| `server/public/tracker.html` | Standalone live-tracker page served at `/t/:token` (NOT the dashboard). Auto-updating map (Leaflet/OSM, or Google Maps when a key is set), "Open in Google Maps" button, "sharing ended" state. |
| `client/src/components/EditContactModal.tsx` | Edit an existing trusted contact. |
| `server/test/sharing.test.js` | Unit tests (run with `node --test`): contacts max-5/add/edit/delete/isolation, sessions create/update/arrival/stop/expiry/ownership/24h purge. |
| `server/scripts/sharing.e2e.mjs` | HTTP end-to-end test of the share API (needs a running server). |
| `tests/sos-sharing-ui.cjs` | Playwright browser test of the full SOS → share → tracker → stop flow. |
| `DELIVERABLES-SOS.md` | This document. |

## 2. Existing files modified

| File | Change |
|------|--------|
| `server/src/supabase.js` | `MAX_TRUSTED_CONTACTS=5`; `addContact` enforces the limit; new `updateContact`; new `shareSessions` store + methods (`createShareSession`, `getShareSession`, `updateShareLocation`, `stopShareSession`, `getPublicShareView`, `purgeOldShareSessions`) with unguessable tokens, ownership checks, arrival detection, expiry and 24h purge. |
| `server/src/routes/contacts.js` | Phone/name validation, max-5 → HTTP 409, new `PUT /:id` edit. |
| `server/src/socket.js` | `join_track` / `leave_track` rooms for recipient live push. |
| `server/src/index.js` | Mount `/api/share`; `GET /api/maps-config`; serve `/t/:token`; CSP allows OSM tiles; hourly 24h purge job; CORS default now includes the Vite dev origin (`:5173`). |
| `client/src/services/api.ts` | **All authenticated calls now send `Authorization: Bearer <token>`** (previously missing → every protected call failed). New `updateContact`, `startShare`, `updateShareLocation`, `stopShare`. |
| `client/src/screens/SOSCenter.tsx` | Rebuilt as the two-box SOS screen (Trusted Contacts + Emergency Support) with full sharing logic. |
| `client/src/App.tsx` | Pass `facilities`, `userPosition`, `currentAddress`, `destination`, `showToast` to `SOSCenter`. |
| `client/src/screens/LiveNavigation.tsx` | Removed the "Share Live Link" button (privacy: sharing lives only in SOS). |
| `client/vite.config.ts` | Proxy `/t` to the backend for dev. |
| `mobile/scripts/prepare-www.mjs` | Capacitor now bundles the React build (`client/dist`) so Android and web share one codebase; falls back to the legacy static UI if `dist` is absent. |

## 3. Database changes

The app runs on an **in-memory reactive store** by default, and uses **Supabase**
automatically when `SUPABASE_URL` + a key are set (`server/src/supabase.js`).
No destructive migration is required. The logical model:

- **`trusted_contacts`** — already used; per-user (`user_id`), max 5 enforced in code.
  Columns used: `id, user_id, name, phone, relationship, is_active, created_at, updated_at`.
- **Location-sharing sessions** — kept in memory (`shareSessions`), keyed by an
  unguessable 48-char token: `{ token, ownerId, ownerName, destination, current,
  history[], active, arrived, stoppedReason, createdAt, updatedAt, expiresAt, endedAt }`.
  Ended/expired sessions and their history are deleted after 24h.

If you want sessions to survive a server restart, create a Supabase table
(service-role only; never expose the service key to the browser):

```sql
create table if not exists public.share_sessions (
  token text primary key,
  owner_id text not null,
  owner_name text,
  destination jsonb,
  current jsonb,
  active boolean default true,
  arrived boolean default false,
  stopped_reason text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  expires_at timestamptz,
  ended_at timestamptz
);
-- Row Level Security: only the owner can write; reads go through the server by token.
alter table public.share_sessions enable row level security;
```
(Location history can live in a child table `share_locations(token, lat, lng, at)`
with a 24h cleanup job.) The current build does not require this table.

## 4. Environment variables

Put these in `server/.env` (never commit real secrets):

| Variable | Required | Purpose |
|----------|----------|---------|
| `JWT_SECRET` | Production | Signs auth tokens. A random per-boot secret is used if unset (dev only). |
| `PORT` | No | Backend port (default 5000). |
| `CORS_ORIGINS` | Production | Comma-separated allowed origins, e.g. `https://app.example.com`. Dev defaults include `:5000` and `:5173`. |
| `GOOGLE_MAPS_BROWSER_KEY` | Optional | Browser-restricted Maps JS key. If set, the tracker page uses Google Maps; otherwise it uses OpenStreetMap (no key needed). Safe to expose (it is a restricted browser key). |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Optional | Enable Supabase persistence. **Server-only — never send to the browser.** |
| `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional | Email token delivery (unrelated to SOS). |

> Server-only keys (`SUPABASE_SERVICE_ROLE_KEY`, SMTP) must stay on the server.
> Only `GOOGLE_MAPS_BROWSER_KEY` is sent to the client, via `/api/maps-config`.

## 5. Google Maps API setup (step by step)

The app works **without** a key (tracker uses OpenStreetMap). To use Google Maps:

1. Go to <https://console.cloud.google.com/> → create/select a project.
2. **APIs & Services → Library** → enable **Maps JavaScript API** (and **Places API**
   only if you later move facility search to Google; the app currently uses its own data).
3. **APIs & Services → Credentials → Create credentials → API key**.
4. Click the key → **Application restrictions → Websites** and add your domains
   (e.g. `https://app.example.com/*`, and for local dev `http://localhost:5000/*`).
5. **API restrictions →** restrict to *Maps JavaScript API*.
6. Put it in `server/.env`:
   ```
   GOOGLE_MAPS_BROWSER_KEY=AIza...your-browser-key
   ```
7. Restart the backend. The tracker page will load Google Maps automatically.
8. (Android, optional) If you later add a native Google map, create a **separate**
   Android-restricted key (restricted by package name + SHA-1) and enable **Maps SDK for Android**.

Never hardcode keys in source. Browser/Android keys must be restricted as above.

## 6. Firebase — needed?

**No.** Requirement #5 said to *evaluate* Firebase Realtime Database. This project
already has **Express + Socket.IO + Supabase**, which fully covers live updates:
the owner POSTs GPS fixes, the server stores the latest fix and **pushes it to the
recipient's tracker over Socket.IO** (room `track_<token>`), with REST polling as a
fallback. Adding Firebase would duplicate this, add a second datastore to secure,
and ship another SDK/key to the client. We reused the existing stack instead.
If you ever need multi-region, offline-first sync, Firebase RTDB would be the
option to revisit — it is not required for this feature.

## 7. Install & run (PowerShell)

```powershell
cd C:\Users\admin\Desktop\SafeHer
git pull origin main
```

```powershell
# Backend
cd server
npm install
# create .env (see section 4), then:
npm start
```

```powershell
# Frontend (new terminal)
cd C:\Users\admin\Desktop\SafeHer\client
npm install
npm run dev
```

Open <http://localhost:5173>, sign in, open **SOS**.
For a production-style single origin, build the client and let the backend serve it:

```powershell
cd C:\Users\admin\Desktop\SafeHer\client
npm run build
```

## 8. Test WhatsApp integration

1. Sign in, go to **SOS → Trusted Contacts**, add a contact whose phone is a real
   WhatsApp number (10-digit Indian numbers get +91 automatically; others need a country code).
2. Click **Share Location via WhatsApp** on that contact (allow location when asked).
3. WhatsApp (or WhatsApp Web on desktop) opens **with that contact selected** and a
   message containing the tracking link. **Nothing is sent** until you tap **Send**.
4. **Share with All**: opens WhatsApp for the first contact, then shows an
   "Open WhatsApp for <next>" button so you send each one manually.
5. Verify the message body contains a `/t/<token>` link.

## 9. Test live tracking with two phones

1. Deploy, or run the backend on your PC and note your LAN IP (e.g. `192.168.1.5`).
   Serve everything from one origin: `npm run build` the client, then run the
   backend and open `http://<LAN-IP>:5000` on **Phone A**. (Both phones must reach that URL.)
2. **Phone A** (the traveller): sign in → SOS → Share with a contact → tap Send in WhatsApp.
3. **Phone B** (the trusted contact): open the WhatsApp message and tap the link.
   The standalone tracker page opens showing Phone A's live position.
4. Walk around with Phone A — the marker on Phone B updates automatically every few seconds.
5. Tap **Open in Google Maps** on Phone B → Google Maps opens at the latest point.
6. On Phone A tap **Stop Sharing** (or reach the destination) → Phone B shows
   "Sharing ended" and stops updating.

Browser background limits: a normal web page stops GPS updates when the tab is
backgrounded or the screen locks — keep the SafeHer tab in the foreground for
continuous web tracking. This is a browser limitation, stated in-app.

## 10. Build the Android APK

The Android app is a **Capacitor wrapper** that now bundles the React build.

```powershell
cd C:\Users\admin\Desktop\SafeHer\client
npm run build                     # produces client/dist
cd ..\mobile
npm install
npm run add:android               # first time: copies dist to www + adds android project
npm run sync                      # subsequent builds: re-copy + sync
npm run build:apk                 # gradle assembleDebug → android\app\build\outputs\apk\debug\
```

Requires Android Studio / Android SDK + JDK installed.

**Two things a packaged app needs (not testable without a device + deployed backend):**
- **Backend URL:** a bundled app can't use relative `/api`. Point the app at your
  deployed backend (set the API base/host) before building.
- **Background location:** continuous tracking with the screen off needs a native
  foreground-location service. Add `@capacitor/geolocation` (and a background
  geolocation plugin), declare `ACCESS_FINE_LOCATION` /
  `FOREGROUND_SERVICE_LOCATION` in `AndroidManifest.xml`, and show a persistent
  notification. Handle permission denial and GPS-off. Do not claim background
  tracking works if Android has stopped the service.

---

## Testing summary

Automated and run in this environment:

- **Unit (`cd server && node --test`): 9/9 pass** — add contact, reach max 5, block
  6th, edit, delete, per-user isolation; session create (hex token), owner update,
  non-owner rejected (403 logic), arrival auto-stop, manual stop, expiry, 24h purge.
- **HTTP e2e (`server/scripts/sharing.e2e.mjs`): 15/15 pass** — auth required for
  writes (401), public token read, owner-only update/stop, non-owner 403,
  stop → 410, unknown token 404, standalone tracker page, maps-config.
- **Browser UI (`tests/sos-sharing-ui.cjs`): 12/12 pass** — authenticated contacts
  load, two-box layout, Emergency Support facilities, individual share creates a
  session + opens a WhatsApp `/t/` link, active banner, standalone tracker renders,
  Stop Sharing.

Checklist items that need a real device / external config (cannot be automated here):
- Actually sending in WhatsApp and receiving on a second phone (manual, section 8–9).
- Google Maps tiles on the tracker (needs `GOOGLE_MAPS_BROWSER_KEY`; OSM used otherwise).
- Android background location + APK on a device (section 10).

A note found during testing and fixed: the client never sent the JWT, and the dev
CORS list excluded the Vite origin — both are fixed, so contacts/SOS/sharing now
work from the dev client.
