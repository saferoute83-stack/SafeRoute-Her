// Copies the built SafeHer React app (client/dist) into ./www, which Capacitor
// bundles into the Android app. This keeps the Android app and the website on
// ONE codebase, so the SOS / live-location features ship to both.
//
// Build the client first:   npm --prefix ../client run build
// Then:                      npm run prepare:www   (or add:android / sync)
//
// If client/dist is missing this script falls back to the legacy static UI
// (index.html, css/, js/) so older setups keep working.
import { cp, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');       // SafeHer/mobile
const safeherRoot = path.resolve(projectRoot, '..');      // SafeHer
const clientDist = path.join(safeherRoot, 'client', 'dist');
const www = path.join(projectRoot, 'www');

async function run() {
  await rm(www, { recursive: true, force: true });
  await mkdir(www, { recursive: true });

  if (existsSync(path.join(clientDist, 'index.html'))) {
    // Preferred: ship the same React build the website uses.
    await cp(clientDist, www, { recursive: true });
    console.log('[prepare-www] Copied the React build (client/dist) into', www);
    console.log('[prepare-www] NOTE: set the backend API base URL for the packaged app');
    console.log('              (a bundled app cannot use relative /api). See DELIVERABLES-SOS.md.');
    return;
  }

  // Fallback: legacy self-contained static UI.
  console.warn('[prepare-www] client/dist not found — falling back to the legacy static UI.');
  console.warn('[prepare-www] Run  npm --prefix ../client run build  first for the full SOS features.');
  for (const item of ['index.html', 'css', 'js']) {
    const src = path.join(safeherRoot, item);
    if (!existsSync(src)) throw new Error(`Expected source not found: ${src}`);
    await cp(src, path.join(www, item), { recursive: true });
  }
  console.log('[prepare-www] Copied legacy index.html, css/, js/ into', www);
}

run().catch((err) => {
  console.error('[prepare-www] Failed:', err.message);
  process.exit(1);
});
