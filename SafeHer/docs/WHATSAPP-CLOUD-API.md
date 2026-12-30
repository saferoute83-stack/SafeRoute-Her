# WhatsApp Cloud API integration status

The only released endpoint is `GET /api/messaging/config`. It reports
`provider: "disabled"` and `realMessagingEnabled: false`. All other messaging
paths return 404. Changing an environment variable cannot expose a send path.

## Internal code and evidence

- `server/src/messaging/secure.js` resolves contacts and templates on the
  server, checks confirmed consent against the current phone, and claims a
  unique message per owner, session, recipient and kind. Practice skips sending.
- `store.js` supports isolated memory tests and a proposed database schema.
  See [migration rehearsal](migrations/README-messaging-deploy.md).
- `whatsappCloudProvider.js` requires the explicit provider selection, enable
  flag and credentials. The unit tests replace HTTP with synthetic responses.
  The simulation in `index.js` is unsuitable for production persistence.
- A response with a provider message ID establishes acceptance. Only authentic
  delivery and read receipts can establish those later states. A manual
  handoff, user assertion or tracking-link acknowledgement is separate.
- Timeouts, server errors and inconclusive acceptance responses leave delivery
  unknown. The adapter avoids replaying the POST. Never assume an external
  provider will deduplicate the request.

## Work before activation

Review [provider eligibility and costs](MESSAGING-PROVIDERS-INDIA.md).
Obtain owner approval for each of database changes, provider setup and live
testing. Confirm an approved sender, active API version and permitted templates.
Keep all provider settings in a secret manager. Never send the recipient
confirmation token back to the initiating account through an HTTP endpoint.

Any future API must authenticate the owner, bind each send to an active
authorized session and recipient, enforce limits, handle cancellation and
verify provider signatures on raw webhook bytes before parsing receipts.
Design the receipt reconciliation and retention policy before rollout. Test
out-of-order callbacks, duplicate requests, revoked consent and partial
outages using fixtures. Keep manual sharing and direct emergency calling
available independently.
