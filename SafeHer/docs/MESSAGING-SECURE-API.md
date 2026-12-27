# Secure messaging API (Task 4) — integration notes for Codex

This replaces the quarantined `/api/messaging` surface with a secure,
owner-scoped implementation. **It stays config-only (every other path 404s) by
default**, exactly as quarantined, and only mounts the full surface when
`MESSAGING_API_ENABLED=true`. Automatic/real sending is still separately gated
(`MESSAGING_PROVIDER=whatsapp_cloud` + `WHATSAPP_ENABLED=true` + credentials), so
turning the API on does **not** send real messages — it uses the simulated
provider until the real provider is enabled and approved.

## Why it was quarantined, and what changed
Codex's note: *"Do not expose in-memory session state or accept browser-supplied
recipients. Before enabling, bind each request to a persisted owner, contact and
consent."* All addressed:

| Concern | Resolution |
| --- | --- |
| In-memory, un-scoped records | Persisted, **owner-scoped** (`store.js`, `message_*` tables); every read/write filtered by `user_id` |
| Cross-user access | Owner-scoped reads only; verified live (user B cannot see user A's records) |
| Browser-supplied recipient | Recipient phone resolved **server-side** from the owner's trusted contacts; browser sends only `contactId` |
| Arbitrary template | Template chosen server-side from `kind` (`emergency`/`arrival`) |
| No consent | **Recipient-confirmed** consent (one-time token the recipient confirms); single-use |
| Duplicate across restarts | Persistent `idempotency_key` (unique) de-dup |
| Unverified webhook | HMAC over raw bytes; app secret mandatory when real provider enabled |
| Late failure downgrades delivered | `_advance` refuses to downgrade `delivered`/`read` |

## Enabling (owner/Codex)
1. Apply `docs/migrations/messaging.sql` (isolated/staging first) → creates
   `message_consent`, `message_deliveries` with RLS + indexes.
2. Set `MESSAGING_API_ENABLED=true` to mount the secure endpoints (still
   simulated until the real provider is enabled).
3. Only after approval + Meta setup: `MESSAGING_PROVIDER=whatsapp_cloud`,
   `WHATSAPP_ENABLED=true`, credentials (`docs/WHATSAPP-CLOUD-API.md`).

## Endpoints (when `MESSAGING_API_ENABLED=true`)
| Method & path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/messaging/config` | public | capabilities only |
| `GET /api/messaging/webhook` | public | Meta hub.* verify |
| `POST /api/messaging/webhook` | HMAC | delivery/read/failed receipts |
| `POST /api/messaging/consent/request` | owner | `{contactId}` → one-time `confirmToken` to deliver to the recipient |
| `POST /api/messaging/consent/confirm` | public | `{token}` → recipient grants consent (single-use) |
| `POST /api/messaging/consent/revoke` | owner | `{contactId}` |
| `POST /api/messaging/send` | owner | `{sessionId, contactId, kind?, practice?}` — **no `to`, no template** |
| `GET /api/messaging/session/:id/status` | owner | caller's own records only |
| `POST /api/messaging/cancel` | owner | `{sessionId}` stop further sends |
| `GET /api/messaging/failures` | owner | caller's failed records |

## Statuses (honest)
`not_sent · preparing · ready · provider_accepted · delivered · read · failed`.
Each row carries an `evidence` tag. Manual `wa.me` sharing is unchanged and never
claims delivery; this provider path is additive and optional.

## UI wiring (unchanged from before — still Codex's call)
Add `provider_accepted`/`delivered`/`read` badges to `DeliveryStatus.tsx`, gate
the automatic path on `config.realMessagingEnabled` (keep manual when false),
collect consent via `consent/request` + recipient `consent/confirm`, poll
`session/:id/status`. Never upgrade a badge beyond what the API reports.
