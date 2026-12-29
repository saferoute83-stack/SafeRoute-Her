# Transactional email — provider setup

SafeHer sends only **transactional** mail: email verification, resend
verification, password reset, and email-change confirmation. There is no
marketing mail and no third-party tracking pixels. All of it is **off by
default** — with nothing configured, the mailer is a safe no-op and the auth
endpoints keep their uniform, non-enumerating responses.

## Transport selection

Render free services block outgoing ports 25, 465 and 587. Prefer HTTPS
for transactional mail. Use a verified sender in `SMTP_FROM` for either HTTPS
provider and for production SMTP. Set the canonical HTTPS origin without a path
in `APP_BASE_URL`. Render's external URL is the fallback.

1. `MAIL_DEV_INBOX=true` captures messages locally in non-production even if
   provider keys exist. In production this setting disables sending.
2. Set `EMAIL_PROVIDER` to `resend`, `brevo` or `smtp` to select exactly one
   transport. Missing settings or an unknown provider disable it.
3. With no explicit selection, one HTTPS key takes precedence over SMTP.
   Two keys require an explicit choice. With no API key, complete SMTP
   settings select SMTP. Otherwise sending is disabled.

Check `emailEnabled` and `emailSimulated` in `/api/auth/config`.
These flags describe configuration only.

## Option 1 — Resend (recommended)

1. Create a free account at resend.com and **verify your sending domain** (add
   the DNS records Resend shows). Until a domain is verified you can only send to
   your own address.
2. Create an API key.
3. In Render → service → **Environment**, set:
   - `RESEND_API_KEY = re_…` (secret)
   - `SMTP_FROM = SafeHer Route <no-reply@yourdomain.com>` (a verified address)
   - `APP_BASE_URL = https://safeher-route.onrender.com` (used to build links)
4. Redeploy. The startup log should read
   `HTTPS email API configured (resend)`.

## Option 2 — Brevo

1. Create a free Brevo account; verify a sender/domain.
2. Create an API key (v3).
3. In Render set `BREVO_API_KEY`, `SMTP_FROM`, `APP_BASE_URL` as above. Redeploy.

## Option 3 — SMTP (only where ports are open)

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
and choose TLS settings for a provider-supported port. For STARTTLS on 2525 use `SMTP_SECURE=false`. Confirm port availability independently.

## Reliability and privacy

- HTTPS submission needs a provider message ID. SMTP needs a recipient
  acceptance. Neither confirms receipt. For ambiguous results, review provider
  records before resending.
- Resend uses one idempotency key per submission across retries. Brevo
  retries only explicit rate limits. Respect Retry-After within a total
  HTTPS budget of `MAIL_HTTP_TIMEOUT_MS` (default 10000, range 1000–15000).
  `MAIL_MAX_RETRIES` defaults to two and is capped at two.
- Keep credentials in the platform secret store. API keys travel in headers.
  Do not log recipients, message bodies, response bodies or account links.

## Turning on mandatory verification (do this LAST)

`REQUIRE_EMAIL_VERIFICATION` / `VERIFICATION_REQUIRED_AFTER` gate mandatory
verification. **Do not enable them until real delivery is confirmed** with a live
provider and an approved test to a real inbox — otherwise users can be locked
out. Existing accounts created before `VERIFICATION_REQUIRED_AFTER` are
grandfathered so they are not locked out.

## Verify without sending real mail

Locally: `MAIL_DEV_INBOX=true NODE_ENV=development` runs the whole register →
link → verify flow with the link captured in memory (`recentDevMail()`), nothing
sent. The automated suite covers provider selection, header-only key, retry and
honest-failure with a mocked `fetch` (`test/email-https-transport.test.js`) — no
network call leaves the process.
