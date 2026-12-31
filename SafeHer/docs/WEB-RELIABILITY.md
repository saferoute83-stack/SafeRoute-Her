# SafeHer web reliability and sharing

## Availability and deployment

On December 30, 2026 the first request after inactivity on revision `597bb6e` received HTTP 502 and `X-Render-Routing: no-deploy` in 269 ms. A second request after two seconds reached the homepage at 19.89 seconds total. A warm request then took 170 ms. These are observations from one network, not availability guarantees.

A confirmed no-deploy response immediately starts the local emergency screen for a returning visitor. A first visit with no installed worker still depends on the hosting gateway. The recovery worker allows up to three attempts during one homepage navigation. When Render identifies a sleeping deployment it reserves the last retry for roughly 17 seconds after navigation started. On revision `ef9adc7`, an idle first request succeeded after 48.49 seconds and the next homepage took 146 ms. The worker allows 75 seconds for a pending wake while keeping the dialler and manual retry available. A fresh browser must still wait for an initial response from the host. Leaving the page cancels outstanding work. There are no scheduled wake requests. To verify, separate the first idle response from the time to usable HTML, the revision returned by readiness and the next warm response. Record the gateway headers without recording cookies or user URLs.

The free Render web service can [sleep after 15 idle minutes](https://render.com/docs/free#spinning-down-on-idle). A gateway error can occur before Node or the browser receives the website. On browsers with the recovery worker installed, only a GET navigation to the bare homepage retries temporary gateway errors. It never stores a page or handles API calls, tracking links or email URLs. A first visit, a private browser and a browser without service workers may still need a manual retry. Use a normal refresh after waiting for the service to wake. Do not generate artificial traffic.

A free static frontend on Render Static Sites or Cloudflare Pages could serve the first page during a backend cold start. Changing origins would require a separate release, client API configuration, OAuth, CORS, Socket.IO, cookie/storage, CSP, deep-link and routing checks. It would leave the SOS and tracking APIs dependent on the sleeping service. For emergency use, require a supervised, consistently available backend and an approved operating budget before promising availability. No hosting or messaging plan was activated.

A returning visitor with an active worker can see the Call 112 link after 1.4 seconds while the bare homepage request is pending. It opens a dialler on compatible devices and requires user action. After an HTML response, the worker offers one fresh page load at a fixed URL. There is no replay of writes. It also retries a failed immutable script or stylesheet once. No browser storage of tracking or account responses is involved. Exercise the gateway path locally with `CHROMIUM_PATH=/path/to/chrome node tests/web-gateway.cjs` after building the client.

| Choice | Availability and cost | Account, privacy and operational impact |
| --- | --- | --- |
| Current single Render web service | Existing free tier. Both HTML and APIs can wait on wake-up. | One origin, one deployment, existing cookies, OAuth settings and sockets. Keep for now. |
| Render Static Site plus current API | Free within limits. Serves the welcome screen and dial link independently. The API can still sleep. | Preferred free split if approved. Remains with one provider but adds a second deploy. Validate allowed origins, sockets, credentials and tracker forwarding. |
| Cloudflare Pages plus current API | Static assets can load at the edge within free quotas. Private APIs still depend on Render. | Another provider processes request metadata. Review DNS, redirects, API origin, OAuth, storage isolation and cache rules. Never edge-cache private responses. |
| Netlify static site plus current API | Another free option subject to usage limits and service suspension. Same API dependency. | Requires an additional provider, rewrite rules, origin and security review. Provides no guarantee of emergency availability. |

For any split, leave tracking links and private actions on the trusted server. Verify rollback to the old origin with a controlled account. Reliable time-sensitive service needs an independently verified always-available backend. Obtain approval for infrastructure changes or spending first.

Use one application instance while state is hydrated into memory. Startup reads the required accounts, preferences and unexpired sessions together. Activity and audit logs load on the first corresponding admin request. A failed history read can be retried. Protected HTTP requests return 503 until restore, configuration and map initialization finish or map startup reaches its bounded deadline. Render should check `/api/health`. The separate `/api/ready` release check reports the revision, modes and regional coverage. It coalesces a private table read for up to 30 seconds after success and three after failure. A 503 means starting or degraded. The probe cannot certify writes or third-party availability. Look for grouped 5xx and slow-request warnings, restart loops and the startup duration in application logs. Never paste raw request logs, bearer tokens or tracking links into tickets.

1. Check the tested commit on the development branch, verify all required Actions checks and advance main without a force push. Re-test if main changed.
2. Check GitHub **Settings → Applications → Installed GitHub Apps → Render → Configure** for access to this repository. Under the Render service **Settings → Build & Deploy**, check connected Git credentials, `main`, the `SafeHer` root, build filters and **After CI Checks Pass**. A public repository URL alone cannot receive [automatic deploys](https://render.com/docs/deploys#automatic-deploys). Verify the integration on a change inside the service root.
3. Alternatively, use the [single Actions trigger](PRODUCTION.md#optional-github-deployment-path). Never enable both. A missing deploy event with a skipped hook calls for checking installation access. It does not by itself identify which side lost the event.
4. Check current and queued Render deploys before any recovery. If there is no deploy, confirm main still points to the tested SHA before one manual **Deploy latest commit**. From SafeHer run `node scripts/verify-release.mjs FULL_COMMIT_SHA --wait`. Check the exact Render commit as well. Recheck authority and link expiration on an isolated environment before rollback. Follow [rollback and continuity](PRODUCTION.md#deployment-and-monitoring).
5. Run `node tests/web-recovery.cjs` with `APP` pointing at the loopback server hosting the built client and `CHROMIUM_PATH` set to the test browser. The suite simulates location, stale fixes, offline and failed providers, read retries, sharing attempts, contact deduplication and manual confirmation. `node tests/web-travel.cjs` runs its own isolated server. Avoid live messages in automation.

## Public assets and search

The web Docker build runs `node scripts/pack-web.mjs` after Vite. Only hashed
JS and CSS of at least 1 KiB are packed. The runtime flag `PRECOMPRESSED_WEB=1`
requires the matching archive from the same client build. Ship both together.
The archive is outside the static root. HTTP clients negotiate Brotli, gzip
or identity. HTML, tracking links, APIs and recovery scripts remain separate.
Run `node tests/release-smoke.cjs --bundle` after both builds to verify the
compressed response bytes and caching rules.

Place suggestions reuse up to six successful queries during one edit. Each
entry is valid for 30 seconds and tied to the coarse search area. Leaving the
field clears the entries. Errors and empty results can be retried immediately.

## Location and emergency behavior

- A fresh, consented browser position or an explicit manual pin is required. The overview is a viewport. GPS positions expire after 30 seconds. A silent watch prompts a refresh on a visible page. Manual selection cancels the location watch for planning. SOS uses a separate device position. The website sends measurements under 10 seconds old with a reported radius of at most 45 metres. An approximate position may still appear on the overview. Poor fixes pause updates. Retry GPS or message without a location. The server checks timed updates against its own 30-second deadline and includes the reported error radius in arrival decisions. Legacy clients omitting a capture time cannot establish measurement age. Browsers can suspend updates while backgrounded or locked.
- Nearby refreshes on a pin change or about 35 metres of device movement. Within regional coverage the cache uses a padded cell, then filters actual radius from the submitted point. Counts depend on dated OSM coverage. Follow [map data refresh and limitations](WEB-ROUTING.md). The three priorities may use the same path. Support density cannot predict personal safety.
- A tracking link is usable by anyone who receives or forwards it. Keep it private. All recipients of a session share the same revocable location. Each gets a different fragment code to explicitly confirm their copy. Acknowledgment identifies that link, not a verified person. Stop the entire session if a recipient changes or a link was forwarded.
- Owner `GET /api/share/active` requires a bearer token and returns only open session identifiers and timestamps plus the practice flag. It permits stopping earlier links after a reload. Never store that response. GPS updates may include `timestamp` in Unix milliseconds. Repeating one measurement must not advance arrival. A confirmed stop ends the session for everyone. If stop is unconfirmed, keep the tab open and retry. Expiry independently blocks access. During a restart the last durable fix can be older than the last on-screen fix.
- Share with All prepares one draft per active unique number in priority order. Open each chat and send individually. A request to open a chat, user confirmation that it opened, self-reported sending, reported failure and explicit link acknowledgment are separate evidence. Provider delivery remains unknown. Practice sends no messages. An arrival prompt requires consent, accurate consecutive fixes and a confirmed stop. The sender chooses whether to message. Closing a draft does not revoke the link.
- In an emergency contact local emergency services directly. Never rely on an unconfirmed message, browser location or delayed map update.

## Optional WhatsApp Business Platform

No automatic WhatsApp messaging or delivery integration is enabled. Before enabling it, review [Meta onboarding](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started), the [messaging policy](https://business.whatsapp.com/policy) and [current rate cards](https://business.whatsapp.com/products/platform-pricing). Confirm that the use case and templates are permitted. Obtain recipient opt-in, provide opt-out, review location disclosures, define retention and get budget approval. Adding a trusted contact does not by itself provide messaging consent.

An operator needs a Meta business portfolio, app, WhatsApp Business Account, eligible registered phone number and server-only permissions. Use a verified HTTPS webhook, validate signatures, bind provider message IDs to recipient attempts and deduplicate callbacks. Keep a durable outbound record per event and recipient. Never blindly retry an ambiguous submission. Report sent, delivered, read or failed only when the corresponding provider status arrives. Keep link confirmation separate.

Business-initiated messages outside a 24-hour customer-service window require approved templates. Rates generally depend on delivered template category and recipient market, with volume and free-window rules. Service replies and qualifying utility messages in the open window can be free. Intermediaries may charge additional fees. A new emergency alert cannot assume a free window. Check actual rates and provider eligibility before activation. No real recipient or test message is required for local verification.


## Release and device verification

The Blueprint requests deployment after CI passes. Check that Render shows **After CI Checks Pass** on the actual service. Confirm there is one build for the tested SHA. The optional GitHub hook must remain off while native deployment is enabled. If GitHub App access needs repair, grant Render access to SafeRoute-Her in the repository owner's GitHub installation settings, reconnect the service Git credentials and verify the next tested change inside SafeHer. Compare the full main SHA with Render Events and /api/ready. An API-triggered recovery deploy does not verify auto-deploy.

For rollback, locate the previous successful deploy in Render and compare the SHA and dataset dates. Confirm compatibility with the current schema and active sharing links. Use the service rollback control only for an incident. Verify health, version, ownership isolation and map coverage again. Reconcile main with a tested revert before resuming automatic deployments. No database rollback is required for this release. Use the verification script from the revision being checked.

The server budgets creation, ongoing GPS positions, public polling, acknowledgement and revocation separately. Stop Sharing and cancellation use an independent quota even after the general limit is exhausted. Ownership checks continue to apply. Check this locally with `node --test server/test/sharing-limits.test.js`. Admin facility changes require a returned database ID. The seed list is separate from public OSM Nearby results.

### Physical phone checklist

Use current Chrome and Safari on real devices with the live HTTPS origin. Record browser version, approximate accuracy range and elapsed times, never a private route, phone number or link. Use a safe public area, a walking tester or a passenger and a controlled account.

1. Sign in with fresh site permissions. Choose manual first. Verify there is no device marker or Nearby request before selection. Tap and drag a pin, then recenter and allow the browser prompt.
2. Compare the accuracy circle and label with a known public landmark. Try approximate permission, disabled GPS and denial. Restore precise permission. Check that a new device fix replaces the warning and that guidance waits for accuracy within 45 m.
3. Move at least 35 m. Confirm the marker, Nearby refresh and a plausible street label. Switch away for a few seconds and repeat after locking the phone for more than 30 seconds. A cached fix from before suspension must not advance the trip. On return, check for a fresh timestamp before guidance resumes. The web app cannot promise background operation.
4. Choose each travel mode. Compare three priorities, inspect overlap notices, select a route, start directions and check spoken maneuvers and progress. Move off route in a safe place. Toggle airplane mode and restore the network. Confirm one successful reroute after consecutive accurate deviations. Cancel and ensure speech stops. Repeat to a mapped endpoint and check arrival.
5. In a controlled environment only, use practice mode without opening external messaging. Check the separate sharing watch and confirmation on Stop Sharing. Confirm the link cannot reopen. No real emergency or recipient contact is required.
6. On a slow network, check recovery and the offline banner. Test private browsing after a genuine idle period once. Record gateway wait separately from frontend rendering and avoid repeat uptime traffic.

7. Choose a destination set back from a mapped road. Verify that the navigation distinguishes the road endpoint from arriving at the pin. Confirm that weak GPS at the pin does not finish a journey. Perform the test on foot in a familiar place or as a passenger.
8. Test a partial street, regional spelling and postcode on each device. Confirm the resulting pin and compare a known local facility with an independent source. Do not place a call or send a message.

### Test the deployed server entry point

After installing the locked client and server dependencies, run these commands from SafeHer. The bundle is generated locally and is excluded from Git. Socket.IO, native bcrypt and regional workers remain separate so their assets and binary paths continue to resolve. Docker builds from the same script and lockfiles.

```bash
sh scripts/bundle-server.sh
node server/src/osm/prepare.js
PREPARED_MAPS=1 node tests/regional-routing.mjs
node tests/release-smoke.cjs --bundle
```

The smoke test starts a separate server with a temporary test identity, in-memory accounts and external delivery disabled. Keep the source entry for local development. If the deployed bundle cannot restore data, roll back the image to the last verified revision and check its readiness and data dates before resuming the rollout.

### Reproducible release checks

From SafeHer, run the two commands below with the full tested Git revision. Use Node 22+ and a trusted HTTPS connection. The first checks the release and disabled messaging gates. The second is a one-time functional sample across the 100 mapped areas. It makes two readiness reads, 100 Nearby reads and 300 route reads, paced below the general rate limit. It uses fixed public map points. Do not schedule this against the production service or use personal locations.

```bash
revision=$(git rev-parse HEAD)
node scripts/verify-release.mjs "$revision"
node scripts/verify-coverage.mjs "$revision"
```

Compare the returned date and counts to the extract being released. Changes in map data may change results. Review fewer paths and missing comparison data individually. Never fill a missing path or Metro count to make a test pass. An identical street layout can legitimately serve multiple priorities. Sample times include network overhead and can differ on other devices. A successful run does not establish whole-city coverage, device accuracy or safe travel.

The December 27, 2026 release check on 60b81ac returned three distinct paths for all 18 samples. Median API latency was 423 ms for routes and 219 ms for Nearby. The slowest samples were 1,448 ms and 347 ms respectively. No Metro stations appeared within the sampled radii in Coimbatore and Madurai. One recorded Node startup took 6.66 seconds versus 9.40 seconds before moving map preparation into the build. Neither time includes the hosting platform's full idle wake-up.
