# SafeHer Route — Release checklist (Phases 1–7)

Everything below waits on your explicit approval. Nothing here has been merged,
applied to the live database, or deployed. Order matters: **migrate → deploy**,
so the new code never hits a database that lacks the new objects (the code also
degrades gracefully if it does).

## 0. Pre-flight (already true)
- [x] Branch `claude/feature-development` pushed, 9 commits.
- [x] Server tests 102/102, client tests 18/18, client build clean.
- [x] Live Supabase security advisors: 0 findings.
- [x] No secrets committed; `security-tools/` left untracked.

## 1. Merge
- [ ] Review the branch, then merge `claude/feature-development` → `main`.
  (I have not opened a PR — tell me if you'd like one.)

## 2. Apply the additive DB migration (safe / idempotent)
- [ ] Run `SafeHer/docs/migrations/phase-3-4-5-additive.sql` against the live
      Supabase project (SQL editor or psql). It only adds:
  - `users.token_version`, `users.email_verified` (Phase 4)
  - table `share_sessions` (Phase 3)
  - table `user_personalization` (Phase 5)
  It drops nothing and preserves all existing rows; re-runnable.
- [ ] Confirm with the verify queries at the bottom of that file.

## 3. Deploy to Render
- [ ] Trigger a deploy of the backend service (auto-deploy has been unreliable —
      may need a manual deploy).
- [ ] After boot, check the logs for `[SafeHer Config]` — it reports whether
      `JWT_SECRET` / Supabase vars are set (it never prints values).
- [ ] Hit `/api/health` (200) and, as an admin, `/api/admin/health` — the
      `database` block should show `reachable: true` once the migration is in.

## 4. Environment variables (Render → service → Environment)
Required / recommended:
- [ ] `JWT_SECRET` — **critical**; a stable strong secret (not the per-boot
      random fallback, which logs everyone out on each restart).
- [ ] `SUPABASE_URL` — the project URL.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` — service-role key (needed to read/write
      behind RLS; the anon key cannot). **Never expose this to the frontend.**
- [ ] `NODE_ENV=production`.

Optional — turn on transactional email (Phase 4). Until set, reset/verify/
email-change endpoints are safe no-ops and never claim a message was sent:
- [ ] `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`
- [ ] `SMTP_FROM` (e.g. `SafeHer Route <no-reply@yourdomain>`) — must be a sender
      address the SMTP provider has **verified**, or sends are rejected. (On a free
      Brevo account the verified sender is the email you signed up with.)
- [ ] `APP_BASE_URL` (e.g. `https://safeher-route.onrender.com`) — used to build
      the links inside emails.

> **⚠️ Render's free / individual instance tiers block outbound SMTP on ports 25,
> 465 and 587** (platform-level network block). Using one of those produces
> `[Mailer] Send failed: Connection timeout` in the logs even though the host,
> credentials and sender are all correct. Production works around this with Brevo's
> alternate relay port: set `SMTP_PORT=2525` and `SMTP_SECURE=false` (STARTTLS) —
> port 2525 is not on Render's blocked list and delivers reliably. If 2525 is ever
> blocked too, switch the mailer to Brevo's **HTTPS API** (port 443), which no SMTP
> port filtering can touch.

Already-supported optional overrides (leave unset to use the free defaults):
`OSRM_URL`, `OSRM_WALK_URL`, `NOMINATIM_URL`, `GOOGLE_CLIENT_ID`,
`CORS_ORIGIN`, `OSM_USER_AGENT`.

## 5. Post-deploy smoke test
- [ ] Register → login → create a saved route / favourite (Phase 5 persists).
- [ ] Start a live share, refresh the tracker link (Phase 3 survives restart).
- [ ] Suspend a test user as admin → their session is rejected immediately.
- [ ] If SMTP is on: trigger a password reset and confirm the email arrives.

## Rollback
- Code: redeploy the previous commit on `main`.
- Database: the migration is additive, so nothing needs undoing; the new tables
  can simply sit unused if you roll the code back.
