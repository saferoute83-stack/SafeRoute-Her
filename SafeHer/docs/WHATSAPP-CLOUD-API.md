# WhatsApp Business Cloud API — integration guide

Status: **implemented, DISABLED BY DEFAULT.** The server ships with a simulated
messaging provider and a self-contained `/api/messaging` router. The official
WhatsApp Business Cloud API path is fully wired but sends nothing until it is
explicitly configured **and** enabled, and the owner approves. The existing
manual WhatsApp (`wa.me`) sharing in the SOS screen is **never** removed — it is
always the fallback.

> ⚠️ **Paid service.** Real WhatsApp messaging bills through Meta. Do not enable
> it in production without owner approval. Nothing here sends a real or test
> message by default; practice mode can never send.

---

## 1. What is built (server-side, additive)

New files (no shared SOS files were modified):

| File | Purpose |
| --- | --- |
| `server/src/messaging/status.js` | Canonical statuses + honest WhatsApp→status mapping + no-regress ordering |
| `server/src/messaging/simulatedProvider.js` | Default provider — tracks everything, sends nothing |
| `server/src/messaging/whatsappCloudProvider.js` | Real Meta Graph provider, gated OFF by default |
| `server/src/messaging/index.js` | Service: consent, dedup, delivery tracking, retry, cancellation, failure report |
| `server/src/routes/messaging.js` | `/api/messaging` routes (webhook + consent + send + status) |
| `server/test/messaging.test.js` | 12 unit tests (all simulated) |

`server/src/index.js` adds one mount line (`/api/messaging`) and captures the
raw request body so the webhook can verify Meta's HMAC signature.

## 2. Status model (honest by design)

Only a status with real evidence is ever set.

| Status | Evidence | Meaning |
| --- | --- | --- |
| `not_sent` | none | nothing attempted |
| `preparing` / `ready` | local | message built / ready to share |
| `whatsapp_opened` | user-asserted | user confirmed WhatsApp opened (manual flow) |
| `sending_unconfirmed` / `sent_by_user` | user-asserted | manual flow; **delivery unknown** |
| `provider_accepted` | provider | official API accepted it — **not delivered** |
| `delivered` | provider receipt | WhatsApp delivered it |
| `read` | provider receipt | recipient read it |
| `failed` | provider/user | send failed |
| `delivery_unknown` | none | no delivery signal |
| `receipt_confirmed_link` | tracking link | recipient confirmed via the tracking link (independent of WhatsApp delivery) |

**Two rules the code enforces:**
- Opening WhatsApp is **not** delivery → stays `*_unconfirmed`.
- A tracking-link receipt is **not** WhatsApp delivery → `receipt_confirmed_link`
  is a separate signal from `delivered`/`read`.
- `delivered`/`read` come **only** from a provider webhook; a late/out-of-order
  callback can never downgrade a higher status.

## 3. Enabling the real provider (owner actions)

1. **Meta Business**: create/verify a Meta Business account; add the WhatsApp
   product; complete business verification.
2. **Phone number**: register a WhatsApp sender number; note its
   **Phone Number ID**.
3. **System user token**: create a long-lived **access token** with
   `whatsapp_business_messaging` + `whatsapp_business_management`.
4. **App secret**: copy the App Secret (used to verify webhook HMAC).
5. **Message templates**: submit and get **approval** for the emergency and
   arrival templates (utility/alert category). Template names must match
   `WHATSAPP_EMERGENCY_TEMPLATE` / `WHATSAPP_ARRIVAL_TEMPLATE`.
6. **Webhook**: in the Meta app, set the callback URL to
   `https://<backend>/api/messaging/webhook`, the verify token to
   `MESSAGING_WEBHOOK_VERIFY_TOKEN`, and subscribe to `messages` (statuses).
7. **Env (Render)**: set `MESSAGING_PROVIDER=whatsapp_cloud`,
   `WHATSAPP_ENABLED=true`, and the credential vars from `.env.example`.
   Keep all secrets in Render env vars — never in git.

Until step 7 is complete, `/api/messaging/send` uses the simulated provider and
`realMessagingEnabled` is `false`.

### Pricing (verify current Meta rates before enabling)
WhatsApp bills per-conversation by category and country; utility/alert templates
and the free-tier allowance change over time. Confirm live pricing in the Meta
WhatsApp Manager before enabling. This is why the switch is owner-gated.

## 4. API surface

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/messaging/config` | public | `{provider, realMessagingEnabled, manualFallbackAlwaysAvailable, consentRequired}` |
| `GET /api/messaging/webhook` | public | Meta hub.* verification handshake |
| `POST /api/messaging/webhook` | signature | delivery/read/failed receipts (HMAC-verified) |
| `POST /api/messaging/consent` | owner | `{contactId, granted}` — consent is required to message a contact |
| `POST /api/messaging/send` | owner | `{sessionId, contactId, to, kind?, practice?, params?}` |
| `GET /api/messaging/session/:id/status` | owner | per-contact statuses |
| `POST /api/messaging/cancel` | owner | stop further sends/retries for a session |
| `GET /api/messaging/failures` | owner | delivery-failure report |

Safety guarantees in `send`: practice mode never calls the provider; consent is
required; duplicate `(session, contact, kind)` is de-duplicated by idempotency
key; transient failures retry with the same key; a disabled real provider
returns `{disabled:true}` and sends nothing.

## 5. Integration notes for Codex (UI wiring — not done here)

The client SOS UI (`SOSCenter.tsx`, `DeliveryStatus.tsx`) and `share.js`/`sos.js`
were intentionally **not** modified (shared SOS surfaces). To surface the
provider path later, Codex can:

1. Add the three provider states to `DeliveryStatus.tsx`:
   `provider_accepted` → "Provider accepted · not delivered yet",
   `delivered` → "Delivered", `read` → "Read".
2. Gate the automatic path on `GET /api/messaging/config.realMessagingEnabled`;
   when `false`, keep today's manual `wa.me` flow unchanged.
3. Collect per-contact consent via `POST /api/messaging/consent` before offering
   automatic send.
4. Poll `GET /api/messaging/session/:id/status` (or push via socket) to update
   the badges; never upgrade a badge beyond what the API reports.

## 6. Persistence (follow-up)

The current service keeps consent/tracking **in memory** (adequate for the
simulated default and single-instance runs). Before production multi-instance
use, back `consent` and message tracking with Supabase tables (suggested:
`message_consent`, `message_deliveries`) so statuses survive restarts and scale
horizontally. This is listed as a Supabase requirement in the PR report.
