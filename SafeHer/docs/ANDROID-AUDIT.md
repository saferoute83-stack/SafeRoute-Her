# SafeHer Route — Android Audit Report

Branch: `claude/android-apk` (based on `main` @ `f03e4a6`)
Scope: Android APK / mobile-specific features only. Backend, Supabase, Render,
web UI and routing services are owned by Codex and are **not** modified here.

This report is **evidence-based from reading the repository source**. Where a
claim could only be proven on a real device or a build, it is labelled as such.
Nothing below is marked "verified" unless it was actually executed here.

---

## 1. What the "Android app" actually is today

It is a **Capacitor 6 wrapper** that loads the **same React build** (`client/dist`)
the website uses, inside an Android WebView. There is **no separate native UI** —
web and Android share one codebase. This is a sound architecture and matches the
brief ("use the latest finalized UI from main").

Key facts (from `mobile/`):

| Item | Value |
|---|---|
| App ID | `org.safeher.route` |
| App name | `SafeHer Route` |
| Capacitor | `@capacitor/core` / `@capacitor/android` `^6.2.0` |
| Installed plugins | `@capacitor/geolocation`, `cordova-sms-plugin` **only** |
| Web assets | `client/dist` copied into `mobile/www` by `scripts/prepare-www.mjs` |
| Native project | `mobile/android/` is **git-ignored and generated on demand** (`npm run add:android`); it is **not** in the repo |
| Manifest patch | `scripts/patch-android.mjs` injects `SEND_SMS`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` |
| Backend URL | packaged app reads build-time `VITE_API_BASE` / `VITE_SOCKET_URL` (absolute); web defaults to same-origin |

The web/native split is done cleanly via **runtime probes** (no native deps leak
into the web bundle):
- `client/src/services/nativeSms.ts` — direct SIM SMS via `cordova-sms-plugin` (Android only), WhatsApp fallback on web.
- `client/src/services/nativeGeo.ts` — one-time `@capacitor/geolocation` permission primer at startup (`App.tsx`).

The original stated purpose of the wrapper was **"for Appium testing"** — i.e. it
was scaffolded to run E2E tests, not built out as a full-featured mobile app.

---

## 2. Environment constraints (hard limits of this build container)

This matters for honesty about deliverables. This is a **headless Linux cloud
container**:

| Capability | Status | Consequence |
|---|---|---|
| JDK 21 | ✅ present | OK for Capacitor 6 / AGP 8 |
| Gradle 8.14.3 | ✅ present | wrapper also downloads from `services.gradle.org` (allowed) |
| Android SDK | ❌ absent | required to compile; no `sdkmanager`/`adb` |
| `dl.google.com` (SDK platforms/build-tools) | ❌ blocked (HTTP 403) | **cannot download the SDK → cannot run `gradlew assembleDebug` here** unless the host is allow-listed |
| `maven.google.com`, `repo1.maven.org` | ✅ allowed | AndroidX / AGP artifacts reachable |
| Physical device / emulator | ❌ none | **no device/emulator testing, no real GPS/SMS/Google-Sign-In/notification verification** |
| Release keystore | ❌ not provided | **cannot produce a signed release APK/AAB** (and must never be committed) |

**Therefore, in this container I can:** fully audit; implement all mobile-scope
code/config; and — **only if `dl.google.com` is allow-listed** — produce and
**build-verify** a debug APK. **I cannot:** run on a device/emulator, verify
runtime behaviour on hardware, or sign a release build without your keystore.

Every "completed" claim in future reports will be tagged:
`[code]` implemented in source · `[build]` compiles to an APK here ·
`[emulator]` · `[device]` — and I will never tag device/emulator work that did
not actually run.

---

## 3. Phase-by-phase audit (current state vs. the brief)

Legend: ✅ present · ⚠️ partial · ❌ missing.

### Phase 1 — App integration & UX
- ✅ Same finalized React UI loads in the WebView (one codebase).
- ❌ **App icon** — uses Capacitor's default launcher icon (no branded icon assets).
- ❌ **Splash screen** — no `@capacitor/splash-screen`; default blank/again.
- ❌ **Status bar / nav bar / display-cutout spacing** — no `@capacitor/status-bar`; no safe-area insets handled for notches.
- ❌ **Hardware back button** — no `@capacitor/app` back-button handler (back will exit the app instead of navigating).
- ❌ **Keyboard overlap** — no `@capacitor/keyboard`; inputs can be covered.
- ⚠️ **Themes** — the web UI has its own theming; no native status-bar/background sync for light/dark/system.

### Phase 2 — Authentication
- ⚠️ **Email register/login/reset/verify** — work through the same backend; reset/verify emails are now live (Brevo). **Deep links** from those emails back into the app are **not** configured (no `assetlinks`/intent-filter) → links open the website, not the app.
- ❌ **Native Google Sign-In** — currently the **web GIS library in the WebView** (`accounts.google.com/gsi/client`). Google **blocks OAuth in embedded WebViews**, so this is expected to **fail in the packaged app**. Needs a native Google-Auth Capacitor plugin + a client hook (coordinate with Codex).
- ⚠️ **Session persistence** — token lives in WebView `localStorage`; persists across launches but is **not** in Android secure storage (see Phase 7).

### Phase 3 — GPS & location
- ⚠️ **Foreground location** — works via WebView `navigator.geolocation` after the one-time permission primer.
- ❌ **Precise vs approximate** permission UX, **denied/disabled-GPS** handling, **accuracy + last-updated** display — not implemented natively.
- ❌ **Background / screen-locked tracking** (active journey or live share) — **not implemented**; WebView geolocation stops when backgrounded. Needs a **foreground service** + persistent notification.
- ❌ **Stop-on-end / battery optimization** — n/a until background tracking exists.

### Phase 4 — Maps & navigation
- ✅ Maps/routing/search/3-route-options/modes/turn-by-turn/reroute/arrival all exist in the **shared web app** and therefore render in the WebView.
- ❌ **Native voice guidance** — relies on web `speechSynthesis` (works in WebView but not a native TTS integration; needs device check).
- ⚠️ "Never present driving directions as walking" — honesty handled in web logic; needs a device pass to confirm in-app.

### Phase 5 — SOS & emergency
- ✅ **Native SMS** path implemented (`cordova-sms-plugin`, direct-from-SIM) with **WhatsApp fallback**, honest per-contact "sent" only after confirmation.
- ⚠️ Not verifiable here — real SMS needs a SIM/device. `SEND_SMS` is also **Play-Store restricted** (fine for sideload/internal).
- ❌ **Locked-screen SOS**, **duplicate-send prevention at the native layer**, **delivery confirmation** — WhatsApp/SMS cannot truly confirm delivery, so "Delivered" must never be shown (web already avoids this; confirm on device).

### Phase 6 — Notifications & connectivity
- ❌ **Notification permission (`POST_NOTIFICATIONS`, Android 13+)** — not declared.
- ❌ **Push notifications** — no `@capacitor/push-notifications`/FCM; **no backend push support exists** (would need Codex + an FCM project).
- ❌ **Local notifications** (arrival/check-in) — not implemented natively.
- ⚠️ **Offline/reconnect** — Socket.IO reconnects; no native connectivity handling.

### Phase 7 — Security & performance
- ❌ **Secure token storage** — `localStorage`, not `@capacitor/preferences` + Android Keystore.
- ⚠️ **Permissions** — currently minimal (`SEND_SMS`, fine/coarse location); will need review as features are added (principle of least privilege).
- ❌ **WebView hardening / network security config** — not set (no cleartext block, no explicit `allowNavigation` allowlist).
- ✅ **HTTPS** — backend is HTTPS; `androidScheme: https`.

### Phase 8 — Testing & release
- ⚠️ **Appium E2E** scaffolding exists (`appium-tests/`, `tests/appium/`) but needs a device/emulator to run — **not runnable here**.
- ❌ **Debug APK** — none committed; cannot build here without the SDK host.
- ❌ **Signed release APK/AAB** — needs your keystore (never committed).

---

## 4. Planned work (within Android scope, build-independent first)

To respect the Codex boundary (no shared web/backend redesign), native behaviour
will be added **inside `mobile/`** wherever possible — a native-only init script
injected into the packaged `www` that drives Capacitor plugins — so the **website
stays byte-for-byte unchanged**. Client-side changes that genuinely must live in
`client/` (e.g. a native Google-Auth hook) will be **listed for Codex**, not made
unilaterally.

1. **Phase 1 backbone:** add `@capacitor/app`, `@capacitor/status-bar`,
   `@capacitor/keyboard`, `@capacitor/splash-screen`; branded app icon + splash;
   back-button, keyboard-resize, status-bar/safe-area handling via native-init;
   extend `patch-android.mjs` (notifications permission, themes, network-security
   config).
2. **Phase 3:** foreground-service plugin + persistent tracking notification,
   started only during active navigation / live share and stopped on end.
3. **Phase 6:** `POST_NOTIFICATIONS`, local notifications for arrival/check-in;
   document FCM/push as a Codex-dependent backend item.
4. **Phase 7:** secure token storage, WebView hardening, permission minimization.
5. **Phase 2 deep links** + the native Google-Auth plan (Codex hook listed).
6. **Build:** once `dl.google.com` is allowed, produce and build-verify a debug
   APK; document the signed-release steps for when you supply a keystore.

---

## 5. Decisions needed from you (do not block the rest)

1. **Allow `dl.google.com`** so I can install the Android SDK and actually build
   (and build-verify) a debug APK in this container. I'll request it via the
   environment approval card.
2. **Release signing:** a signed AAB/APK needs an upload keystore. Either you
   provide one (never pasted in chat — generated/stored on your side) or I can
   document the exact `keytool` + Gradle signing steps for you to run. Debug APK
   needs none.
3. **Push notifications** require an FCM project + backend changes — that's a
   Codex-coordinated item; confirm if it's in scope for this pass.

---

## 6. Evidence-based completion snapshot (today, before my changes)

Counting the 8 phases by concrete mobile-specific requirements implemented **and**
verifiable, the packaged Android app is roughly **~25–30% complete**: the shared
UI + SMS + foreground-geolocation primer are real, but icon/splash, back button,
keyboard, background tracking, native Google Sign-In, notifications, secure
storage, deep links, and any build/signing are **not** yet done. A precise,
per-item percentage will accompany each implementation commit, tagged by how it
was verified (`[code]`/`[build]`/`[emulator]`/`[device]`).

---

## 7. Phase 7 — Security & performance hardening (implemented)

All items below are verified by `[build]` (merged APK inspected with `aapt dump`)
unless noted. No `[device]` verification was possible in this environment.

### Applied

| Hardening | Before | After | How verified |
|---|---|---|---|
| **Unneeded permission removed** | `RECEIVE_BOOT_COMPLETED` injected by the background-geolocation plugin (auto-restart tracking after reboot) | stripped via `tools:node="remove"`; absent from the merged manifest | `[build]` `aapt dump permissions` |
| **Backup of auth token** | `android:allowBackup="true"` (token in WebView localStorage extractable via `adb backup`/cloud backup) | `android:allowBackup="false"` (0x0 in merged manifest) | `[build]` `aapt dump xmltree` |
| **Cleartext HTTP** | not declared (platform default permits cleartext on some API levels) | `android:usesCleartextTraffic="false"` (0x0) — HTTPS only | `[build]` `aapt dump xmltree` |
| **WebView debugging** | — | `webContentsDebuggingEnabled:false` (set in Phase 1) | `[code]` capacitor.config.json |
| **WebView navigation** | — | Capacitor defaults retained: no `allowNavigation`, no mixed content, no file access; external origins open in the system browser | `[code]` grep of config + native sources |
| **Transport** | — | backend served over HTTPS (`https://safeher-route.onrender.com`); WebView uses the `https` androidScheme | `[code]` capacitor.config.json / build env |

### Permission inventory after Phase 7 (all justified)

- `INTERNET` — backend + maps/tiles.
- `SEND_SMS` — one-tap SOS text from the SIM.
- `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` — live location / SOS.
- `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` — locked-screen tracking during an active journey/share (Phase 3); service + notification stop the instant the user ends it.
- `POST_NOTIFICATIONS` — tracking notification + check-in/arrival reminders (Phase 6).
- `WAKE_LOCK` — kept CPU awake for background fixes while the foreground service runs (required by the geolocation plugin; legitimate).
- `org.safeher.route.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` — AndroidX signature-level permission for runtime-registered receivers; system-generated.

### Performance / stability posture

- The app is a thin Capacitor WebView over the same React bundle, so startup and
  memory track the web build (code-split; largest chunk ~161 KB gzip 47 KB).
- Background location uses `distanceFilter: 10` m to limit wakeups/battery, and
  the foreground service only runs while a share/journey is active.
- All native bridges (`SafeHerBgGeo`, `SafeHerNotify`, geolocation, SMS) are
  async and never block the main thread, so no ANR risk was introduced.
- `[device]` startup time, memory ceiling, battery drain over a real journey, and
  background/foreground transitions still need physical-device measurement (Phase 8).

### Deferred (documented, not silently skipped)

- **At-rest encryption of the auth token.** The JWT + session live in WebView
  `localStorage`, which on a non-rooted device is sandboxed to the app's private
  data dir (`/data/data/org.safeher.route/`) and is now excluded from backup.
  Full at-rest encryption would require a secure-storage plugin and refactoring
  `client/src/services/api.ts` token read/write to be **async**, which touches
  shared web code; proposed as a follow-up to coordinate with Codex rather than
  changed unilaterally in this pass.
- **Battery-optimization exemption prompt.** Reliable long background tracking on
  some OEMs benefits from asking the user to exempt the app, but
  `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` is Play-review-sensitive; left out until
  there's a demonstrated need on a real device.

---

## 8. Phase 4 — Maps & navigation (audit; no code change needed)

The maps/navigation stack is the same shared React code the website uses, served
inside the WebView. The audit found it **already complete and honest**; no Android
code change was warranted. Verification is `[code]`/`[build]` here — map rendering
and GPS-driven guidance need a device (Phase 8).

### Present and shared (web = Android)

| Requirement | Where | Status |
|---|---|---|
| Map loads + tiles | `LeafletMap.tsx` — `https://tile.openstreetmap.org` (+ ArcGIS World Imagery satellite layer, also HTTPS) | `[code]` present; `[device]` render pending |
| Place search | `placeSuggestions.ts` → backend (Photon/Nominatim) | `[code]` present |
| 3 route options | `server/src/routes/routes.js` `alternatives.slice(0, 3)` → `RouteOptions.tsx` | `[code]` present |
| Travel modes car / two-wheeler / walk | `TravelModes.tsx`, `App.tsx` mode state, `osrm.js` `TRAVEL_MODES` | `[code]` present |
| Turn-by-turn | `navEngine.ts` + `useNavigation.ts` + `LiveNavigation.tsx` | `[build]` unit-tested (start, midpoint, off-route, arrival, empty) |
| Reroute | `useNavigation.ts` `onReroute` fires on off-route | `[code]` present |
| Voice guidance | `LiveNavigation.tsx` via `SpeechSynthesis` (feature-detected, `onerror` → `voiceError`) | `[code]` present |
| Arrival | `navEngine` arrival radius → `onArrival` (+ Phase 6 OS notification) | `[build]` unit-tested |

### Honesty — "never present driving directions as verified walking directions" ✅

Enforced end-to-end:
- Backend (`osm/osrm.js`) sets `modeExact:false` when a walk request falls back to
  the driving network (the public OSRM demo server has only the driving profile);
  it never fabricates a pedestrian route.
- Client (`api.ts`) treats any mode mismatch (`modeExact===false`, wrong applied
  profile, or per-route mode mismatch) as `modeUnavailable:true` and returns **no
  routes** for that mode rather than relabeling driving geometry.
- UI (`RouteOptions.tsx`) shows: *"We couldn't confirm a pedestrian route. Driving
  directions may include roads without footpaths. Choose another travel mode…"*
  and offers to switch to car. Two-wheeler legitimately shares the driving road
  network (`exact:true`), which is documented in `osrm.js`.

### Android/WebView-specific checks

- **HTTPS only:** no runtime `http://` URL anywhere in the client, so Phase 7's
  `usesCleartextTraffic=false` does not break maps, tiles, search or routing. `[build]`
- **Location:** the WebView's `navigator.geolocation` is backed by
  `@capacitor/geolocation` + the fine/coarse permissions (Phases 3/7). `[code]`
- **Voice:** `SpeechSynthesis` exists in modern Android System WebView but TTS
  availability varies by device/engine; the code already degrades to a silent,
  text-only mode on error. Needs `[device]` confirmation it is audible.
- **Satellite tiles:** ArcGIS World Imagery is HTTPS and loads on-device; it is not
  in this container's network allowlist, so it is only unverifiable *here*, not a
  device issue.

### Needs device verification (Phase 8)

Tiles actually rendering, search results plotting, GPS-driven turn-by-turn
advancing, reroute firing on a real detour, voice being audible, and the arrival
trigger — all require a physical device / emulator and are out of scope for this
container. No `[device]` claim is made for any of them.

---

## 9. Phase 5 — SOS (audit; honest, one latent risk flagged)

SOS is shared React code; on Android the one-tap path sends SMS directly from the
SIM via `cordova-sms-plugin`. The audit found the honesty guarantees intact.
Verification is `[code]`/`[build]`; real SMS leaving a SIM needs a device.

### Delivery honesty — "never show Delivered without actual confirmation" ✅

Per-contact status labels (`components/DeliveryStatus.tsx`) are honest:

| State | When set | Label shown |
|---|---|---|
| `idle` | default | "Not sent" |
| `invalid` | no usable number | "Check phone number" |
| `preparing` | before send | "Preparing link…" |
| `queued` | waiting in WhatsApp queue | "Waiting to open WhatsApp" |
| `pending` | WhatsApp opened, not confirmed | "Awaiting your confirmation" |
| `sms` | plugin success = handed to carrier | **"SMS submitted · Delivery unknown"** |
| `sent` | user self-confirms after WhatsApp | **"Sent by you · Delivery unknown"** |

- A native SMS success means the message was **handed to the carrier**
  (`SmsManager`), which returns no delivery receipt to the app — so the UI says
  "submitted · Delivery unknown", never "delivered". `[code]`
- The toast is equally honest: "SOS text sent automatically to N contact(s)… (M
  unsent.)" counts only carrier hand-offs. `[code]`

**Latent risk — now fixed (commit `2e60ae7`, with approval):** a `delivered` →
green "Delivered" state was *defined* in `DeliveryStatus.tsx` but **never assigned
anywhere** (the only other reference, `SOSCenter.tsx:722`, merely *read* it for
button text). Because neither SMS nor WhatsApp returns a delivery receipt, the
state was removed (and the unused `CheckCheck` icon), so no future edit can wire
up a "Delivered" label without an actual confirmation. No behavioural change — the
state was unreachable. Shared web + Android; done with the owner's go-ahead.

### Practice / drill mode is fully isolated ✅

- Drill sessions start with `contactIds: []` — no contact is ever attached
  (`ensureSession(practice=true)`). `[code]`
- `handleEmergency` and `busy` both short-circuit on `drill`, so the SMS path
  (`alertAllBySms`) cannot run during practice. `[code]`
- Entering practice clears any prior delivery state (`setDelivery({})`). `[code]`

### Duplicate prevention ✅

`busy = starting || stopping || stopFailed || drill`; every send entry point
(`alertAllBySms`, WhatsApp single/all, `sendToNext`) returns early while busy, and
the SMS loop sends exactly once per reachable contact. `[code]`

### Automated-testing safety — "no real emergency messages in tests" ✅

- No test references `sendSmsDirect`, `alertAllBySms`, or the SOS send path. `[code]`
- `isSmsAvailable()` is false outside a Capacitor native WebView (no `window.sms`),
  so even an accidental call is a no-op; WhatsApp uses `window.open`, a no-op under
  the test runner. `[build]` (18/18 client tests pass without sending anything).

### Permissions

`SEND_SMS` is declared (patch-android.mjs) and present in the APK (Phases 1/7);
the plugin requests it at first send and a denial surfaces as "SMS permission
denied. Choose WhatsApp or call 112." `[build]`

### Locked-screen behaviour — honest limitation

- Once SOS is triggered, the SMS hand-off completes regardless of the screen
  locking, and live-location sharing keeps running under the Phase 3 foreground
  service. `[code]`
- SOS must still be **triggered from the app in the foreground** (open app → tap
  SOS). There is no lock-screen shortcut/widget to start SOS while locked; that
  would need a separate native quick-settings tile / lock-screen action and is
  **not** implemented. Documented as a limitation, not claimed as working.

### Needs device verification (Phase 8)

A real SMS leaving the SIM, the `SEND_SMS` runtime-permission prompt, the carrier
hand-off callback, and WhatsApp deep-linking all require a physical device with a
SIM. No `[device]` claim is made. Per the standing rule, **no real emergency SMS
was sent** during this audit.

---

## 10. Phase 8 — Release prep (tests, debug APK, signed-AAB pipeline)

- **Tests (actual):** client 18/18, server 108/108 → **126/126 pass**, 0 fail.
  All unit/simulated (Node test runner); no emulator/device tests run or claimed.
  (A fresh worktree first showed 7 server failures — purely a missing
  `@supabase/supabase-js`; they pass after `npm --prefix server install`.)
- **Debug APK:** build-verified — `org.safeher.route` v1.0, minSdk22/targetSdk34,
  ~5.8 MB, 8 Capacitor plugins, all 5 native bridges injected.
- **Signed release AAB pipeline:** `patch-android.mjs` now injects a release
  `signingConfig` that reads `android/keystore.properties` (git-ignored). Proven
  end-to-end: `./gradlew bundleRelease` produced a **signed** `app-release.aab`
  (~4.3 MB) using a throwaway keystore that was then deleted — **no keystore,
  password or signed artifact is committed**. `mobile/.gitignore` also blocks
  `*.jks`/`*.keystore`/`keystore.properties`.
- **Docs:** `ANDROID-RELEASE.md` (keytool + signing + Play App Signing steps) and
  `ANDROID-DELIVERABLES.md` (completed features, blockers, test results, Codex
  backend items, commit list, **Google Play readiness checklist**).
- **Not done (needs device / owner credentials):** physical-device test matrix,
  real release signing, Google Cloud Console + `assetlinks.json` deployment, FCM.
