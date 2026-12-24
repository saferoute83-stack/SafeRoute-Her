# SafeHer Route — women's-safety navigation (web + Android)

A real-time women's-safety navigation app. The web app and the Android app are
**one React codebase**; the Android app is the same build wrapped in Capacitor.
Built with React + Vite + TypeScript, a Node.js/Express/Socket.IO API, Leaflet +
OpenStreetMap, and Supabase (with an in-memory fallback so it runs with no secrets).

---

## 🏗 Architecture

1. **Frontend — React + Vite + TypeScript** (`client/`), the single canonical UI.
   - Dev server: `http://localhost:5173/`.
   - Production build (`client/dist`) is served by the backend and bundled into the
     Android app via Capacitor (`mobile/`), so web and Android run the same code.
2. **Backend — Node.js + Express + Socket.IO + optional Supabase** (`server/`).
   - Serves the React build, the REST API under `/api`, Socket.IO, and the
     standalone recipient tracker at `/t/:token`.
   - Default: `http://localhost:5000/` (in-memory mock store; no secrets needed).
3. **Android — Capacitor 6** (`mobile/`). Generated `android/` and `www/` are
   git-ignored and recreated on demand. See `docs/ANDROID-DELIVERABLES.md`.

---

## ✨ Features

**Accounts & profile**
- Email + password sign-in/up, and **Sign in with Google** (verified server-side).
  New accounts always get the `user` role; `super_admin` is seed-only.
- Email verification and password reset over SMTP.
- Profile (name, phone, emergency notes, home/work addresses, blood group) and
  trusted contacts (up to 5). Account and data deletion.

**Maps, routing & navigation**
- Leaflet + OpenStreetMap with place search (Nominatim/Photon) and GPS detection.
- Up to **3 route options** and travel modes (car / two-wheeler / walk) via OSRM.
- **Turn-by-turn navigation** with rerouting, optional **voice guidance**
  (`speechSynthesis`), and arrival detection.
- **Route safety score (0–100)** derived **only** from the density and coverage of
  **real OpenStreetMap support facilities** (police, hospitals, clinics, pharmacies)
  along the route corridor. It is length-normalised and **never fabricated** — shown
  only when the facility data is complete, and `0` when no facility is genuinely
  nearby. Safety is **not** derived from crime, community, lighting or crowd data.
- Pedestrian routing degrades honestly: when a walking route can't be confirmed,
  driving directions are **not** presented as verified walking directions.

**Nearby support facilities**
- Police stations, hospitals/clinics, pharmacies — with distance, address, and
  one-tap calling where a number is available.

**Live location sharing**
- Secure, tokenized tracking links with a chosen duration; real-time updates over
  WebSocket; a standalone recipient tracker page; instant revocation.
- Journey **check-in reminders** and arrival notification.

**SOS / emergency**
- High-visibility SOS with a **3-second abort countdown** and an optional siren
  sound (Web Audio). It then alerts trusted contacts by **direct-from-SIM SMS**
  (Android) or **WhatsApp**, attaching a live tracking link.
- **Honest status:** a contact is never shown as "Delivered" without an actual
  receipt (SMS is shown as "submitted", WhatsApp as "sent by you"). There is **no**
  automatic dispatch to police or emergency services. A separate **practice mode**
  never messages anyone. SafeHer is **not** a replacement for official emergency
  services; it surfaces 112 and emergency-support guidance.

**Admin** (role-gated: `admin` / `super_admin` only)
- Dashboard with live metrics, user management (activate/suspend/role within
  `user ↔ admin`), facility monitoring, real DB/health telemetry, and activity +
  audit logs. Hidden entirely from regular users, on web and Android.

**Android-native additions**
- Native Google Sign-In, background/locked-screen location during an active
  journey (foreground service), OS notifications (arrival + check-ins), email
  deep links, and one-tap SIM SMS SOS.

> Out of scope by design: community alerts, incident reporting, and an AI
> assistant are intentionally **not** included.

---

## ▶️ Running locally

### Backend
```bash
cd server
npm install
npm start        # http://localhost:5000  (in-memory mock store, no secrets needed)
```

Safe demo accounts: `priya@email.com` / `Priya@123` (user), `admin@safeher.org` /
`Admin@123` (super_admin). In production the admin password comes from
`DEMO_ADMIN_PASSWORD`.

### Frontend (web)
```bash
cd client
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build to client/dist
npm test         # unit tests (Node test runner)
```

### Android app
```bash
cd mobile
VITE_API_BASE=https://safeher-route.onrender.com/api \
VITE_SOCKET_URL=https://safeher-route.onrender.com \
  npm --prefix ../client run build
npm install
npm run add:android    # first time: create the native project
npm run build:apk      # debug APK
```

Release signing (AAB) and the Google Play checklist: `docs/ANDROID-RELEASE.md`
and `docs/ANDROID-DELIVERABLES.md`. No signing credentials are committed.

---

## 🗄 Supabase setup (optional)

The app runs on an in-memory store with no secrets. To persist to Supabase, run
the schema/seed script `server/supabase_schema.sql` in your project's SQL Editor
(Supabase Dashboard → SQL Editor → New Query → paste → Run), then set the
`SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` environment variables on the server.
See `DEPLOY.md` for the full environment and OAuth/SMTP configuration.

---

## ✅ Tests

Unit tests (Node test runner): `npm --prefix client test` and
`npm --prefix server test`. The repository also includes Selenium (web E2E),
Appium (Android E2E), and k6 load suites under `selenium-tests/`, `appium-tests/`,
and `load-tests/` — see the root `README.md` and each suite's own README.
