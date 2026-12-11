# SafeHer Route — Appium E2E Tests (App Frontend)

End-to-end Appium automation for the **SafeHer Route** Android app (the Capacitor
wrapper around the SafeHer web UI), plus an Excel report covering **314 test cases**.

## What's here

```
appium-tests/
├── data/
│   ├── elements.json         # 286 frontend elements (id, tag, type, screen)
│   └── test-catalog.mjs      # single source of truth → 314 test cases + summary
├── helpers/
│   └── driver.mjs            # Appium/WebdriverIO session + WebView context helper
├── tests/
│   ├── 01-native.e2e.mjs     # 14 native app tests (launch, package, WebView, back…)
│   ├── 02-ui-elements.e2e.mjs# 286 data-driven element-presence tests
│   └── 03-interactions.e2e.mjs# 14 interaction tests (tap, input, navigation)
└── reports/
    ├── generate-report.mjs   # builds the Excel report from the catalog
    └── SafeHer_Appium_E2E_Test_Report.xlsx
```

## Test coverage (314 cases)

| Category     | Count | What it checks |
|--------------|-------|----------------|
| Native App   | 14    | App installs, launches, correct package, WebView loads, back button, rotation, backgrounding |
| UI Element   | 286   | Every frontend element is present and rendered in its screen/modal |
| Interaction  | 14    | Tapping buttons, typing in fields, opening modals, navigating between screens |
| **Total**    | **314** | |

By priority: **High 158 · Medium 152 · Low 4**

## Prerequisites

- Node.js 18+
- Android SDK + an emulator (AVD) or a connected device
- Appium 2 with the UiAutomator2 driver
- The SafeHer app APK built from `../mobile` (Capacitor)

```bash
npm install -g appium
appium driver install uiautomator2@3
```

## Running

```bash
npm install
# start Appium in another terminal, with chromedriver autodownload for the WebView:
appium --allow-insecure=uiautomator2:chromedriver_autodownload

# then, with an emulator running and APK_PATH pointing at the built APK:
APK_PATH=/path/to/app-debug.apk npm test
```

Run a single suite:

```bash
npm run test:native
npm run test:ui
npm run test:interactions
```

## Excel report

```bash
npm run report
```

Writes `reports/SafeHer_Appium_E2E_Test_Report.xlsx` with two sheets:

- **Summary** — project info, totals, pass rate, breakdowns by category / priority / screen
- **Test Cases** — all 314 cases: ID, module, category, type, title, preconditions, steps, expected result, priority, status

The report is driven entirely by `data/test-catalog.mjs`, so regenerating it after
editing the catalog keeps it in sync.
