# SafeHer web operations

The web service runs the React bundle and Express API together. Android packaging and native permissions are separate. See the [release gates](RELEASE-CHECKLIST.md) and [Android API](ANDROID-API.md).

See [web reliability and sharing](WEB-RELIABILITY.md) for cold starts, release checks, GPS freshness, link recovery and WhatsApp delivery limits.

## Local setup in Windows Command Prompt

Use Git and Node 22.15 or a newer supported LTS. For an existing clone, start from a clean working tree and keep local changes on your own branch.

```bat
cd /d "%USERPROFILE%\Desktop\SafeHer\SafeHer"
git status
git switch main
git pull --ff-only origin main
npm --prefix server ci
npm --prefix client ci
npm --prefix tests ci --ignore-scripts
npm --prefix client run build
npm --prefix server start
```

Open http://localhost:5000. If the working tree has local edits or the pull cannot fast-forward, keep those edits and resolve the divergence before updating. For a fresh clone use `git clone https://github.com/saferoute83-stack/SafeRoute-Her.git` and enter `SafeRoute-Her\SafeHer`. Run without a production env file. Development works with ephemeral accounts and a random session secret. Never expose a development instance to the internet.

## Environment

Set these on the server through Render's environment controls. Use isolated credentials for staging. Never include secrets in client builds, chat, source, screenshots or logs.

| Names | Purpose |
|---|---|
| `NODE_ENV=production`, `PORT` | Set production explicitly. Use the platform port. Local default is 5000. |
| `JWT_SECRET`, `JWT_TTL` | Keep one high-entropy secret across restarts. Rotation ends sessions. Default lifetime is two hours. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Server-only database access. Use a separate project for staging. Do not put a service key into the browser. |
| `APP_BASE_URL`, `RENDER_EXTERNAL_URL`, `CORS_ORIGINS` | Canonical HTTPS origin for email and tracking links. The Render origin is the fallback. Allow only required origins. |
| `GOOGLE_CLIENT_ID` | Google Web client. Register the exact HTTPS origin in Google Cloud. Check External audience and production publication before an unrelated-account test. |
| `EMAIL_PROVIDER`, `BREVO_API_KEY`, `RESEND_API_KEY` | Select one [email transport](EMAIL-PROVIDERS.md), a verified `SMTP_FROM` and a canonical HTTPS origin. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE` | Use a verified sender and an allowed encrypted port. On free Render, avoid 25, 465 and 587. A provider supporting 2525 with STARTTLS uses secure=false and production requires TLS negotiation. Keep tests on a simulated inbox. |
| `REQUIRE_EMAIL_VERIFICATION` | Defaults to `false`. Only the exact value `true` requires mailbox verification before password sign-in. See the rollout steps below. |
| `VERIFICATION_REQUIRED_AFTER` | Optional ISO date and time for a prospective rollout. With enforcement on and a valid cutoff, existing accounts created earlier or missing a date remain eligible. An absent or malformed cutoff puts all unverified accounts in scope. |
| `MAIL_DEV_INBOX` | Local simulated mail only. Set to `true` with SMTP credentials unset. Production disables mail when set to true. Tests can inspect the last 20 messages in process with `recentDevMail()`. Never log or publish these links. |
| `RESET_TOKEN_TTL_MS`, `VERIFY_TOKEN_TTL_MS`, `EMAIL_CHANGE_TTL_MS` | Defaults are 30 minutes, 24 hours and 30 minutes. Links are single-use. |
| `OSM_USER_AGENT`, `NOMINATIM_URL`, `OVERPASS_URLS` | Provide operator contact and approved endpoints for submitted geocoding and mapped facilities. Multiple Overpass endpoints are comma-separated. |
| `OSRM_URL`, `OSRM_PROFILE`, `VALHALLA_URL` | Driving OSRM and an optional HTTPS Valhalla base for pedestrian and motorcycle costing. Confirm access rules and provider usage terms first. |
| `OSRM_WALK_URL`, `OSRM_WALK_PROFILE`, `OSRM_MOTORCYCLE_URL` | Alternatives to Valhalla. Each must serve its own road graph with the correct restrictions. Never point either at a driving backend. |
| `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | Override defaults only after validating proxy and abuse controls. |

Public map infrastructure is best-effort. Keep attribution visible, avoid bulk or offline tile downloads and check the [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) and [geocoder policy](https://operations.osmfoundation.org/policies/nominatim/). Suggestions use Photon. When public geocoding fails, the server also uses Photon for submitted searches and nearby address lookup. Set `PHOTON_URL` to an approved base URL or an empty string to disable server fallback. A custom Nominatim origin disables this fallback by default. Public Nominatim is reserved for submitted queries and reverse lookups, throttled per process. FOSSGIS needs operator contact, noncommercial eligibility and an aggregate request budget of one per second. Leave unapproved routes disabled. Confirm compliance before increasing volume or instance count.

## Email verification rollout

Keep the setting off while testing with a simulated inbox. Password registration and sign-in then continue as before. Users can request a verification link in **Account security**. No SMS or WhatsApp code is involved.

1. Run `npm --prefix server test` and, after building the client and installing Chromium for Playwright, `node tests/web-account.cjs`. These use local fixtures. SMTP configuration or acceptance alone cannot prove inbox delivery.
2. With explicit approval for a controlled inbox, confirm receipt of verification and reset messages from the production sender, the correct HTTPS link origin, completion while signed out, and rejection on reuse. Never copy the links into support logs.
3. Confirm Google Auth Platform shows **External** and **In production**. Check new sign-up with a consenting account outside the project and its tester list. An existing successful sign-in alone does not verify public access. A verified Google response must match both the stored subject and address to resume an existing account.
4. Coordinate with the Android maintainer before activation. Confirm both clients can handle pending verification and open email links. Notify existing users first. Activation also blocks authenticated requests from unverified accounts, so avoid interrupting active trips or sharing.
5. After those checks and explicit activation approval, verify the intended cutoff and set `REQUIRE_EMAIL_VERIFICATION=true`, redeploy and confirm `GET /api/auth/config` reports `verificationRequired: true`. Monitor submission failures and completed verifications separately. If delivery fails, set it back to `false` and redeploy to restore the previous sign-in policy. No migration is needed.

### Sign-in contract for web and Android

- With verification enabled, `POST /api/auth/register` creates the password account and requests a link. Without a configured mail transport it returns 503 before creating the account.
- A correct password for an unverified account returns 403 from `POST /api/auth/login`. To request another link, submit the same credentials with `resendVerification: true`. Ordinary sign-in attempts never send mail.
- Pending registration and resend return 202 on transport acceptance, 429 during the one-minute per-account cooldown on each server process, or 503 on submission failure. For pending accounts, check `verificationRequired: true` before generic error handling. Show `message`, keep the user signed out and do not repeat registration. No session or profile accompanies this response. A resend for an already verified user returns a sign-in prompt without a session.
- Confirm the latest link through `POST /api/auth/verify-email` and then sign in. A password reset using the current address also proves mailbox access. Both links are single-use and bound to the account version. Protected endpoints reject older unverified sessions with 401 when enforcement is enabled.

## Database and continuity

- This release upgrades an existing SafeHer schema. Do not run the demo schema against an existing project. Review the baseline and previous migrations first. In a disposable clone verify the user, profile, contact, sharing, SOS, notification and personalization tables. Inspect duplicate normalized email addresses, Google identities and orphaned owner keys in aggregate before migration. Resolve exceptions with the owner. Never automatically reassign records.
- Apply `server/migrations/20261219101040_production_integrity.sql` then `20261219101445_validate_account_ownership.sql` via the approved Supabase migration process, once per environment. Review migration history before applying. Check all five validated ownership constraints, RLS, restricted table grants and server-only account deletion. Browser roles must never receive direct private access.
- Preferences, saved routes, favourites and histories are stored in `user_personalization`. Profiles key on `id`. Sharing uses `owner_id`. Expiry shuts off access independently of storage cleanup. Expired token and share rows can remain. Define purge windows for these, SOS events, logs, recipient copies and backups. Do not run destructive maintenance without explicit approval.
- Keep one application instance while the service hydrates account, sharing and preference state into process memory. Distribute cache invalidation, throttles and event state before horizontal scaling. Test restart under load on staging.
- Before migration, verify actual plan coverage and the most recent restorable backup. If needed, use an authorized database client to export a consistent encrypted copy to restricted storage outside the repo. Record the migration revision, export date, checksum and restore target. Include storage objects and separately managed secrets if used. Do not put credentials on the command line.
- Restore into an isolated database with outbound mail and messaging disabled. Compare row totals, ownership, permissions and indexes. Test signed-out access, account isolation, stopped links and restart using synthetic users. Reconcile revocations, deletions and expired links since the snapshot before any cutover. Record recovery time and data loss window. Require a separate approval before production restore or replacement.

## Deployment and monitoring

1. From a development branch run the [checks](RELEASE-CHECKLIST.md) and verify Actions on the exact commit. Bring in any newer main work and retest before a non-forced merge. Keep native assets out of web changes.
2. Render should follow `main`, with root `SafeHer`, Dockerfile `./Dockerfile` and health path `/api/health`. Review the linked GitHub installation and auto-deploy events. Compare the full SHA on Render with GitHub. If no deploy appears, confirm that main is still at the tested SHA and that no deploy is building before initiating a single recovery deploy.
3. Run `node scripts/verify-release.mjs FULL_COMMIT_SHA --wait` in SafeHer. It checks HTTPS readiness, the full commit, health, required travel modes, security headers, recovery script and the web bundle for up to seven minutes. Compare the full SHA in the deployment record separately. Verify the public pages and one city-level route without a personal address.
4. A starting service returns 503 until required data and configuration are available. Cold starts can take time. Repeated startup warnings warrant checking the database grants and credentials. Review grouped API failure and latency logs. Use a private operator alert channel for persistent 5xx errors, readiness failures and delivery failures. Never copy link tokens, coordinates, account details or message bodies into incident tickets.
5. If necessary, roll back to the last compatible tested Render build after reviewing its auth and schema expectations. Keep additive database objects. Avoid returning to versions with production demo sign-in. Prefer a forward patch when the previous version is unsafe. Recheck health, SHA, authenticated ownership and stopped sessions on staging.

## Public launch decisions

The operator must verify administrator ownership through an independent trusted channel before enrolling access. Do not activate seeded identities. Publish the operator contact, support availability, emergency limitations, retention schedule, deletion process, provider disclosures, age requirements and applicable legal terms. Include browser storage and the handling of shared links by recipients. Obtain consent before sending real notifications. Do not represent a map recommendation or opened message draft as a safety or delivery guarantee.

### Optional GitHub deployment path

If Render's GitHub installation cannot reliably start deploys, a repository administrator can choose GitHub Actions as the sole trigger. First disable native automatic deployment to prevent duplicate builds. Store the service-specific deploy hook in the Actions secret `RENDER_DEPLOY_HOOK_URL` and set the repository variable `SAFEHER_DEPLOY_VIA_ACTIONS` to `true`. The main-branch job waits for both unit jobs and checks the three other push workflows on the same commit using read-only Actions access. A missing or failed run blocks the hook. The job checks that main has not moved, skips a revision already live, requests that SHA only on the first workflow attempt and verifies the live revision. A re-run checks deployment without resubmitting the hook. A missing or disabled variable leaves this job skipped. To revert, disable the variable before re-enabling the native integration. Never share the hook in chat or issue reports.

See [regional navigation and live links](WEB-ROUTING.md) for the map data refresh schedule, local routing limits and receipt semantics.

## Google sign-in release checks

Use a Google **Web application** client with the exact site origin in
Authorized JavaScript origins. Set the same client ID in the server environment.
The browser uses Google Identity Services. Express verifies the returned ID
token using Google's published signing keys, the website audience, issuer,
expiry and verified identity claims. Keep server HTTPS egress available to
`www.googleapis.com/oauth2/v3/certs`. A temporary signing-key failure returns
503. Sign-in credentials must never appear in query strings or logs.

Use `node --test server/test/google-web.test.js server/test/verification.test.js`
for local signed fixtures. To validate public access, the Google project
owner must check the Audience page for External and In production, then
use an approved non-tester account in a fresh browser. Verify registration,
profile completion, logout, repeat sign-in to the same account and no
unintended account linking. Record pass or fail without account details.
A rendered Google button and a successful key download cannot establish
public eligibility.

## Database client contract

The server uses Supabase's PostgREST client for tables and RPCs. Supply
`SUPABASE_URL` and the server-only service key. Opaque keys travel only in the
API key header. Legacy service-role JWTs require both API key and bearer headers.
The database client rejects redirects and bounds requests to 12 seconds.
Do not copy service credentials into public client configuration. Use
`node --test server/test/storage-client.test.js` to exercise both key formats
with synthetic requests. This release needs no schema or grants update.
