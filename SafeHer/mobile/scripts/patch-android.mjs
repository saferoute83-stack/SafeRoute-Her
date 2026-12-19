// Post-`cap sync` patch for the generated Android project.
//
// The app needs two things declared in AndroidManifest.xml that the generated
// project doesn't carry on its own:
//   - SEND_SMS: the one-tap SOS texts a contact directly from the SIM via
//     cordova-sms-plugin, which declares only the telephony *feature*.
//   - ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION: the WebView's
//     navigator.geolocation (live location / SOS) needs them; @capacitor/geolocation
//     normally adds them, but we guarantee them here too.
//
// Phase 7 (security hardening) also applies here:
//   - RECEIVE_BOOT_COMPLETED: the background-geolocation plugin injects this to
//     auto-restart tracking after a reboot. SafeHer tracking is session-bound
//     (only while an active journey / live share is running), never on boot, so
//     we strip it with a tools:node="remove" merge rule.
//   - allowBackup=false: the auth token lives in WebView localStorage; disabling
//     backup stops it being extracted via `adb backup` / cloud backup.
//   - usesCleartextTraffic=false: the app only talks HTTPS (the Render backend
//     and the https WebView scheme), so plaintext HTTP is denied outright.
//
// The android/ project is generated and git-ignored, so this runs as part of
// `npm run add:android` / `npm run sync` and is safe to run repeatedly — each
// change is applied only if it isn't already present.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const manifestPath = join(here, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const gradlePath = join(here, '..', 'android', 'app', 'build.gradle');

const PERMISSIONS = [
  // SOS: one-tap SMS from the SIM (cordova-sms-plugin declares only the feature).
  'android.permission.SEND_SMS',
  // Foreground location for the WebView's navigator.geolocation (live share / SOS).
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  // Phase 3 — keep tracking during an active journey / live share when the screen
  // is locked, via a foreground service with a persistent notification
  // (@capacitor-community/background-geolocation). ACCESS_BACKGROUND_LOCATION and
  // FOREGROUND_SERVICE_LOCATION are Play-sensitive and only used while the user
  // has an active share/navigation running; the service + notification stop the
  // instant the user ends it.
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_LOCATION',
  // Android 13+: show the persistent tracking notification and (Phase 6) reminders.
  'android.permission.POST_NOTIFICATIONS',
];

// Phase 7: permissions injected by dependencies that SafeHer does not want.
// These are stripped at manifest-merge time with tools:node="remove".
const REMOVE_PERMISSIONS = [
  // Injected by @capacitor-community/background-geolocation to auto-resume
  // tracking after a device reboot. SafeHer only tracks during an active
  // journey/share the user started in-app, so boot-time auto-start is removed.
  'android.permission.RECEIVE_BOOT_COMPLETED',
];

if (!existsSync(manifestPath)) {
  console.warn('[patch-android] AndroidManifest.xml not found yet — run "cap add android" first. Skipping.');
  process.exit(0);
}

let xml = readFileSync(manifestPath, 'utf8');
const changes = [];

let openTag = xml.match(/<manifest\b[^>]*>/);
if (!openTag) {
  console.error('[patch-android] Could not find the <manifest> tag — manifest left unchanged.');
  process.exit(1);
}

// Ensure the `tools` namespace is declared so tools:node="remove" works.
if (!/xmlns:tools=/.test(openTag[0])) {
  const withTools = openTag[0].replace(
    /<manifest\b/,
    '<manifest xmlns:tools="http://schemas.android.com/tools"',
  );
  xml = xml.replace(openTag[0], withTools);
  changes.push('added xmlns:tools');
  openTag = xml.match(/<manifest\b[^>]*>/);
}

// Add any missing required permissions.
const missing = PERMISSIONS.filter((name) => !xml.includes(name));
// Add removal rules for unwanted dependency-injected permissions.
const toRemove = REMOVE_PERMISSIONS.filter((name) => !xml.includes(`"${name}" tools:node="remove"`));

const injectLines = [
  ...missing.map((name) => `    <uses-permission android:name="${name}" />`),
  ...toRemove.map((name) => `    <uses-permission android:name="${name}" tools:node="remove" />`),
].join('\n');
if (injectLines) {
  xml = xml.replace(openTag[0], `${openTag[0]}\n${injectLines}`);
  if (missing.length) changes.push(`added permissions: ${missing.join(', ')}`);
  if (toRemove.length) changes.push(`removed permissions: ${toRemove.join(', ')}`);
}

// Harden the <application> element: no backup of the auth token, HTTPS only.
if (/android:allowBackup="true"/.test(xml)) {
  xml = xml.replace(/android:allowBackup="true"/, 'android:allowBackup="false"');
  changes.push('allowBackup=false');
}
if (!/android:usesCleartextTraffic=/.test(xml)) {
  xml = xml.replace(
    /(<application\b)/,
    '$1\n        android:usesCleartextTraffic="false"',
  );
  changes.push('usesCleartextTraffic=false');
}

// Phase 2 — email deep links (Android App Links). Let reset-password /
// verify-email / confirm-email-change links open in the app instead of the
// browser. autoVerify requires a matching /.well-known/assetlinks.json on the
// host (served by the backend — see docs/ANDROID-INTEGRATION-FOR-CODEX.md); until
// that is deployed the links simply fall back to the website, so nothing breaks.
// The host defaults to the production backend and can be overridden with
// DEEPLINK_HOST when building for another environment.
const DEEPLINK_MARKER = '<!-- safeher-deeplinks -->';
if (!xml.includes(DEEPLINK_MARKER)) {
  const host = (process.env.DEEPLINK_HOST || 'safeher-route.onrender.com').trim();
  const paths = ['/reset-password', '/verify-email', '/confirm-email-change'];
  const dataLines = paths
    .map((p) => `                <data android:scheme="https" android:host="${host}" android:path="${p}" />`)
    .join('\n');
  const filter =
    `            ${DEEPLINK_MARKER}\n` +
    `            <intent-filter android:autoVerify="true">\n` +
    `                <action android:name="android.intent.action.VIEW" />\n` +
    `                <category android:name="android.intent.category.DEFAULT" />\n` +
    `                <category android:name="android.intent.category.BROWSABLE" />\n` +
    `${dataLines}\n` +
    `            </intent-filter>`;
  // Insert right after the LAUNCHER intent-filter (the first one), inside MainActivity.
  const anchor = '</intent-filter>';
  const idx = xml.indexOf(anchor);
  if (idx !== -1) {
    const at = idx + anchor.length;
    xml = `${xml.slice(0, at)}\n\n${filter}${xml.slice(at)}`;
    changes.push(`deep-link App Links (${host})`);
  } else {
    console.warn('[patch-android] No <intent-filter> anchor found — deep links not added.');
  }
}

if (changes.length === 0) {
  console.log('[patch-android] Manifest already patched — nothing to do.');
} else {
  writeFileSync(manifestPath, xml);
  console.log(`[patch-android] Applied: ${changes.join('; ')}.`);
}

// Phase 8 — release signing. Add a release signingConfig that reads credentials
// from android/keystore.properties when it exists. NO keystore or password is
// ever stored in the repo: keystore.properties and the android/ project are
// git-ignored, and the user drops their own keystore in locally (see
// docs/ANDROID-RELEASE.md). Without the file, `bundleRelease` still builds (an
// UNSIGNED artifact), so this never breaks CI/debug builds.
if (existsSync(gradlePath)) {
  let gradle = readFileSync(gradlePath, 'utf8');
  const gradleChanges = [];
  const SIGNING_MARKER = '// safeher-signing';

  if (!gradle.includes(SIGNING_MARKER)) {
    // 1) Load keystore.properties (if present) at the top of the file.
    const loader =
      `${SIGNING_MARKER}\n` +
      `def keystorePropertiesFile = rootProject.file("keystore.properties")\n` +
      `def keystoreProperties = new Properties()\n` +
      `if (keystorePropertiesFile.exists()) {\n` +
      `    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))\n` +
      `}\n`;
    gradle = gradle.replace(
      /apply plugin: 'com\.android\.application'\n/,
      (m) => `${m}\n${loader}`,
    );

    // 2) Add a signingConfigs block just before buildTypes.
    const signingBlock =
      `    signingConfigs {\n` +
      `        release {\n` +
      `            if (keystorePropertiesFile.exists()) {\n` +
      `                storeFile file(keystoreProperties['storeFile'])\n` +
      `                storePassword keystoreProperties['storePassword']\n` +
      `                keyAlias keystoreProperties['keyAlias']\n` +
      `                keyPassword keystoreProperties['keyPassword']\n` +
      `            }\n` +
      `        }\n` +
      `    }\n`;
    gradle = gradle.replace(/\n(\s*)buildTypes \{/, `\n${signingBlock}$1buildTypes {`);

    // 3) Apply the release signingConfig (only when the keystore is configured).
    gradle = gradle.replace(
      /(release \{\n\s*)minifyEnabled false/,
      `$1if (keystorePropertiesFile.exists()) { signingConfig signingConfigs.release }\n            minifyEnabled false`,
    );

    gradleChanges.push('release signingConfig (reads android/keystore.properties)');
  }

  if (gradleChanges.length) {
    writeFileSync(gradlePath, gradle);
    console.log(`[patch-android] build.gradle: ${gradleChanges.join('; ')}.`);
  }
}
