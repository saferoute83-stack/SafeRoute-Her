# SafeHer Route — Android release & signing guide (Phase 8)

How to build the debug APK and a **signed** release AAB for Google Play. No
signing credentials live in this repo — you provide your own keystore locally.

## App identity

| Field | Value |
|---|---|
| Application ID | `org.safeher.route` |
| versionName | `1.0` |
| versionCode | `1` |
| minSdk / targetSdk | 22 / 34 |
| Backend (packaged build) | `https://safeher-route.onrender.com` |

Bump `versionCode` (and usually `versionName`) in `mobile/android/app/build.gradle`
for every Play upload — Play rejects a re-used `versionCode`.

## Prerequisites (one time)

- JDK 17+ and the Android SDK (platform 34, build-tools 34). Android Studio is the
  easy path; the CLI `sdkmanager` works too.
- `cd mobile && npm install`

## Build the DEBUG APK (for sideloading / testing)

```bash
cd mobile
VITE_API_BASE=https://safeher-route.onrender.com/api \
VITE_SOCKET_URL=https://safeher-route.onrender.com \
  npm --prefix ../client run build
npm run sync
cd android && ./gradlew assembleDebug
# → app/build/outputs/apk/debug/app-debug.apk
```

`npm run build:apk` wraps the Gradle step. The debug APK is signed with the local
debug keystore and is **not** for Play.

## Build the SIGNED RELEASE AAB (for Play)

### 1. Create your upload keystore (keep it safe + backed up — losing it means you
can't update the app)

```bash
keytool -genkeypair -v \
  -keystore safeher-upload.jks \
  -alias safeher \
  -keyalg RSA -keysize 2048 -validity 10000
```

Store `safeher-upload.jks` **outside** the repo (or anywhere under `mobile/`, which
is git-ignored for `*.jks`). Never commit it; never paste its passwords into chat.

### 2. Point the build at it

Create `mobile/android/keystore.properties` (the `android/` dir is git-ignored):

```properties
storeFile=/absolute/path/to/safeher-upload.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=safeher
keyPassword=YOUR_KEY_PASSWORD
```

`patch-android.mjs` has already wired `app/build.gradle` to read this file and
apply a release `signingConfig` when it exists. If the file is absent the release
build still runs but produces an **unsigned** artifact.

### 3. Build

```bash
cd mobile
VITE_API_BASE=https://safeher-route.onrender.com/api \
VITE_SOCKET_URL=https://safeher-route.onrender.com \
  npm --prefix ../client run build
npm run sync
cd android && ./gradlew bundleRelease
# → app/build/outputs/bundle/release/app-release.aab   (signed)
```

For a signed APK instead of an AAB: `./gradlew assembleRelease`.

### 4. Google Play App Signing

Play re-signs your app with a Google-managed key; your keystore becomes the
*upload* key. After the first upload, the SHA-256 to use for Google Sign-In and
App Links `assetlinks.json` is the one **Play Console shows** (App integrity →
App signing), not your upload key's. Add it to:
- the Android OAuth client in Google Cloud Console (Phase 2 Google Sign-In), and
- `/.well-known/assetlinks.json` (Phase 2 deep links — see
  `ANDROID-INTEGRATION-FOR-CODEX.md`; multiple fingerprints are allowed).

## Verified vs. not

- `[build]` **Verified in CI/container:** debug APK builds; `./gradlew bundleRelease`
  with a `keystore.properties` produces a **signed** `app-release.aab` (confirmed
  with a throwaway keystore that was then deleted — nothing committed).
- **You must do:** create the real keystore, run the release build on your machine,
  and complete Play Console setup. These need credentials and cannot be done here.
- **No `[device]`:** install/run on a physical device is Phase 8 device testing,
  out of scope for the build container.
