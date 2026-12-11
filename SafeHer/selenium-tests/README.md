# SafeHer Route — Selenium E2E Tests (Web Frontend)

End-to-end Selenium WebDriver automation for the **SafeHer Route** web app,
focused on the **login / authentication** flow and full-frontend coverage,
plus an Excel report covering **352 test cases**.

## What's here

```
selenium-tests/
├── tests/
│   └── login-tests.js        # main Selenium E2E suite (login + full frontend)
├── data/
│   ├── elements.json         # 286 frontend elements (id, tag, type, screen)
│   └── test-catalog.mjs      # single source of truth → 352 test cases + summary
├── helpers/
│   └── driver.js             # headless Chrome WebDriver + BASE_URL
└── reports/
    ├── generate-report.mjs   # builds the Excel report from the catalog
    └── SafeHer_Selenium_E2E_Test_Report.xlsx
```

## Test coverage (352 cases)

| Category     | Count | What it checks |
|--------------|-------|----------------|
| Page         | 8     | App loads, correct title, viewport, default auth screen |
| Login E2E    | 32    | Login & register fields, tabs, quick-fill, submit, logout, focus |
| UI Element   | 286   | Every frontend element is present in its screen/modal |
| Navigation   | 12    | Moving between screens and opening/closing modals |
| Interaction  | 14    | Typing into fields, clicking controls, form submits |
| **Total**    | **352** | |

By priority: **High 176 · Medium 169 · Low 7**

## Prerequisites

- Node.js 18+
- Google Chrome installed (Selenium Manager auto-resolves a matching chromedriver)
- The SafeHer web server running (serves the static frontend)

## Running

Start the SafeHer server first (from `../server`):

```bash
cd ../server && npm install && npm start      # serves the web app on :5000
```

Then run the Selenium suite:

```bash
npm install
BASE_URL=http://localhost:5000 npm test
```

Run only the login file:

```bash
BASE_URL=http://localhost:5000 npm run test:login
```

On CI set `CHROME_BIN` if Chrome is at a non-default path; the headless flags
in `helpers/driver.js` already cover sandboxed runners.

## Excel report

```bash
npm run report
```

Writes `reports/SafeHer_Selenium_E2E_Test_Report.xlsx` with two sheets:

- **Summary** — project info, totals, pass rate, breakdowns by category / priority / screen
- **Test Cases** — all 352 cases: ID, module, category, type, title, preconditions, steps, expected result, priority, status

The report is driven entirely by `data/test-catalog.mjs`, so regenerating it
after editing the catalog keeps it in sync.
