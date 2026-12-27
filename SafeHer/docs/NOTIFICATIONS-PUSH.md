# Notification handoff

The current scope covers in-app notifications. Confirm per-account persistence, preferences and reconnect behaviour with controlled accounts before activating another channel. No web push subscription or external delivery was tested in this release.

## Future web push (when approved)
Consider Web Push with VAPID after a privacy and delivery review.
1. Generate a VAPID key pair; store as env vars `VAPID_PUBLIC_KEY` /
   `VAPID_PRIVATE_KEY` (private key is secret — Render env only, never git).
2. Add a `push_subscriptions` table (owner-scoped, RLS) to persist browser
   `PushSubscription` endpoints.
3. Add `POST /api/notifications/subscribe` (owner) to store a subscription and a
   server helper that sends via the `web-push` library on notification create.
4. Extend the existing recovery service worker, request permission and send the subscription
   to the subscribe endpoint. Respect the existing notification preferences.

## Mobile (FCM) — explicitly out of scope
Android push via FCM is a separate, native task owned elsewhere. Do not add FCM
or any Android-specific code to the web backend. When the native app needs push,
the same `notifications` records can drive FCM from a dedicated service.

## Owner actions required before enabling web push
- Decide to enable push (it is a product/privacy decision).
- Provide/approve VAPID keys (env vars) and apply the `push_subscriptions`
  migration in staging first.
