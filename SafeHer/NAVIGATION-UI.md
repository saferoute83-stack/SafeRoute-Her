# SafeHer Route web handoff

This branch integrates the web client with Claude’s feature work through phase 7, commit `5edc6fe`. The Android project is unchanged.

## What to try

- Open **Home** to search for a destination or choose **My routes & places**. Select a route to compare distances, times and access to nearby facilities. **Save route or place** stores the endpoints and travel mode, or saves a destination as a favourite, home or work. Reopening a saved route calculates fresh directions.
- **Settings → Saved places, history & reminders** manages recent searches, completed journeys, check-in reminders, announcement pop-ups and SOS contact order. New accounts start with search and journey history off. Turning either off clears the corresponding entries after confirmation.
- **Start Navigation** tracks progress from fresh device fixes. A manual start, old fix or low accuracy puts guidance in preview. Voice is optional. Three consecutive off-route fixes can trigger recalculation. Opening the directions list does not advance GPS progress. Only confirmed arrival records a completed journey when history is enabled.
- **SOS → Start practice** uses real device location and the tracking service. The practice session has no contact IDs and opens no message drafts. End practice before using real sharing. Web WhatsApp sharing requires pressing Send for each recipient. A draft or handoff does not prove delivery. Arrival messages require consent and a separate send action. Keep the page open during sharing and confirm Stop Sharing before leaving.
- **Profile → Account security** changes a password and signs out other devices. The current browser stores the new session token. Missing account details can be supplied without blocking SOS. Verification, password recovery and confirmed email changes use separate links and are offered when the server has email configured. Opening a link does not switch accounts.
- The admin **System Health** panel shows the database probe result, including unavailable and memory-only states.

## Routing contract

| Mode | Query | What the web client accepts |
| --- | --- | --- |
| Car | Default | Car results, including the legacy response without a mode |
| Two-wheeler | `mode=two_wheeler` | Driving-based estimate, labelled in the UI |
| Walk | `mode=walk` | Confirmed pedestrian routing only |

A walking response that falls back to driving is unavailable. Partial or sampled support information cannot produce a recommendation. A support score describes mapped facilities and cannot guarantee a safe route.

## Verification

The local review passed 104 server tests, 18 client tests, the TypeScript and Vite production build, and the following browser checks.

| Scope | Checks |
| --- | --- |
| Chromium | 1366, 1024, 390 and 320 px layouts, route modes, switching, failed requests, GPS denial, place suggestions, keyboard use and SOS handoffs |
| Firefox and WebKit | Desktop Firefox at 1366 px and WebKit at 390 px, simulated GPS movement, rerouting, voice, profile completion, password change, sign-out, saved routes, practice, arrival and expiry |
| Accessibility | axe-core WCAG A and AA tags on 20 screen states in each of the light and dark desktop themes, zero reported violations |
| Account integration | Chromium with the actual local auth router, in-memory accounts and a simulated inbox. Registration, email verification, single-use links, confirmed address change, reset and new-password login |
| Selenium | 21 local Chrome tests for signed-out forms, responsive layouts, signed-in controls, user profiles and admin tabs |
| Server | Production bundle served locally, compressed immutable assets, private no-store responses and signed-out API checks |

Main entry JavaScript fell from 553,440 to 284,489 bytes. The main file is about 84 KB gzip. Maps and secondary screens load separately. These are bundle measurements, not total page weight or live latency.

The automated checks do not certify accessibility. Real device location, a real Google account, external email and carrier delivery, and database persistence across a production restart are outside the fixtures.

## Run locally

Use Node 22.15+ or Node 24. From the SafeHer folder, install dependencies and build the app.

```sh
npm --prefix server ci
npm --prefix client ci
npm --prefix tests ci
npm --prefix server test
npm --prefix client test
npm --prefix client run build
cd tests
npx playwright install --with-deps chromium firefox webkit
cd ..
node tests/web-account.cjs
```

Run a local static server on 5000 with the built client, for example `python3 -m http.server 5000 --directory client/dist --bind 127.0.0.1`. Run these commands from the same folder in another terminal. The APP environment variable overrides the URL. These browser tests intercept network requests and use fixtures.

```sh
node tests/navigation-ui.cjs
node tests/place-suggestions-ui.cjs
node tests/web-safety-ui.cjs
AXE=1 node tests/web-journey.cjs
AXE=1 DARK=1 node tests/web-journey.cjs
BROWSER=firefox node tests/web-journey.cjs
BROWSER=webkit WIDTH=390 node tests/web-journey.cjs
```

## Release checks still needed

1. Review the additive SQL in `server/migrations/002_web_accounts_and_trips.sql` for the existing project. It adds the token version, verification flag and two private tables. The web work did not run this migration. Until persistence is confirmed, in-memory share and trip data may be lost after a restart.
2. Verify a stable JWT secret, Supabase server configuration, Google origin and SMTP sender configuration on the target service. Use server secrets for SMTP and set APP_BASE_URL to the public HTTPS origin. Email tokens currently live in process memory and can expire across a restart.
3. After release approval, check the deployed revision, health, maps, search, login, profile persistence and sharing with a consenting test recipient. Verify the location prompt and voice on physical devices. No real notification was sent during the local checks.
