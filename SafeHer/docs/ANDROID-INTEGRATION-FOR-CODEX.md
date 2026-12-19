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

## 2. Phase 2 — native Google Sign-In  ✅ WIRED (no backend change)

Google **blocks OAuth in embedded WebViews**, so the web GSI button fails inside
the packaged app. Native Google Sign-In is now wired:

- Plugin: `@codetrix-studio/capacitor-google-auth` (free) in `mobile/`.
- Bridge `mobile/native/native-google-auth-bridge.js` → `window.SafeHerGoogleAuth`
  (packaged app only; never shipped to the website).
- `client/src/services/nativeGoogleAuth.ts` — typed wrapper (no-op on web).
- `AuthScreen.tsx`: when `isNativeAndroid()` it renders a native "Continue with
  Google" button that runs the native sign-in, gets an **ID token**, and POSTs it
  to the **same** `POST /api/auth/google` the web uses. The web keeps the GSI
  button. `App.tsx endSession()` also calls the native sign-out on logout/expiry.

**Why no backend change:** the native sign-in requests the ID token with the
server's **web** client id (`GOOGLE_CLIENT_ID`, returned by `/api/auth/config`)
as the `serverClientId`, passed at runtime. The resulting token's `aud` therefore
equals `GOOGLE_CLIENT_ID`, which `server/src/google-auth.js` already verifies. So
`/api/auth/google` accepts the native token unchanged.

**One config step the app owner must do in Google Cloud Console** (not code, and
not pasted in chat):
1. In the **same** Google Cloud project as the existing web OAuth client, create
   an **OAuth client → Android**.
2. Package name: `org.safeher.route`.
3. SHA-1 certificate fingerprint of the signing key:
   - Debug APK: the debug keystore SHA-1
     (`keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android`).
   - Release AAB/APK: the SHA-1 of the upload/release keystore (Phase 8).
4. Keep `GOOGLE_CLIENT_ID` (web client id) set on the backend — unchanged.

No Android client / wrong SHA-1 ⇒ Google refuses to mint the token and the native
button fails; email/password remains the fallback. Build-verified: APK contains
the plugin + `com.google.android.gms.auth.api.signin.*`; the handshake itself
needs a device + the Console step (not verifiable in this container).

---

## 3. Phase 2 — email deep links (App Links)  ✅ APP SIDE WIRED · ⬅ needs 1 backend file

Password-reset / verify / confirm-email-change emails link to the backend host
(`/reset-password?token=…`, `/verify-email?token=…`, `/confirm-email-change?token=…`).
The app side is now wired so those links open **in the app**:

- Manifest: an App Links `intent-filter` (`autoVerify="true"`, `https`,
  host `safeher-route.onrender.com`, the three paths) is injected by
  `patch-android.mjs` (override the host with `DEEPLINK_HOST` at build time).
- `mobile/native/native-deeplink-bridge.js` catches the opened URL via
  `@capacitor/app` (`getLaunchUrl` cold start, `appUrlOpen` warm) and publishes
  `{ path, token }`; `client/src/main.tsx` renders `EmailAction` from it. No-op /
  unchanged on the web.

**The one backend item for Codex** — serve the Digital Asset Links file so Android
verifies the app owns the host:

- Path (exactly): `https://safeher-route.onrender.com/.well-known/assetlinks.json`
- Content: `docs/assetlinks.json` in this repo (ready to copy). It must be served
  with `Content-Type: application/json`, over HTTPS, with **no** redirect.
- The fingerprint already in that file is **this build pipeline's debug keystore**
  SHA-256, so deep links work with the debug APKs Claude ships from here. Add more
  entries to the `sha256_cert_fingerprints` array for:
  - your own debug keystore if you rebuild elsewhere
    (`keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android`),
  - the **release** signing key (Phase 8), and
  - if using Google Play App Signing, the SHA-256 Play Console shows for the app.

Until `assetlinks.json` is deployed and verified, the links **fall back to the
website** (unchanged behaviour) — nothing breaks. After deploying, verify with:
`https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://safeher-route.onrender.com&relation=delegate_permission/common.handle_all_urls`.

Build-verified: merged APK manifest carries the App Links filter (autoVerify, all
3 paths); bridge injected. On-device verification needs the deployed file + a
device (not possible in this container).

---

## 4. Phase 6 — push notifications (needs backend + FCM)
Local notifications (arrival / check-in) can be done entirely in `mobile/`.
**Push** needs an FCM project + a backend endpoint to store device tokens and
send messages — a Codex-coordinated backend change. Flag if in scope.

---

### What Codex should NOT need to change
Nothing on the website changes for any of the above. The bridges are additive and
native-gated; the web build never includes `native-*.js`. No backend API changes
are required for Phase 3 (reuses the existing share/location pipeline) or Phase 2
Google Sign-In (reuses `POST /api/auth/google`; the native token's audience is the
existing web `GOOGLE_CLIENT_ID`). The only Google Sign-In action is a Console
config step (an Android OAuth client with the signing SHA-1), done by the owner.
