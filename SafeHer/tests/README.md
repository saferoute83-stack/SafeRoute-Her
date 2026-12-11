# SafeHer Route — Automated Test Suites

Four independent suites, **329 total test cases**, all passing.

| Suite | Tool | Cases | What it checks |
|-------|------|-------|----------------|
| **Security** | Mocha + axios | 108 | Secure HTTP headers, no stack-trace leaks, injection resilience (SQLi/XSS/traversal/command), auth behaviour, information exposure |
| **Selenium** | selenium-webdriver + Mocha | 122 | Web UI renders every screen/control, typed input, tab navigation, responsive viewports |
| **Load** | k6 | 40 | All API endpoints under concurrent load, latency thresholds, 0% error rate |
| **Appium** | webdriverio + Appium | 59 | The Capacitor Android app launches, correct package/activity, WebView content renders, in-app typing |

## Prerequisites

- Node.js 20+
- The SafeHer server running in mock mode (no secrets needed):

```bash
cd ../server && npm install && PORT=5000 node src/index.js
```

## Running the suites

```bash
npm install

# Security (needs the server running)
npm run test:security

# Selenium web UI (needs the server running + Chrome installed)
npm run test:selenium

# Load test (needs the server running + k6 installed)
k6 run load/load-test.js
```

Override the target with `SAFEHER_BASE_URL`, e.g. `SAFEHER_BASE_URL=http://localhost:5000`.

## Appium (mobile) — see `../mobile`

The Appium suite drives a Capacitor-wrapped Android build of the SafeHer UI.
It is built and run automatically by `.github/workflows/appium.yml` on an
Android emulator. To run locally you need Android Studio, an emulator, and an
Appium server on `:4723`, then:

```bash
cd ../mobile && npm install && npm run add:android && npm run build:apk
# start an emulator + `appium`, then:
cd ../tests
APK_PATH=../mobile/android/app/build/outputs/apk/debug/app-debug.apk npm run test:appium
```

## Continuous Integration

- `.github/workflows/tests.yml` — runs Security + Selenium + Load on every push.
- `.github/workflows/appium.yml` — builds the Android app and runs Appium on an emulator.
