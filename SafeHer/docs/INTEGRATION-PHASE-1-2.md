# SafeHer Route — Phase 1 & 2 integration notes for Codex

Branch: `claude/feature-development` (not merged, not deployed).
Scope: backend routing/scoring + the navigation **logic** only. No UI was
redesigned. These notes tell the frontend how to consume the new logic.

Honesty rules still apply: every distance, time, ETA and facility count comes
from OSRM/Overpass/OSM. Nothing is fabricated. A support score is access to
nearby facilities, never a safety guarantee.

---

## 1. `GET /api/routes/calculate` — request

Unchanged params: `startLat, startLng, endLat, endLng, destName`.

**New (optional):** `mode` = `car` | `two_wheeler` | `walk` (default `car`).

Client helper already updated:

```ts
api.calculateRoutes(start, end, destName, mode /* optional TravelMode */)
```

- `car` and `two_wheeler` → the real driving road network (real distance; time
  is OSRM's driving estimate).
- `walk` → a pedestrian route **only if** the backend has `OSRM_WALK_URL`
  configured. The public demo OSRM server is driving-only, so by default walk
  **degrades to the driving route** and the response says so (see `modeExact`).
  We never fake a walking route.

## 2. `GET /api/routes/calculate` — response additions

Top level:

| field           | meaning |
|-----------------|---------|
| `mode`          | the travel mode interpreted from the request |
| `modeApplied`   | the OSRM profile that actually served it (e.g. `driving`, `foot`) |
| `modeExact`     | `false` when the router fell back to driving for a mode it can't route natively |
| `availableModes`| `["car","two_wheeler","walk"]` |

**UI cue:** when `modeExact === false` and the user picked Walk, show a small
honest note, e.g. *"Showing the driving route — walking directions aren't
available here yet."* (client `RouteResult.modeExact` is already mapped.)

Per route (mapped to `RouteOption`):

| field                 | meaning |
|-----------------------|---------|
| `facilities_available`| `false` = the facility source failed → score is **unknown, not zero**. Show "Support data unavailable", never "0 facilities". |
| `data_complete`       | `false` = facilities were assembled from sampled points (the corridor query failed); counts are a good lower bound but may miss a few. Optionally show a subtle "approx." marker. |
| `coverage_pct`        | % of the route with a support facility nearby (null = unknown). |
| `steps[].distance_m`  | numeric step length (metres) — used by the nav engine. |
| `steps[].location`    | `[lat,lng]` of the maneuver — used by the nav engine. |

Route naming is unchanged for the UI: the recommended route is still detected
by `is_recommended && safety_available && safety_score != null`
(`routePresentation` → "Most Nearby Support" / "Support-Facility-Based Route").
The backend label for that route is now "Support-Facility-Based Route" (was
"Safest Route"); "Shortest Route" and "Fastest Route" are unchanged.

### Scoring change (Phase 2.7) — nothing to wire, just so you know
The score is now length-normalised (facility **density per km** blended with
coverage), so a longer route no longer wins just by passing more facilities.
Same 0–100 range; `safety_score` is still `null` when unavailable.

---

## 3. Turn-by-turn navigation — wiring `useNavigation`

New, UI-free modules (no Leaflet/React coupling in the engine):

- `src/services/navEngine.ts` — pure math (tested).
- `src/hooks/useNavigation.ts` — GPS watch + engine + voice + recalc.

### Build a `NavRoute` from the selected `RouteOption`

```ts
import type { NavRoute } from '../services/navEngine';

const navRoute: NavRoute = {
  coordinates: route.coordinates,            // [lat,lng][]
  steps: (route.steps ?? []).map(s => ({
    text: s.text,
    distance: s.distance,
    distanceM: s.distance_m,
    location: s.location ?? null,
  })),
  durationMin: route.duration_min,
  distanceKm: route.distance_km,
};
```

### Use the hook in the navigation screen

```ts
const nav = useNavigation({
  route: navRoute,
  enabled: isNavigating,          // start/stop with the screen
  voice: true,                    // auto voice guidance
  onRecalculate: (from) => {      // user left the route → fetch a fresh route
    void recalcFrom(from);        // call api.calculateRoutes(from, dest, name, mode)
  },
  onArrive: () => { /* show "arrived", stop sharing if you want */ },
  // options: { offRouteThresholdM: 45, arriveThresholdM: 30 },
});
```

### What the hook gives the UI

`nav.state` (null until the first GPS fix):

| field                     | display |
|---------------------------|---------|
| `nextInstruction`         | the current maneuver text (replaces the static "first step") |
| `distanceToNextManeuverM` | "in 120 m" before the turn (`formatDistance`) |
| `remainingM`              | distance left (replaces total distance) |
| `etaMin`                  | minutes remaining (replaces total time) |
| `offRoute`                | show a subtle "off route — recalculating" state |
| `arrived`                 | arrival UI |

`nav.status`: `idle | acquiring | navigating | denied | unavailable | arrived`.
`nav.notice`: ready-to-show message for `denied`/`unavailable`/`acquiring`.
`nav.voiceReady`: whether to show the mute/unmute control.
`nav.stop()`: call when the user ends navigation.

The engine advances the step, remaining distance, ETA and voice automatically
as `watchPosition` fires — the screen only renders `nav.state`. Keep the
existing visual design; just bind these fields instead of the static route
totals. The old manual "read aloud" button can stay as a manual re-read.

### Notes
- ETA scales the **real** OSRM duration by the fraction of route remaining
  (`durationMin * remainingM / totalM`). No invented speed.
- Off-route recalculation fires after 3 consecutive off-route fixes (tunable
  via `recalcAfterOffRouteFixes`) and calls `onRecalculate(currentPos)`.
- If GPS is denied, `status === 'denied'` and `state` stays null — show
  `nav.notice`, don't fake a position.

---

## 4. Backend env (optional, ops)

| var | default | effect |
|-----|---------|--------|
| `OSRM_WALK_URL` | — | pedestrian OSRM server; enables real `walk` routing (`modeExact=true`). |
| `OSRM_WALK_PROFILE` | `foot` | profile name on that server. |
| `SAFETY_DENSITY_MIDPOINT` | `12` | weighted facilities/km scoring 50 on the density component. |
| `SAFETY_DENSITY_WEIGHT` / `SAFETY_COVERAGE_WEIGHT` | `0.6` / `0.4` | score blend. |

No secrets. RLS untouched. No destructive DB migrations.

## 5. Tests
- Server: `cd server && node --test` → 65/65.
- Client (nav engine + check-in): `cd client && npm test` → 18/18.
- Client build: `npm --prefix client run build` → clean.

---

# Phase 3 — SOS & live location

## 3.1 Live-share persistence (new table — needs your approval before deploy)
Share/tracking sessions were in-memory only, so a server restart killed active
tracking links. They are now written through to a new **`share_sessions`**
table (JSONB blob + `active`/`expires_at`/`drill` columns) and re-hydrated on
startup, so a link survives a restart. Writes are throttled
(`SHARE_PERSIST_INTERVAL_MS`, default 15s) with create/stop/arrival/expiry
persisted immediately; ended/old rows are purged after 24h (now also from the
DB). RLS denies all clients; only the service-role key touches it.

> **Ops:** this is an **additive, non-destructive** migration. It is in
> `server/supabase_schema.sql` but has **not** been applied to the live DB
> (review hold). Apply it before deploying this branch, or hydrate/persist will
> just log warnings (no crash).

## 3.10 Practice (drill) mode + 3.5 arrival consent — client wiring
`api.startShare` now takes two optional flags:

```ts
api.startShare({ destination, contactIds, drill, notifyOnArrival });
```

| flag              | effect |
|-------------------|--------|
| `drill: true`     | Practice run. The session tracks normally and the tracker page shows a **Practice** banner (`GET /api/share/:token` → `drill: true`). **The client MUST NOT open WhatsApp/SMS to real contacts in a drill** — this is how we satisfy "no real emergency messages during testing". The location-update response also echoes `drill` so the UI can keep enforcing it. |
| `notifyOnArrival: true` | Records the traveller's consent to a safe-arrival notification. The location-update response includes `notifyOnArrival`; only send the arrival message to contacts when it is `true`. |

Arrival itself is unchanged (3 consecutive accurate fixes within ~120 m).
`updateShareLocation(...)` now returns `{ arrived, notifyOnArrival, drill, ... }`.

## 3.6 Journey check-in reminders — hook
Isolated, tested logic to remind the traveller to confirm she's OK:

```ts
const checkIn = useCheckInReminders({
  enabled: isSharing,
  intervalMin: 10,
  onDue: () => {/* show a non-blocking "Are you OK?" prompt */},
});
// checkIn.due -> show prompt; checkIn.acknowledge() on "I'm OK".
```
Pure core in `src/services/checkIn.ts` (tested). The hook only raises `due`;
the UI shows the prompt and decides what "I'm OK" / "Send SOS" do. No message
is sent from the hook.

## 3.7 Route deviation
Use the Phase-1 `navEngine`/`useNavigation` `offRoute` signal for deviation
during active navigation — no new API needed. For deviation while only sharing
(not navigating), compare the latest fix to the planned route with
`navEngine.computeNavState(route, pos).offRoute`.

## 3.8 GPS denial / network interruptions
- GPS denial: `useNavigation` reports `status: 'denied' | 'unavailable'` with a
  ready message in `notice` — show it, never fake a position.
- Network: `api.updateShareLocation` already treats 410/404 as a clean "ended".
  For transient network errors it throws; the caller (sharing loop) should keep
  the last fix queued and retry on the next tick rather than dropping sharing.
  (Recommended: a small retry/backoff around the push call in the sharing loop.)

## 3.3 / 3.4 Per-contact delivery status + retry (unchanged, stays honest)
WhatsApp/SMS are manual/device channels, so delivery cannot be truly confirmed.
Keep the existing SOSCenter behaviour: a contact is only marked **sent** after
the user confirms, and a failed/again action simply re-opens that contact's
message. Do **not** show "delivered" without genuine confirmation.

## Verified & preserved (Codex)
- Global SOS broadcasts: Socket.IO only emits into token/session-scoped rooms,
  and only authenticated sockets may publish — no broadcast to unrelated users.
- Trusted-contact DB permissions: intact (service-role grants in schema §14).

## Phase 3 tests
- Server: drill flag end-to-end, arrival consent, serialize/deserialize restart
  round-trip (incl. ownership still enforced after restore), corrupt-row
  rejection — in `server/test/sharing.test.js` (16 share/contact cases).
- Client: check-in timing in `src/services/checkIn.test.ts`.

---

# Phase 4 — Authentication & account management (complete)

> Additive DB migration (not applied to live DB — awaiting approval): two new
> `users` columns `token_version INTEGER DEFAULT 0` and
> `email_verified BOOLEAN DEFAULT FALSE` (in `supabase_schema.sql`).

## Password policy (backend-enforced)
Min 8 chars + uppercase + lowercase + number + special. Enforced on `register`
and `change-password`. `GET /api/auth/config` now returns `passwordPolicy`
(text) so the UI mirrors the exact rule. `register` and `change-password`
accept an optional `confirmPassword` which the backend also checks — **coordinate
the confirm-password field with this** (`api.register({..., confirmPassword})`).

## New / changed endpoints
| endpoint | auth | purpose |
|----------|------|---------|
| `POST /api/auth/change-password` | yes | `{currentPassword,newPassword,confirmPassword}` → `{token}` (fresh token for this device; others are signed out). |
| `POST /api/auth/logout-all` | yes | invalidate all tokens → `{token}` (keeps this device). |
| `POST /api/auth/complete-profile` | yes | `{phone,date_of_birth,gender}` → `{user}`; for Google accounts missing details. |
| `POST /api/auth/forgot-password` | no | `{email}` → uniform response (never reveals whether the account exists); emails a single-use reset link when SMTP is configured. |
| `POST /api/auth/reset-password` | no | `{token,newPassword,confirmPassword}` → `{user,token}`. Token comes from the emailed link (`/reset-password?token=…`). Policy-enforced; signs other sessions out. |
| `POST /api/auth/send-verification` | yes | emails a verification link to the signed-in address → `{sent}`. |
| `POST /api/auth/verify-email` | no | `{token}` (from `/verify-email?token=…`) → `{user}` with `email_verified:true`. |
| `POST /api/auth/request-email-change` | yes | `{newEmail}` → confirmation link sent **to the new address**; nothing changes until confirmed. 409 if the new address is already in use. |
| `POST /api/auth/confirm-email-change` | no | `{token}` (from `/confirm-email-change?token=…`) → `{user,token}`; applies + verifies the new address, signs other sessions out. |
| `POST /api/auth/delete-account` | yes | permanent deletion of the account + all its own data. |

Client helpers added: `api.changePassword`, `api.logoutAll`,
`api.completeProfile`, `api.forgotPassword`, `api.resetPassword`,
`api.sendVerificationEmail`, `api.verifyEmail`, `api.requestEmailChange`,
`api.confirmEmailChange`, `api.deleteAccount`.

### Email links — pages Codex needs to build
The reset / verify / email-change emails link back to the SPA. Three routes read
a `token` query param and call the matching api helper, then show success/error:
- `/reset-password?token=…` → form (new password + confirm) → `api.resetPassword`.
- `/verify-email?token=…` → on mount call `api.verifyEmail(token)`, show result.
- `/confirm-email-change?token=…` → on mount call `api.confirmEmailChange(token)`.

Tokens are single-use and expire (reset/email-change ~30 min, verify ~24 h), so
the UI must handle an "invalid or expired link" error gracefully with a way to
request a fresh one.

## Behaviour the UI should rely on
- **`user.profile_complete`** (on the user object) — `false` for Google accounts
  until they complete DOB + gender. Gate a "complete your profile" prompt on this.
- **Suspension is immediate**: a suspended user is rejected at login (403) and on
  every authenticated request (403) — existing tokens stop working at once.
- **Token invalidation**: changing the password / `logout-all` / suspension bump
  a token version, so old tokens return 401 `"Your session has ended…"`. After
  `change-password` / `logout-all`, **save the returned `token`** so the current
  device stays signed in.
- **Profile edits**: `email` and `status` are no longer accepted by
  `PUT /api/profile` (email change will go through the verified flow; status is
  admin-only). Don't send them.

## Verified
- Google sign-in/registration path works and now sets `email_verified` + a
  `user` role only (no self-granted admin).
- Full local E2E: weak-password register → 400; change-password invalidates the
  old token (401) while the new one works (200); old password login → 401.

## Email delivery (SMTP / nodemailer) — ops setup
Transactional email is sent over SMTP via `server/src/mailer.js`. It is a safe
no-op until these env vars are set (no credentials in git), so dev + CI run
without email and the endpoints keep their honest responses:

```
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587            # 587 STARTTLS, or 465 TLS
SMTP_USER=…
SMTP_PASS=…              # app password / SMTP secret
SMTP_FROM=SafeHer Route <no-reply@yourdomain.com>
APP_BASE_URL=https://safeher-route.onrender.com   # used to build email links
```

When SMTP is unset: `forgot-password` still returns its uniform message (but
nothing is delivered), and `send-verification` / `request-email-change` return
`{sent:false}`. Delivery is never claimed unless the send actually succeeded.

## Phase 4 tests
`server/test/auth.test.js` (22 cases): password policy, suspended login,
`authenticate` middleware (valid/suspended/stale-version), change-password +
token invalidation, Google profile completion, profile-edit hardening, account
deletion, password-reset token (single-use + expiry + session invalidation),
email verification token, email-change (new-address binding, duplicate block,
token-version bump), and the mailer no-op guard.

---

# Phase 5 — Saved routes & personalization (complete; backend)

> Additive DB migration (not applied to live DB — awaiting approval): a new
> table `public.user_personalization (user_id TEXT PK, data JSONB, updated_at)`
> with RLS `USING(false) WITH CHECK(false)` (service-role only). Until it is
> applied the feature works fully **in memory**; persistence/hydration begin the
> moment the table exists (the write-through degrades gracefully, logging a
> mirror warning and never breaking a request).

All endpoints are mounted at `/api/personalization`, **behind `authenticate`**,
and every one is scoped to the caller's own `req.user.sub`. A user can only ever
see or change their own data; there is no cross-user access path and no id is
ever taken from the request body.

## Endpoints
| method + path | purpose |
|---|---|
| `GET /api/personalization` | one-shot snapshot of everything (hydrate the UI once) |
| `GET/POST /api/personalization/routes`, `DELETE …/routes/:id` | saved routes (origin+destination need valid coords; `mode` ∈ car/two_wheeler/walk) |
| `GET/POST /api/personalization/favorites`, `DELETE …/favorites/:id` | favourite destinations (coords required) |
| `GET/POST /api/personalization/searches`, `DELETE …/searches` | recent searches (de-duped, capped at 12; POST may return `skipped:true`) |
| `GET /api/personalization/places`, `PUT/DELETE …/places/:kind` | home/work addresses (`:kind` = `home`\|`work`) |
| `GET/POST /api/personalization/journeys`, `DELETE …/journeys/:id`, `DELETE …/journeys` | journey history (capped at 100; POST may return `skipped:true`) |
| `GET /api/personalization/preferences` | all preference groups |
| `PUT …/preferences/notifications` | `{safeArrival,checkInReminders,announcements,routeDeviation}` |
| `PUT …/preferences/emergency-contacts` | `{autoNotifyOnSos,notifyOnSafeArrival,priorityOrder[]}` |
| `PUT …/preferences/privacy` | `{saveJourneyHistory,saveRecentSearches,shareLocationHistory}` |

Client helpers: `api.personalization.*` (getAll, getRoutes/addRoute/deleteRoute,
getFavorites/addFavorite/deleteFavorite, getSearches/addSearch/clearSearches,
getPlaces/setPlace/deletePlace, getJourneys/addJourney/deleteJourney/clearJourneys,
getPreferences/updateNotifications/updateEmergencyContacts/updatePrivacy). New
TS types in `client/src/types.ts`: `Personalization`, `SavedRoute`,
`FavoritePlace`, `RecentSearch`, `SavedPlace`, `PlaceInput`, `JourneyEntry`,
`Preferences`.

## Privacy behaviour the UI should rely on
- **Privacy toggles are real controls, not view filters.** Turning
  `saveJourneyHistory` or `saveRecentSearches` **off clears what was already
  stored** and blocks new entries (a later POST returns `{success:true,
  skipped:true}` and stores nothing). Reflect that in the UI copy.
- `priorityOrder` is sanitised to at most 5 non-empty contact ids; send trusted-
  contact ids in the order the user chooses.
- Unknown preference keys and wrong-typed values are ignored by the backend, so
  the stored shape stays stable.
- POSTing a journey/search when saving is off is **not** an error — check
  `skipped` rather than assuming it was stored.

## Phase 5 tests
`server/test/personalization.test.js` (9 cases): defaults, saved-route endpoint
validation + delete, favourites coord requirement, recent-search de-dupe/cap +
privacy opt-out clearing, home/work validation, journey history cap/delete +
privacy opt-out, preference key/type whitelisting, and strict per-user isolation.
Live HTTP smoke test also passed (create across all entities; 401 without a
token; privacy opt-out clears journeys).

---

# Phase 6 — Admin dashboard & database (backend audit + hardening)

Phase 6 was largely an **audit** of work already in place (admin router, role
model, announcements/notifications persistence, audit trail). Most requirements
were already met and verified; the items below are the concrete changes made.
**No schema migration and no destructive DB change** — RLS stays on, service-role
keys stay server-side.

## Security fix (important)
- **`PUT /api/admin/users/:id/status` no longer leaks the password hash.**
  `db.updateUserStatus` previously returned the raw in-memory user (including
  `password_hash`) and the route sent it to the admin client. It now returns a
  sanitized user. (The admin UI already only reads `status`/`full_name`, so no
  frontend change is needed.)

## Real health monitoring (was a static label)
- `GET /api/admin/health` now performs an **actual database probe**
  (`db.checkDatabaseHealth()` round-trips to Supabase) instead of always saying
  "HEALTHY". The response gains a `health.database` object:
  `{ configured, reachable, engine, latency_ms, detail }`, and `health.status`
  is **`DEGRADED`** when a database is configured but unreachable (a real outage
  is now visible rather than hidden). An in-memory-only deployment is reported
  honestly as `configured:false` (not a failure).

## Reliable logs across restarts
- Activity logs and audit logs now **hydrate on startup** (newest first, bounded)
  so the admin dashboard is not blank after a deploy; the full trail remains in
  the database.
- In-memory log arrays are **capped at `LOG_MEMORY_MAX` (500)** so a long-running
  process cannot grow them without bound. (Writes already mirror to
  `activity_logs` / `audit_logs`.)

## Verified already-correct (no change needed)
- **Permissions/least-privilege:** live Supabase **security advisors returned
  zero findings**; every table has RLS enabled (`USING(false) WITH CHECK(false)`)
  and only the service-role key (server-side) can read/write.
- **Admin vs super-admin:** `requireAdmin` / `requireSuperAdmin` gate by the
  signed JWT role; role changes are super-admin-only and limited to
  `user <-> admin` — `super_admin` can never be granted or stripped via the API,
  and a `super_admin` target can't be modified. Self status/role/delete are
  blocked.
- **Suspension/activation:** immediate — suspension bumps `token_version` so all
  existing sessions are signed out at once (Phase 4), and `authenticate` re-checks
  live status on every request.
- **Announcements & notifications persist:** both mirror to their tables and
  hydrate on startup; publishing is the only action that fans out notifications.

## Deliberately NOT done here (needs your approval)
- **"Remove dependencies on temporary in-memory storage for production data"** in
  full is an architectural change: making the database the sole source of truth
  would be a large refactor of every read path and only takes effect once the
  Phase 3/4/5 migrations are applied and the service is deployed. What is in
  place today makes the in-memory store a **bounded cache, not the only copy** —
  every entity mirrors to Postgres and re-hydrates on boot. I've left the deeper
  refactor for your go-ahead rather than risk existing functionality.

## Phase 6 tests
`server/test/admin.test.js` (+4): suspension never returns a password hash,
`checkDatabaseHealth` honest shape, activity/audit log capping, and audit entries
recording the real acting admin. Live smoke test also passed (admin health shape;
401 without a token; suspend returns a sanitized user).

---

# Phase 7 — Testing & performance (audit + hardening)

## Test audit (req 1, 2)
- Audited every suite. The fast, deterministic correctness tests
  (`SafeHer/server/test/*` and `SafeHer/client/src/**/*.test.ts`) are the gate;
  they need no network and no secrets.
- **No tests reference removed features** (Community Alerts, Incident Reporting,
  AI Safety Assistant) — a repo-wide scan came back clean, so nothing to delete.
- Counts now: **server 102**, **client 18**, all passing; client build clean.

## CI fix (req 3) — the real gap
The existing workflows run the heavyweight E2E/report pipelines (Selenium,
Appium, k6 load, security) but **never ran the server/client unit suites**, and
the server had **no `test` script** — so unit regressions could merge unnoticed.
- Added `"test": "node --test"` to `SafeHer/server/package.json`.
- Added **`.github/workflows/unit-tests.yml`**: two jobs (server unit, client
  unit + production build) on every push/PR. Fast, no secrets, and they **fail
  the run on any failing test** (no weakening to force green).
- The existing Selenium/Appium/load/security workflows were left intact (they
  reference valid `SafeHer/*` paths and already treat shared-runner load latency
  as informational); they need browsers/devices/k6 that the unit gate does not.

## Performance (req 4, 5)
- **gzip compression** (`compression` middleware) on all responses — the ~552 KB
  JS bundle now transfers at ~160 KB, and JSON API payloads shrink too.
- **Immutable caching** for Vite content-hashed assets
  (`Cache-Control: public, max-age=31536000, immutable`) with the app shell kept
  `no-cache`, so repeat visits skip re-downloading unchanged assets while a
  deploy is still picked up immediately. Verified live.
- Route/geocode calls already cache (TtlCache) and time out (AbortSignal) from
  Phase 2 — confirmed, no change needed.

## Regression & resilience tests (req 6, 7, 8, 10)
- **Route calculation at real Indian coordinates** (Chennai Central -> Airport,
  Bengaluru, Mumbai) in `server/test/routing.test.js` — deterministic via a
  stubbed `fetch`, asserting km/ETA conversion, `lng,lat` request ordering, and
  `[lat,lng]` turn-by-turn steps. **No live-network flakiness.**
- **External-API downtime** (req 8): OSRM HTTP error, a network throw, and an
  OSRM `NoRoute` code each **reject** — the app never fabricates a route.
- **Persistence across restarts** (req 6): a personalization document survives a
  JSON serialize/restore round-trip (what the DB mirror does) with every field
  intact; share-session serialize/deserialize round-trip already covered.

## Production configuration verification (req 9)
- New `server/src/config-check.js` (`verifyProductionConfig`) checks, at startup,
  that production has `JWT_SECRET` (critical) and `SUPABASE_URL` /
  `SUPABASE_SERVICE_ROLE_KEY` (warnings). It **never logs secret values** and
  **never aborts** — it reports readiness loudly and the app still boots on seed
  data. Wired into `index.js` startup; covered by `server/test/config.test.js`.

## Not weakened
Per the constraint, no test was loosened to pass. The only "soft" CI step is the
pre-existing k6 latency threshold on shared runners, which stays informational;
correctness assertions still gate.

## Phase 7 tests
`server/test/routing.test.js` (6), `server/test/config.test.js` (4), plus a
persistence round-trip in `personalization.test.js` (1). Server total 102.
