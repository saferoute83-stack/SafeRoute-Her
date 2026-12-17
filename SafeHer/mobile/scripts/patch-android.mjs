// Post-`cap sync` patch for the generated Android project.
//
// The one-tap SOS feature sends an SMS directly from the user's SIM via
// cordova-sms-plugin. Android requires the SEND_SMS permission to be declared
// in AndroidManifest.xml, but the plugin only declares the telephony *feature*,
// not the permission — so we add it here. The android/ project is generated and
// git-ignored, so this runs as part of `npm run add:android` / `npm run sync`
// and is safe to run repeatedly (it does nothing if the permission is present).

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const manifestPath = join(here, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

const PERMISSION = '<uses-permission android:name="android.permission.SEND_SMS" />';

if (!existsSync(manifestPath)) {
  console.warn('[patch-android] AndroidManifest.xml not found yet — run "cap add android" first. Skipping.');
  process.exit(0);
}

let xml = readFileSync(manifestPath, 'utf8');

if (xml.includes('android.permission.SEND_SMS')) {
  console.log('[patch-android] SEND_SMS permission already present — nothing to do.');
  process.exit(0);
}

const openTag = xml.match(/<manifest\b[^>]*>/);
if (!openTag) {
  console.error('[patch-android] Could not find the <manifest> tag — manifest left unchanged.');
  process.exit(1);
}

xml = xml.replace(openTag[0], `${openTag[0]}\n    ${PERMISSION}`);
writeFileSync(manifestPath, xml);
console.log('[patch-android] Added SEND_SMS permission for one-tap SOS SMS.');
