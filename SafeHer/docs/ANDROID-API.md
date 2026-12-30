# SafeHer API handoff for Android

Use the HTTPS service origin and the paths below. Keep tokens in device-protected storage. Never ship a Supabase server key, a mail password or an OAuth secret. The shared web code uses the same API.

## Sessions

- Read `GET /api/ready` for startup status, configured modes and a 12-character revision. A configured mode can still be unavailable during an upstream outage.
- Send JSON to `POST /api/auth/login` with email and password. Google sign-in takes a Google ID token in `credential` at `POST /api/auth/google`. It must have the configured web client audience. Complete missing personal details via `POST /api/auth/complete-profile`. A matching address alone cannot link an identity.
- Pass `Authorization: Bearer <token>` on all owner requests. Replace the token returned by `POST /api/auth/logout-all` and clear old sessions. On 401 stop background work and require sign-in. On 403 never retry with another account.
- Account deletion requires a separate intentional confirmation. `POST /api/auth/delete-account` with `{"confirmation":"DELETE"}` is for ordinary users. On confirmed success clear local data and cancel queued work. Never queue or silently retry deletion.

## Search and navigation

Use Photon for suggestions with a short debounce and cancellation. Use `GET /api/geo/search?q=...&lat=...&lng=...` only on submit and `GET /api/geo/reverse?lat=...&lng=...` after settling a pin. Keep attribution visible. Never put credentials or a person's name in map queries.

`GET /api/routes/calculate?startLat=13.08&startLng=80.21&endLat=13.09&endLng=80.22&mode=car` accepts `car`, `walk` and `two_wheeler`. Use decimal degrees and [latitude, longitude] arrays. Read `modeExact`, `routes`, `waypoints`, `steps`, `distanceKm`, `durationMin`, `dataComplete` and `safetyAvailable`. Keep the selected mode on reroute. On 503 offer explicit mode selection or retry. Show only returned routes. Suppress comparative support claims when data is incomplete. A support score cannot establish personal safety.

## Trusted contacts and emergency sharing

1. Read and create via `GET` and `POST /api/contacts`. Supply name, phone and optional relationship. Edit or remove via `PUT` or `DELETE /api/contacts/:id`. The limit is five. Honor active status and `priorityOrder` under emergency contact preferences.
2. Create via `POST /api/share` with `destination` (optional object with lat and lng), `contactIds`, `drill` and `notifyOnArrival`. On 201 retain the returned token privately. The returned `trackingUrl` is a bearer link. Never record it in analytics, logs or push payloads. Respect `expiresAt` in epoch milliseconds. Default validity is two hours.
3. Post JSON fixes to `/api/share/:token/location` with numeric lat, lng and accuracy in metres. Preserve order. Read `active`, `arrived`, `notifyOnArrival` and `drill`. Suppress all outbound communication during drills, including on arrival. Stop contributing GPS once the session ends. A 503 means the write could not be confirmed.
4. Stop via `POST /api/share/:token/stop`. On 503 retain a stop-only retry with backoff until confirmed. Do not restart sharing. A confirmed stop returns `confirmed: true`. Recipients read `GET /api/share/:token`. HTTP 404 or 410 ends polling. Do not display cached locations after a link closes.
5. A tracking link or SOS record proves no message delivery. The browser opens a draft for the user. The native bridge needs per-contact callbacks for sent, delivered, denied, failed and unknown. Keep one dispatch record per session, event type and contact. Retry only explicit failures with user intent. Avoid duplicate sends after activity or process restart.

## Device acceptance still required

Claude owns Android location permissions, foreground service lifecycle, locked-screen GPS, background restart, offline queueing, voice playback, SMS permissions and carrier receipts. Use local mocks for dispatch until the owner approves a controlled real test. Verify denial, revoked permissions, poor accuracy, process death and sign-out on a device. Recheck the production web bundle used for the APK.

Push delivery is pending a provider and a device contract. Agree on authenticated per-install registration, rotation and sign-out removal, explicit opt-in, owner checks, expiry, opaque event IDs and delivery receipts before enabling it. Never embed precise location or contact information in notifications.

## Regional routing and receipt fields

See [web navigation and live links](WEB-ROUTING.md) for coverage and limits. A non-null `regionalRouting` in readiness gives region and asOf. A successful route can include `fastest`, `shortest`, `isRecommended` and `snapMeters` on the same candidate. Options can overlap. Omit preview for complete results. With `preview=1`, a response with `scoringPending` requires a second full request before comparing support.

For a real share with active contact IDs, the creation response includes `receipts` entries with `contactId` and `code`. Append a hash and just that recipient's code to the tracking URL before including it in a private message. Keep fragments out of logs. On explicit confirmation the tracker sends JSON containing `code` to `POST /api/share/:token/acknowledge`. The owner can request `GET /api/share/:token/receipts` with a bearer token for confirmed contact IDs and timestamps. Stop polling when sharing ends. A recipient action is distinct from a carrier receipt. Never collect confirmations during practice.

## Emergency messaging status contract (future — automatic messaging is disabled)

The provider adapter is isolated and automatic messaging is **disabled**. `GET /api/messaging/config` returns `provider: "disabled"` and every other `/api/messaging/*` path is `404`. Do not build against send endpoints until the owner enables them and the contract is agreed. When enabled, the native client must render exactly these canonical per-contact statuses and **never over-claim** (see the backend `messaging/status.js`):

| Status | Meaning | Evidence |
|---|---|---|
| `not_sent` / `preparing` / `ready` | no dispatch / preparing / ready to share | local only |
| `whatsapp_opened` / `sending_unconfirmed` / `sent_by_user` | manual flow: user opened WhatsApp / pressed send | **user-asserted, not delivery** |
| `provider_accepted` | official API accepted the message | accepted ≠ delivered |
| `delivered` / `read` | provider delivery / read receipt | provider receipt only |
| `failed` | send failed | provider or user |
| `delivery_unknown` | no evidence either way | none |
| `receipt_confirmed_link` | recipient opened/confirmed the tracking link | tracking-link only (not proof of WhatsApp delivery or of identity) |

Rules the client must honor: opening WhatsApp is never "delivered"; a tracking-link confirmation is a separate signal from a WhatsApp receipt; a later out-of-order receipt must never downgrade a proven `delivered`/`read`; practice mode shows preparation states only and never contacts anyone. Consent is recipient-confirmed and revocable, and changing a contact's phone invalidates prior consent — so a "ready to message" state can revert. Provider/compliance choices (incl. India DLT and WhatsApp templates) are in [messaging providers (India)](MESSAGING-PROVIDERS-INDIA.md).

## Background location requirements (future)

For live sharing the native layer owns a foreground location service with a persistent notification, locked-screen GPS, restart/kill recovery that resumes only an **active, non-expired, non-stopped** session (confirm the token in the authenticated owner response from `GET /api/share/active`), and an offline queue that preserves fix order and stops contributing once the session ends. Request background-location permission only with a clear in-context rationale, honor revocation at runtime, and never place precise coordinates or a tracking link in a push payload or log. Emergency calling (112) must remain a direct device dial, independent of any messaging or network state.
