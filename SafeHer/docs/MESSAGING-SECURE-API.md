# Messaging integration status

The only public messaging capability is GET /api/messaging/config. It reports
automatic messaging disabled. Other messaging paths return 404. The existing
manual share controls remain available. Opening another application proves
neither sending nor delivery. No environment flag enables these new routes.

## Tested offline

Use `node --test test/messaging*.test.js` from server. The injected simulator
exercises consent, cancellation, concurrent claims, owner-scoped reads and
out-of-order delivery receipts. Only a test harness may consume the one-time
confirmation secret returned by the internal adapter. Never return it to the
sender, log it or put it in analytics. The confirmation window is 15 minutes.
A changed destination needs new consent. A unique claim blocks repeat handoff
even after uncertain failures. Provider acceptance is distinct from delivery.

## Before any real integration

1. Obtain approval for the provider, costs, data processing and migration.
   Test docs/migrations/messaging.sql on staging first. It references SafeHer
   public user and contact text IDs and denies browser roles. It has not
   been applied to production. Test persistence and deletion on staging.
2. Bind every operation to an authenticated owner, their active, unexpired
   non-practice session and their own active contact. Invalidate old grants on
   every contact change, including changes back to a previous number.
3. Deliver confirmation only to the intended recipient via a verified channel.
   Add revocation, retention limits, rate limits and recipient abuse controls.
4. Verify webhook signatures on the original bytes for that route alone.
   The capability ships: capture the raw request body on the webhook route
   only (e.g. `express.raw({ type: '*/*' })`) and call
   `secureService.ingestWebhook(null, { rawBody, signature })` with the
   `X-Hub-Signature-256` header. The provider's `verifySignature` recomputes
   HMAC-SHA256(app secret, raw bytes) and timing-safe compares; a forged,
   unsigned or tampered POST is rejected (`rejected: 'invalid_signature'`) and
   advances nothing, and the parsed payload is taken only from the signed
   bytes. See `test/messaging-webhook-signature.test.js`. Still validate
   recipient, provider identity and event ordering. Reconcile uncertain
   deliveries before allowing retries. Test cancellation during failures.
5. Review the implementation again and obtain explicit activation approval.
   Keep practice mode isolated. Never run the simulator as a production sender.
