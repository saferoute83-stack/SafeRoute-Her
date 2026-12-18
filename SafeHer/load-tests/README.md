# SafeHer Route — Baseline / Load Testing (Grafana k6)

Baseline load tests for the **SafeHer Route** backend API, built with
[Grafana k6](https://k6.io). A single run drives **100 virtual users for 60
seconds continuously**, exercising **58 scenarios** mapped to the real,
implemented endpoints (no invented routes), and produces thousands of requests.

The run reports, globally and per scenario: **RPS, total / successful / failed
requests, error %, avg / min / max response time, and P90 / P95 / P99**, then
renders an **Excel report**, a **performance summary**, and **response-time &
throughput charts**.

```
load-tests/
├── baseline.js            # k6 script (100 VUs / 60s, auth setup, tagged metrics)
├── scenarios.js           # 58-scenario catalog — single source of truth
├── generate-report.mjs    # summary.json -> Excel + charts + summary.md
├── package.json
├── README.md
└── results/               # generated output (git-ignored content below)
    ├── summary.json
    ├── SafeHer-LoadTest-Report.xlsx
    ├── PERFORMANCE-SUMMARY.md
    └── chart-*.svg / chart-*.png
```

## What gets measured

| Metric | Where |
|---|---|
| Requests per second (throughput) | Summary + `requestsPerSecond` |
| Total / Successful / Failed requests | Summary + Results sheet |
| Error % | `http_req_failed` rate (unexpected responses only) |
| Avg / Min / Max response time | Global + per scenario |
| P90 / P95 / P99 | `summaryTrendStats`, global + per scenario |
| Per-scenario pass rate | `checks{scenario:...}` submetric |

**Honest reporting.** Each request is tagged with its scenario ID and declares
its *expected* status codes via a per-request `responseCallback`. Negative and
authorization scenarios (which intentionally expect `400/401/403/404`) are
therefore **not** counted as errors. A `check()` records whether the actual
status matched the expectation; a scenario is marked `PASS` only when it was
actually executed and its expected status was returned ≥99% of the time. A
scenario with zero recorded requests is reported as **NOT EXECUTED** — never
`PASS`.

## Prerequisites

- **k6** ≥ 0.49 — https://grafana.com/docs/k6/latest/set-up/install-k6/
  - macOS: `brew install k6`
  - Linux (Debian/Ubuntu): `sudo gpg -k && sudo apt-get install k6` (see docs)
  - Windows: `winget install k6 --source winget` or `choco install k6`
- **Node.js** ≥ 18 (for the Excel/chart report generator)
- A running SafeHer backend to test against (see below).

## Running locally

CI and these local commands simulate map and geolocation providers, disable
email and use an in-memory database. Measurements cover the application
server. They exclude third-party network speed and live database latency.
Use the dedicated local server for this suite because it creates test data.

From the repository root:

```bash
# 1) Start the backend in a dev/test configuration (in-memory mock store,
#    no real database, relaxed rate limits). Runs with NO secrets required.
cd SafeHer/server
npm install
node --import ../tests/helpers/offline-services.mjs src/index.js  # localhost:5000
```

```bash
# 2) In a second terminal, install report deps and run the load test.
cd SafeHer/load-tests
npm install             # installs exceljs (for the report)
npm run load            # k6 run --no-usage-report baseline.js  (100 VUs / 60s)
```

```bash
# 3) Generate the Excel report, performance summary and charts.
npm run report          # reads results/summary.json
```

```bash
# Or do steps 2+3 together:
npm run all
```

Point the test at a different authorized environment with `BASE_URL`:

```bash
BASE_URL=http://localhost:5000 k6 run --no-usage-report baseline.js
```

### Outputs (in `results/`)

- `summary.json` — raw measured metrics (global + per scenario).
- `SafeHer-LoadTest-Report.xlsx` — **Load Test Results** (the 11 required
  columns + P95/Requests with in-cell data bars), **Performance Summary**, and
  **Charts** (embedded PNGs when present).
- `PERFORMANCE-SUMMARY.md` — human-readable summary report.
- `chart-response-time.svg`, `chart-throughput.svg`, `chart-percentiles.svg` —
  standalone charts (open in any browser).

> The PNG charts embedded in the workbook's **Charts** sheet are rasterized from
> the SVGs. If you want to regenerate them, open the SVGs in a browser and
> export, or use any SVG→PNG tool; the report also works without them (the SVGs
> and the Excel data-bar mini-charts are always produced).

## Safety & scope

- Runs against an **authorized test environment only** (default
  `http://localhost:5000`). The backend defaults to an **in-memory mock store**,
  so **no real user data is read, modified, or deleted**.
- Destructive-looking scenarios (DELETE) target a **nonexistent id**; the
  profile-update scenario writes only a benign field (`battery`). SOS payloads
  are clearly marked as drills.
- The suite is **additive** — it does not modify any frontend or backend code,
  and it never reads or uploads `.env` files, API keys, or `node_modules`.

## Test accounts

Seeded, safe demo accounts used by `setup()` to obtain JWTs:

| Role | Email | Password |
|---|---|---|
| User | `priya@email.com` | `Priya@123` |
| Admin | `admin@safeher.org` | `Admin@123` |

If these credentials or the test environment are unavailable, `setup()` yields
empty tokens and the protected/admin scenarios will return `401`/`403` and be
reported as **FAIL** — the report documents what is missing rather than
fabricating successful results.

## GitHub Actions

A ready-to-use workflow is provided at
[`.github/workflows/load-tests.yml`](../../.github/workflows/load-tests.yml).
It installs k6 (`grafana/setup-k6-action`), boots the backend in dev mode, runs
`baseline.js`, generates the report, and uploads `results/` as a build artifact.
It is triggered manually (`workflow_dispatch`) so it never slows the regular
test pipeline. Latency thresholds are informational in CI (shared runners are
slower than a dedicated host), so a crossed P95 threshold is surfaced in the
report but does not fail the job; correctness is gated by the error rate and
per-scenario checks.
