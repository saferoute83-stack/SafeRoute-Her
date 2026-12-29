# Transactional email — provider setup

SafeHer sends only **transactional** mail: email verification, resend
verification, password reset, and email-change confirmation. There is no
marketing mail and no third-party tracking pixels. All of it is **off by
default** — with nothing configured, the mailer is a safe no-op and the auth
endpoints keep their uniform, non-enumerating responses.

## Why an HTTPS email API (not SMTP) on Render

**Render's free tier blocks outbound SMTP ports (25, 465, 587).** The classic
`SMTP_*` + nodemailer path therefore cannot deliver from a free Render service.
The mailer supports an **HTTPS email API** transport for this reason; it is the
recommended option in production.

## Transport selection (automatic)

`server/src/mailer.js` picks a transport at startup in this order:

1. Explicit `EMAIL_PROVIDER` (`resend` | `brevo` | `smtp`) **if its key is set**.
2. Otherwise `RESEND_API_KEY` → Resend, else `BREVO_API_KEY` → Brevo
   (HTTPS APIs are preferred over SMTP because of the port block).
3. Otherwise full `SMTP_*` → SMTP (works on hosts that allow SMTP ports).
4. Otherwise `MAIL_DEV_INBOX=true` in non-production → **simulated inbox**
   (links captured in memory for tests; nothing is sent; links are never logged).
5. Otherwise **no transport** (safe no-op).

The active transport is logged once at startup and reported (name withheld) via
`/api/auth/config` as `emailEnabled` + `emailSimulated`.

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
(+ optional `SMTP_SECURE=true`). Not usable on Render free tier.

## Reliability & privacy built in

- **Retry:** transient failures (HTTP 429/5xx for the API path; 4xx SMTP replies
  and known connection errors for SMTP) are retried a bounded number of times
  (`MAIL_MAX_RETRIES`, default 2). A permanent 4xx (API) / 5xx (SMTP) is an
  honest failure — never reported as sent.
- **No secrets or PII in logs:** the API key travels in a request **header only**
  (never the URL), and logs record only the provider name + HTTP status, with the
  recipient masked. Reset/verify **links and tokens are never logged.**
- **HTTPS timeout:** `MAIL_HTTP_TIMEOUT_MS` (default 10 000 ms).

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
