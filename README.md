# SafeHer Route

**SafeHer Route** is a women's-safety web and mobile application that helps users
navigate safely: safer-route planning, nearby support facilities (police,
hospitals, pharmacies), live location sharing, community safety alerts, and
one-tap SOS — backed by a real-time Node.js API.

This repository contains the application **and** a full quality-engineering
layer: end-to-end UI tests (web + mobile), a backend security assessment with
remediation, and k6 load testing — each with Excel reports and CI workflows.

---

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express 4, Socket.IO (real-time) |
| Auth | JWT (`jsonwebtoken`), `bcryptjs` password hashing, `express-rate-limit` |
| Data | Supabase, with an in-memory mock fallback (runs with **no secrets**) |
| Frontend | Static HTML / CSS / JavaScript |
| Testing | Selenium WebDriver, Appium, Grafana k6, Node test runners, ExcelJS |
| CI | GitHub Actions |

---

## Repository layout

```
.
├── SafeHer/
│   ├── server/            # Express + Socket.IO API (JWT auth, mock-DB fallback)
│   ├── js/, index.html    # Frontend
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

### Backend
```bash
cd SafeHer/server
npm install
npm start           # http://localhost:5000  (in-memory mock store, no secrets needed)
```

Safe demo accounts:

| Role | Email | Password |
|---|---|---|
| User | `priya@email.com` | `Priya@123` |
| Admin | `admin@safeher.org` | `Admin@123` |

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
