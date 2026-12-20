# SafeHer Route

**SafeHer Route** is a women's-safety web and Android application that helps users
navigate safely: safer-route planning on OpenStreetMap, nearby support facilities
(police, hospitals, pharmacies), turn-by-turn navigation, live location sharing
with trusted contacts, journey check-ins, and one-tap SOS — backed by a real-time
Node.js API.

SafeHer Route compares journeys using mapped facilities, distance and travel time,
and supports trusted contacts, location sharing and emergency message preparation.
Map data can be incomplete. This service cannot guarantee safety or dispatch
emergency responders.

[Local setup and production operations](SafeHer/docs/PRODUCTION.md) · [Release checks](SafeHer/docs/RELEASE-CHECKLIST.md) · [Android API handoff](SafeHer/docs/ANDROID-API.md)

The web app and the Android app are **one React codebase**: the Android app is the
same build wrapped in Capacitor, so features ship to both. This repository also
contains a full quality-engineering layer: end-to-end UI tests (web + mobile), a
backend security assessment with remediation, and k6 load testing — each with
Excel reports and CI workflows.

---

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express 4, Socket.IO (real-time) |
| Auth | JWT (`jsonwebtoken`), asynchronous `bcrypt` password hashing, `express-rate-limit`; Google Sign-In + email/password |
| Email | SMTP via `nodemailer` (password reset / email verification) |
| Data | Supabase in production, in-memory fixtures for local development (runs with **no secrets**) |
| Frontend | React 18 + Vite + TypeScript (`SafeHer/client`) |
| Maps / routing | OpenStreetMap tiles, Leaflet, OSRM/Valhalla routing, Nominatim/Photon search (free, no paid APIs) |
| Android | Capacitor 6 wrapper over the same React build (`SafeHer/mobile`) |
| Testing | Node test runner (unit), Selenium WebDriver, Appium, Grafana k6, ExcelJS |
| CI | GitHub Actions |

---

## Application features

- **Accounts** — email/password and Google Sign-In; email verification and
  password reset over SMTP; profile and trusted contacts (up to 5).
- **Routing** — safer-route planning on OpenStreetMap with up to 3 route options,
  travel modes (car / two-wheeler / walk), turn-by-turn navigation, rerouting,
  optional voice guidance, and arrival detection. Pedestrian routing falls back
  honestly: driving directions are never presented as verified walking directions.
- **Nearby support facilities** — police, hospitals, pharmacies.
- **Live location sharing** — secure, link-based sharing with trusted contacts,
  journey check-in reminders, and a standalone tracker page for recipients.
- **One-tap SOS** — direct-from-SIM SMS (Android) or WhatsApp, with honest
  per-contact status (a message is never shown as "Delivered" without a receipt),
  a separate practice mode, and emergency-support guidance. SafeHer is **not** a
  replacement for official emergency services.
- **Admin** — role-based dashboard (user / admin / super_admin) for user
  management, announcements, and operational metrics; visible only to admins.
- **Android app** — the same experience in a Capacitor wrapper, adding native
  Google Sign-In, background/locked-screen location during an active journey,
  OS notifications, email deep links, and a one-tap SIM SMS SOS. See
  `SafeHer/docs/ANDROID-DELIVERABLES.md` and `SafeHer/docs/ANDROID-RELEASE.md`.

> Scope note: SafeHer deliberately does **not** include community alerts, incident
> reporting, or an AI assistant, and route safety is not derived from crime,
> community, lighting or crowd data.

---

## Repository layout

```
.
├── SafeHer/
│   ├── server/            # Express + Socket.IO API (JWT auth, mock-DB fallback)
│   ├── client/            # React + Vite + TypeScript web app (shared with Android)
│   ├── mobile/            # Capacitor Android wrapper (generated android/ is git-ignored)
│   ├── docs/              # Production ops, release checks, Android audit/release + Codex handoff
│   ├── selenium-tests/    # Web E2E (Selenium)       → 352 test cases + Excel report
│   ├── appium-tests/      # Mobile E2E (Appium)      → 314 test cases + Excel report
│   ├── load-tests/        # k6 baseline load tests   → 58 scenarios + Excel + charts
│   └── tests/             # Security + integration test suites
├── security-tools/        # Security assessment tooling + report generator
├── Vulnerability Test Results/   # Assessment reports & remediation write-up
└── .github/workflows/     # CI pipelines
```

---

## Quality engineering

### 1. Web E2E — Selenium (`SafeHer/selenium-tests/`)
End-to-end tests driving the SafeHer web UI, **352 test cases**, with a generated
Excel report (`reports/SafeHer_Selenium_E2E_Test_Report.xlsx`).

### 2. Mobile E2E — Appium (`SafeHer/appium-tests/`)
Android E2E coverage of the app UI, **314 test cases**, with an Excel report
(`reports/SafeHer_Appium_E2E_Test_Report.xlsx`).

### 3. Security assessment & remediation (`security-tools/`, `Vulnerability Test Results/`)
A backend security review covering **23 findings** (auth, access control,
injection, data exposure, dependencies, headers), with executive summary,
findings workbook, endpoint inventory, and a remediation write-up. Fixes applied
include JWT-based authentication, removal of an admin backdoor, an OTP-leak fix,
dependency patching, environment-aware rate limiting, and CORS lockdown.
Regression tests live in `SafeHer/tests/security/`.

### 4. Load testing — Grafana k6 (`SafeHer/load-tests/`)
A baseline of **100 virtual users for 60 seconds** across **58 scenarios** mapped
to the real API endpoints (public, authenticated, admin, and authorization
negatives). Metrics are measured directly from the run — nothing is fabricated;
an unexecuted scenario is never marked PASS.

**Latest baseline result (local test environment):**

| Metric | Value |
|---|---|
| Total requests | 11,428 |
| Successful | 11,428 (0.00% error) |
| Requests / second | ~161 |
| Response time (avg) | ~575 ms |
| P90 / P95 / P99 | 1,389 / 2,142 / 3,277 ms |
| Scenarios | **58 / 58 PASS** |

Reports: `load-tests/results/SafeHer-LoadTest-Report.xlsx`,
`PERFORMANCE-SUMMARY.md`, and response-time / throughput charts.

---

## Running locally

### Web and API

Use Node.js 22.15+ in an isolated development checkout. Keep production credentials out of local tests.

```bash
cd SafeHer
npm --prefix server ci
npm --prefix client ci
npm --prefix client run build
npm --prefix server start
```

Open http://localhost:5000 and register a local test account. With no database configured, local data disappears on restart. Production requires the configured database and never seeds test credentials.

> In production, the admin account's password comes from `DEMO_ADMIN_PASSWORD`
> (set a strong value). New sign-ups always get the `user` role; `super_admin`
> is seed-only, and a super_admin may promote a user to `admin`.

### Frontend (web)
```bash
cd SafeHer/client
npm install
npm run dev         # Vite dev server (defaults to same-origin /api in production)
npm run build       # type-check + production build to client/dist
npm test            # unit tests (Node test runner)
```

### Android app
The Android app is the same React build inside Capacitor. The generated
`mobile/android` project and `mobile/www` are git-ignored and recreated on demand.

```bash
cd SafeHer/mobile
# point the packaged app at the deployed backend, then build the web bundle:
VITE_API_BASE=https://safeher-route.onrender.com/api \
VITE_SOCKET_URL=https://safeher-route.onrender.com \
  npm --prefix ../client run build
npm install
npm run add:android     # first time: create the native project
npm run build:apk       # debug APK → android/app/build/outputs/apk/debug/
```

Signing a release AAB and the Google Play checklist are in
`SafeHer/docs/ANDROID-RELEASE.md` (no signing credentials are committed).

### Test suites
```bash
# Load tests (requires k6 + a running server)
cd SafeHer/load-tests
npm install
npm run all         # runs the k6 baseline, then builds the Excel report + charts
```

```bash
# Web E2E
cd SafeHer/selenium-tests
npm install
npm test
```

```bash
# Mobile E2E (requires an Appium server + Android device/emulator)
cd SafeHer/appium-tests
npm install
npm test
```

See each suite's own `README.md` for full prerequisites and options.

---

## Continuous integration

GitHub Actions workflows under `.github/workflows/`:

| Workflow | Trigger | Covers |
|---|---|---|
| **SafeHer Automated Tests** | push / PR | Security + Selenium + k6 load tests |
| **Security Review** | push / PR | Dependency & static security checks |
| **SafeHer Appium (Android)** | manual | Mobile E2E |
| **SafeHer Load Tests** | manual | 100-VU k6 baseline + report artifacts |

---

## Safety & scope notes

- Load and E2E suites run against an authorized test environment using the
  in-memory mock store, so **no real user data is read, modified, or deleted**.
- No secrets, `.env` files, or `node_modules` are committed.
