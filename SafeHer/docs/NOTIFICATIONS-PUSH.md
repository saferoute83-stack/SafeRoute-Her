# Push notifications — preparation notes (Task 9)

**Status: not implemented (by design).** In-app notifications already work and
persist (read/unread) in the `notifications` table, owner-scoped with RLS, and
sync after login/reconnect. This document prepares a FUTURE push channel; it adds
no Android-specific code here (web scope only).

## Current state (verified)
- `GET/POST /api/notifications` (authenticated, owner-scoped) with read/unread
  state persisted in Supabase (`notifications`, RLS enabled, hydrated on start).
- Notification preferences respected server-side; delivered over Socket.IO to the
  logged-in session and reloaded on reconnect.

## Future web push (when approved)
Recommended: **Web Push (VAPID)** for the website — free, no Android/native code.
1. Generate a VAPID key pair; store as env vars `VAPID_PUBLIC_KEY` /
   `VAPID_PRIVATE_KEY` (private key is secret — Render env only, never git).
2. Add a `push_subscriptions` table (owner-scoped, RLS) to persist browser
   `PushSubscription` endpoints.
3. Add `POST /api/notifications/subscribe` (owner) to store a subscription and a
   server helper that sends via the `web-push` library on notification create.
4. Client: register a service worker, request permission, send the subscription
   to the subscribe endpoint. Respect the existing notification preferences.

## Mobile (FCM) — explicitly out of scope
Android push via FCM is a separate, native task owned elsewhere. Do not add FCM
or any Android-specific code to the web backend. When the native app needs push,
the same `notifications` records can drive FCM from a dedicated service.

## Owner actions required before enabling web push
- Decide to enable push (it is a product/privacy decision).
- Provide/approve VAPID keys (env vars) and apply the `push_subscriptions`
  migration in staging first.
