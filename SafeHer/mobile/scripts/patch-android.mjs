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

if (changes.length === 0) {
  console.log('[patch-android] Manifest already patched — nothing to do.');
  process.exit(0);
}

writeFileSync(manifestPath, xml);
console.log(`[patch-android] Applied: ${changes.join('; ')}.`);
