// Copies the built SafeHer React app (client/dist) into ./www, which Capacitor
// bundles into the Android app. This keeps the Android app and the website on
// ONE codebase, so the SOS / live-location features ship to both.
//
// Build the client first:   npm --prefix ../client run build
// Then:                      npm run prepare:www   (or add:android / sync)
//
// The React build is the single canonical UI for web and Android.
//
// IMPORTANT for Android: a packaged app is served from a file:// / capacitor://
// origin, so it cannot use the website's relative "/api" and same-origin socket.
// Point the build at your deployed backend by setting these when building the
// client, BEFORE running prepare:www:
//   VITE_API_BASE=https://your-backend.example.com/api \
//   VITE_SOCKET_URL=https://your-backend.example.com \
//     npm --prefix ../client run build
// (On the website both default to same-origin, so leave them unset for web.)
import { cp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');       // SafeHer/mobile
const safeherRoot = path.resolve(projectRoot, '..');      // SafeHer
const clientDist = path.join(safeherRoot, 'client', 'dist');
const www = path.join(projectRoot, 'www');
const nativeDir = path.join(projectRoot, 'native');

// Native-only scripts, loaded in order. Each is a no-op on the website (they all
// check Capacitor.isNativePlatform()), and the website never ships them — they
// exist only in the packaged app's www/.
const NATIVE_SCRIPTS = [
  'native-geo-bridge.js',   // window.SafeHerBgGeo (background location)
  'native-notify-bridge.js', // window.SafeHerNotify (local notifications)
  'native-google-auth-bridge.js', // window.SafeHerGoogleAuth (native Google Sign-In)
  'native-deeplink-bridge.js', // email App Links -> in-app EmailAction routing
  'native-init.js',         // back button, status bar, keyboard, splash, safe-area
];

// Copy the native-only scripts into www/ and inject them into index.html.
async function injectNativeScripts() {
  const indexPath = path.join(www, 'index.html');
  let html = await readFile(indexPath, 'utf8');
  let tags = '';
  for (const name of NATIVE_SCRIPTS) {
    const src = path.join(nativeDir, name);
    if (!existsSync(src)) {
      console.warn(`[prepare-www] native/${name} not found — skipping.`);
      continue;
    }
    await cp(src, path.join(www, name));
    if (!html.includes(name)) {
      tags += `    <script src="${name}" defer></script>\n`;
    }
  }
  if (!tags) return; // nothing new to inject (idempotent)
  if (html.includes('</body>')) {
    html = html.replace('</body>', `${tags}  </body>`);
  } else {
    html += `\n${tags}`;
  }
  await writeFile(indexPath, html);
  console.log('[prepare-www] Injected native scripts into the packaged index.html (app only).');
}

async function run() {
  await rm(www, { recursive: true, force: true });
  await mkdir(www, { recursive: true });

  if (!existsSync(path.join(clientDist, 'index.html'))) {
    throw new Error(
      'client/dist not found. Build the React app first:  npm --prefix ../client run build'
    );
  }

  // Ship the same React build the website uses.
  await cp(clientDist, www, { recursive: true });
  console.log('[prepare-www] Copied the React build (client/dist) into', www);

  // Add native-only behaviour (background location bridge, back button, status
  // bar, keyboard, splash) without touching the shared web bundle.
  await injectNativeScripts();
  console.log('[prepare-www] NOTE: a packaged app cannot use the website\'s relative /api.');
  console.log('              Rebuild the client with VITE_API_BASE + VITE_SOCKET_URL pointing');
  console.log('              at your deployed backend, then re-run prepare:www.');
  console.log('              See DELIVERABLES-ANDROID-SUPABASE.md.');
}

run().catch((err) => {
  console.error('[prepare-www] Failed:', err.message);
  process.exit(1);
});
