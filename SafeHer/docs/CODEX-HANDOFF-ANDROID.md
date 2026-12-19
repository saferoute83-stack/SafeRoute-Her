# Codex handoff — Android (what the backend needs, and what must NOT change)

Short, actionable list of the **only** backend-side items the Android app (branch
`claude/android-apk`, PR #3) depends on. Full context is in
`ANDROID-INTEGRATION-FOR-CODEX.md`; this is the do-list.

## ✅ Do NOT change (the Android app already reuses these as-is)

The app is the same React build in a Capacitor WebView. These APIs are consumed
unchanged — please don't alter their shapes:
- `POST /api/auth/google` — native Google Sign-In posts an ID token whose
  audience is the existing web `GOOGLE_CLIENT_ID`. No change needed.
- `GET /api/auth/config`, `POST /api/auth/login|register|forgot-password|reset-password|verify-email|confirm-email-change`.
- The live-share / location pipeline (`startShare`, `updateShareLocation`, …) —
  background location funnels into it exactly like the foreground web path.
- SOS stays client-side (direct SIM SMS / WhatsApp); no server send.

No Supabase, Render, or env changes are required for any shipped Android phase.

## 1. REQUIRED — host the App Links file (unblocks email deep links on device)

Serve the repo file `docs/assetlinks.json` at exactly:

```
https://safeher-route.onrender.com/.well-known/assetlinks.json
```

- `Content-Type: application/json`, HTTPS, **no redirect**.
- It currently lists the CI **debug** keystore SHA-256 (so debug APKs verify). Add
  more entries to `sha256_cert_fingerprints` for the release key and — once Google
  Play App Signing is on — the SHA-256 Play Console shows (App integrity → App
  signing). Multiple fingerprints are allowed.
- Verify after deploy:
  `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://safeher-route.onrender.com&relation=delegate_permission/common.handle_all_urls`

Until this is live, reset/verify links simply open the website (current behaviour) —
nothing breaks, but they won't open in the app.

## 2. OPTIONAL — push notifications (only if push is in scope)

Local notifications (arrival / check-in) are already done client-side and need no
backend. **Push** would need:
- an FCM project + `google-services.json` for `org.safeher.route`,
- a backend endpoint to register/store device tokens (owner-scoped), and
- a send path (e.g. on announcements / safety events).

Flag if wanted and we'll align on the token-registration contract; the app side
(FCM plugin + token hook) is a small addition then.

## 3. Nice-to-have — at-rest auth-token encryption (shared web + app)

The JWT lives in `localStorage` (now excluded from Android backup). Full at-rest
encryption would need a secure-storage plugin and an **async** refactor of
`client/src/services/api.ts` token read/write — shared web code, so let's
coordinate before changing it.

---
Questions: see `ANDROID-INTEGRATION-FOR-CODEX.md` (per-feature detail) and
`ANDROID-DELIVERABLES.md` (status, blockers, Play checklist).
