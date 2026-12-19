# Android ↔ client integration points (for Codex)

The Android app is the same React build inside Capacitor. All native capability
is added **inside `mobile/`** and exposed on `window`, so the **website is
unchanged** and these hooks are **no-ops on web**. The items below are the small,
clearly-scoped `client/` changes that only Claude-and-Codex coordination should
land, because they touch shared files. Each is guarded so it changes **nothing**
on the website.

Use the existing helper to gate every hook:
```ts
import { isNativeAndroid } from './services/nativeSms'; // already in the repo
```

---

## 1. Phase 3 — background / screen-locked location  ✅ WIRED (live share)

**Status:** the live-share hook is now implemented (native-gated, no web impact):
`client/src/services/nativeBgGeo.ts` (new typed bridge) + `SOSCenter.tsx`
`startWatching()` now also runs the background watcher, feeding the **same**
throttled `push()` → `api.updateShareLocation`, and stops it in `cancelPush()`
(so every stop path — stop button, arrival, unmount, errors — removes the
service + notification). Website build + 18/18 client tests stay green; APK
build-verified. Navigation is intentionally **not** wired (see note at the end of
this section). The rest of this section documents the design for reference.


**What's already done (in `mobile/`, build-verified):** the app bundles
`@capacitor-community/background-geolocation`, declares a **location foreground
service** + the required permissions, and ships a bridge that the website never
sees:

```
window.SafeHerBgGeo.isAvailable(): boolean
window.SafeHerBgGeo.isTracking(): boolean
await window.SafeHerBgGeo.start({ reason: 'share' | 'navigation', onLocation, onError })
await window.SafeHerBgGeo.stop()
```
`onLocation({ latitude, longitude, accuracy, speed, bearing, time })` fires for
every real GPS fix, **including when the screen is locked / app backgrounded**,
with a persistent notification the user can see. It reports only the device's
real position and stops (service + notification removed) the instant `stop()` is
called.

**Why a client hook is required:** only the app knows *when* a journey / live
share is active. The WebView's `navigator.geolocation.watchPosition` (used today)
is paused by Android when backgrounded, so without this, live sharing silently
freezes when the phone locks.

### Where to call it — live location share (`client/src/screens/SOSCenter.tsx`)
Today sharing starts around the `watchPosition` call (~line 250) + `api.startShare`
(~line 284), and stops at `clearWatch` (~line 182) + `api.stopShare` (~line 469).
Add, **in addition** to the existing web `watchPosition` (keep it — it's the
foreground/web path):

```ts
// when a share STARTS (after api.startShare succeeds):
if (isNativeAndroid() && window.SafeHerBgGeo?.isAvailable()) {
  await window.SafeHerBgGeo.start({
    reason: 'share',
    onLocation: (loc) => {
      // reuse the SAME pipeline the watchPosition handler uses to push a fix,
      // e.g. the existing socket emit / POST that updates the share:
      pushLiveLocation({ lat: loc.latitude, lng: loc.longitude, accuracy: loc.accuracy, ts: loc.time });
    },
    onError: (e) => { /* surface "location permission needed" in the existing UI */ },
  });
}

// when the share STOPS (alongside clearWatch + api.stopShare):
if (isNativeAndroid()) { await window.SafeHerBgGeo?.stop(); }
```

### Navigation — intentionally NOT wired (by design)
`LiveNavigation` / `useNavigation` use location purely for **local** turn-by-turn
guidance and push nothing to the server, and a WebView's JS is paused when
backgrounded, so a background foreground-service there would show a persistent
notification with no real consumer and still couldn't run guidance off-screen.
If a user wants their position tracked during a journey, **live sharing** (wired
above) is the honest path and now works with the screen locked. If true native
background navigation is wanted later, it needs a native nav/TTS layer — a larger,
separate effort to scope with you.

**Honesty rule preserved:** start only on an explicit user action (share /
navigate), stop on end, permission withdrawal, or logout. Never start it silently.

---

## 2. Phase 2 — native Google Sign-In  ⬅ needs Codex + a plugin

`AuthScreen.tsx` loads Google Identity Services from
`https://accounts.google.com/gsi/client`. Google **blocks OAuth in embedded
WebViews**, so the GSI button fails inside the packaged app. To fix:

- Add a native Google-Auth Capacitor plugin (e.g. the community
  `@codetrix-studio/capacitor-google-auth`, free) in `mobile/` — Claude can wire
  the native side.
- In `AuthScreen.tsx`, when `isNativeAndroid()`, call the native plugin to get an
  **ID token** and POST it to the **same** `/api/auth/google` endpoint the web
  flow already uses (no backend change). Keep the GSI button for web.
- Needs the Android OAuth client ID (SHA-1 of the signing key) added in Google
  Cloud — a config step, not code.

Until then, email/password login is the working path in the app.

---

## 3. Phase 2 — email deep links (optional polish)
Password-reset / verify emails link to the website. To open them in the app,
add an `intent-filter` (App Links) + `assetlinks.json` on the backend host.
Claude can add the manifest side in `mobile/`; the `.well-known/assetlinks.json`
is a backend/Render item for Codex. Low priority — links currently work via the
website.

---

## 4. Phase 6 — push notifications (needs backend + FCM)
Local notifications (arrival / check-in) can be done entirely in `mobile/`.
**Push** needs an FCM project + a backend endpoint to store device tokens and
send messages — a Codex-coordinated backend change. Flag if in scope.

---

### What Codex should NOT need to change
Nothing on the website changes for any of the above. The bridges are additive and
native-gated; the web build never includes `native-*.js`. No backend API changes
are required for Phase 3 (it reuses the existing share/location pipeline).
