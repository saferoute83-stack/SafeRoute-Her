// Copies the self-contained SafeHer static UI (index.html, css/, js/) into ./www,
// which Capacitor bundles into the Android app. Run before `cap add`/`cap sync`.
import { cp, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');      // SafeHer/mobile
const safeherRoot = path.resolve(projectRoot, '..');     // SafeHer
const www = path.join(projectRoot, 'www');

async function run() {
  await rm(www, { recursive: true, force: true });
  await mkdir(www, { recursive: true });

  const items = ['index.html', 'css', 'js'];
  for (const item of items) {
    const src = path.join(safeherRoot, item);
    if (!existsSync(src)) {
      throw new Error(`Expected source not found: ${src}`);
    }
    await cp(src, path.join(www, item), { recursive: true });
  }
  console.log('[prepare-www] Copied index.html, css/, js/ into', www);
}

run().catch((err) => {
  console.error('[prepare-www] Failed:', err.message);
  process.exit(1);
});
