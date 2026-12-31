# Technical privacy review

## Data flows

SafeHer handles account and profile details, bcrypt password hashes, Google identity details, trusted contacts, search and travel preferences, location fixes, share links, SOS records and notifications. Server activity logs, administrator audit records and hosting logs can also contain information about people. Confirm operator identity, support contact, applicable legal requirements, retention periods and the rights request process before publishing a privacy notice.

The browser can contact external map, geocoding and sign-in services. These requests may disclose an IP address, approximate area, coordinates or search terms. Email providers process recipient addresses and account links. Manually opening a share app can transmit the destination number, a private tracking URL and the intended message. Inform users of recipients and third parties before sharing. Avoid putting tokens, location history and contact details into analytics, support logs or notifications.

## Account and access controls

- Keep HTTPS and a strict browser policy. The backend checks authentication, ownership and roles. The Supabase service role bypasses RLS, so every private query requires application authorization. Check RLS and direct browser grants separately after a restore.
- Account links use expiring, single-use digests and token versions. The session checks invalidate earlier tokens on password reset and logout from all devices. The log hygiene test checks the console during synthetic account flows. Review proxy and provider logging separately.
- Account deletion invokes `safeher_delete_account` for the current account and its linked data. See [retention](DATA-RETENTION.md) for the separate treatment of logs, backups and older records. A restored snapshot must reflect subsequent deletions and revocations before access resumes.
- Automated messaging is disabled. No public provider callback accepts receipts. Real provider callbacks would require verified signed bytes, provider and recipient checks, consent, tested ordering and explicit activation. Opening a messaging app or viewing a tracking link gives no proof of message delivery.

## Operational checks

Run the production dependency audit in both server and client directories at release time. Check GitHub security results and investigate newly reported advisories. Treat a clean scan as a point-in-time result.

`/api/health` checks startup status. `/api/ready` also checks storage. Monitor deployment failures, readiness errors, abnormal auth failures, rate limits and backup age. Send only redacted metadata to an approved monitoring service. Follow the [backup rehearsal](BACKUP-RECOVERY.md) before relying on any recovery plan.
