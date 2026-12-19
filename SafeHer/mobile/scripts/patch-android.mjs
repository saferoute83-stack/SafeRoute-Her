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
// The android/ project is generated and git-ignored, so this runs as part of
// `npm run add:android` / `npm run sync` and is safe to run repeatedly — each
// permission is added only if it isn't already present.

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

if (!existsSync(manifestPath)) {
  console.warn('[patch-android] AndroidManifest.xml not found yet — run "cap add android" first. Skipping.');
  process.exit(0);
}

let xml = readFileSync(manifestPath, 'utf8');

const openTag = xml.match(/<manifest\b[^>]*>/);
if (!openTag) {
  console.error('[patch-android] Could not find the <manifest> tag — manifest left unchanged.');
  process.exit(1);
}

const missing = PERMISSIONS.filter((name) => !xml.includes(name));
if (missing.length === 0) {
  console.log('[patch-android] All required permissions already present — nothing to do.');
  process.exit(0);
}

const lines = missing
  .map((name) => `    <uses-permission android:name="${name}" />`)
  .join('\n');
xml = xml.replace(openTag[0], `${openTag[0]}\n${lines}`);
writeFileSync(manifestPath, xml);
console.log(`[patch-android] Added permissions: ${missing.join(', ')}.`);
