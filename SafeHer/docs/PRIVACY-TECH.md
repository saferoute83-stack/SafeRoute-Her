# Privacy — technical requirements & dependency posture (Phase 6)

How SafeHer's backend protects personal data, and the technical controls a
privacy policy can point to. This is an engineering reference, not legal advice.
Data-lifetime details live in `DATA-RETENTION.md`; backup handling in
`BACKUP-RECOVERY.md`.

## Personal data handled
- **Account:** name, email, date of birth, gender, optional phone; password as a
  bcrypt hash only (never stored or returned in plaintext).
- **Trusted contacts:** name and phone (max 5), owned by one account.
- **Location:** live-share fixes + a capped history, only while a share is active.
- **Safety:** SOS events; emergency/arrival messaging records (feature disabled).
- **Preferences:** saved routes, recent searches, home/work, notification prefs.

## Technical controls
- **Transport:** HTTPS only in production; `trust proxy` set so client IPs and
  secure cookies are correct behind Render.
- **AuthN/Z:** JWT bearer per request; `token_version` lets "log out of all
  devices" and password reset invalidate every prior session. New registrations
  are always role `user`; `super_admin` is seed-only. Admin/privileged routes
  re-check role server-side.
- **Account isolation:** every query is scoped to the owning `user_id`. Supabase
  **RLS is enabled on every table** with a service-role-only policy
  (`USING(false)`); the browser never holds a database identity — only the
  backend's service-role key (which bypasses RLS) reads/writes. `anon` /
  `authenticated` have no table grants (verified by the restore rehearsals).
- **Secrets at rest:** auth links (verify/reset/email-change) are stored as a
  **sha256 digest only**, with expiry + a token version, single-use on consume.
  Backups are encrypted (see BACKUP-RECOVERY.md).
- **Log hygiene:** passwords, raw tokens, digests, JWTs and tracking links are
  never logged; a regression test (`server/test/log-hygiene.test.js`) enforces
  this. Tracking URLs are kept out of analytics and push payloads.
- **Input validation & errors:** request bodies are validated; auth responses are
  uniform so they never reveal whether an account exists; rate limiting guards
  auth, reset and sharing endpoints.
- **Messaging integrity:** automatic messaging is disabled; when enabled, webhook
  bodies are HMAC-verified over raw bytes, and "delivered"/"read" require provider
  evidence (opening WhatsApp or a tracking-link acknowledgement is never
  "delivered"). See MESSAGING-SECURE-API.md.
- **Third parties:** maps/search use OSM services; no advertising or analytics
  trackers are embedded. The user's email and other personal details are never
  placed in third-party request URLs, headers or payloads.

## Data subject operations
- **Access/portability:** account + contacts + preferences are owner-scoped and
  retrievable through the authenticated API.
- **Deletion:** `POST /api/auth/delete-account` with explicit `DELETE`
  confirmation runs `safeher_delete_account`, a one-transaction cascade across
  all owned tables (profiles, contacts, shares, personalization, notifications,
  SOS, account links, messaging). Verified on a restored copy — no residue.
- **Consent (messaging):** recipient-confirmed, revocable; a contact phone change
  invalidates prior consent.

## Dependency posture
Standard defensive auditing (no intrusive testing against production):
- `npm audit` — **server: 0 vulnerabilities; client: 0 vulnerabilities** (this
  branch, production dependency tree). Re-run before each release:
  `cd server && npm audit` / `cd client && npm audit`.
- `tests/` and `load-tests/` hold dev-only tooling (Selenium, Mocha, k6 helpers)
  not shipped to production; audit them when their registry is reachable.
- A CI job (`security-review` / SAST + dependencies) runs on every push and PR.
- Keep dependencies lean; prefer platform/stdlib (e.g. Node `crypto`, `fetch`)
  over new packages. Review transitive additions on each lockfile change.

## Health & monitoring requirements
- `GET /api/ready` reports configured modes and a build revision; a configured
  mode can still be degraded during an upstream outage.
- A real database health probe backs the health/metrics endpoints (no fabricated
  "healthy"). Alert on: DB probe failures, auth error-rate spikes, reset/share
  rate-limit saturation, and backup job success (see BACKUP-RECOVERY.md).
