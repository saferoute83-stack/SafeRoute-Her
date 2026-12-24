/*
 * Generates the SOURCE icon/splash images for @capacitor/assets into ./assets.
 *
 * These are a clean, brand-coloured placeholder (white safety shield + location
 * pin on SafeHer green) so the app ships a professional icon and splash instead
 * of Capacitor's default. They are intentionally simple and easy to replace with
 * final brand art — swap the PNGs in mobile/assets and re-run `npm run gen:assets`.
 *
 * Uses `sharp` (a dependency of @capacitor/assets). If it can't be loaded, this
 * script warns and exits 0 so the build still succeeds with the default assets.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const assetsDir = path.resolve(here, '..', 'assets');

const BRAND = '#0E3B2E';
const BRAND_DARK = '#0A2A20';

// A white safety shield with a location pin — scalable, drawn at 1024.
function shieldSvg(scale = 0.56, cx = 512, cy = 512) {
  const w = 1024 * scale;
  const h = 1024 * scale;
  const x = cx - w / 2;
  const y = cy - h / 2;
  return `
    <g transform="translate(${x},${y}) scale(${w / 400},${h / 460})">
      <path d="M200 10 L370 70 L370 250 Q370 380 200 450 Q30 380 30 250 L30 70 Z"
            fill="#ffffff"/>
      <path d="M200 120 a62 62 0 0 1 62 62 c0 54 -62 120 -62 120 c0 0 -62 -66 -62 -120 a62 62 0 0 1 62 -62 z"
            fill="${BRAND}"/>
      <circle cx="200" cy="182" r="24" fill="#ffffff"/>
    </g>`;
}

function iconForegroundSvg() {
  // Foreground for the adaptive icon: shield centred with safe padding (the OS
  // crops ~33%), transparent background.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${shieldSvg(0.52)}</svg>`;
}
function iconBackgroundSvg(color = BRAND) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="${color}"/></svg>`;
}
function iconOnlySvg() {
  // Legacy square icon: brand background + shield.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="180" fill="${BRAND}"/>${shieldSvg(0.56)}</svg>`;
}
function splashSvg(bg = BRAND) {
  // 2732x2732 splash: brand background + centred shield.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732"><rect width="2732" height="2732" fill="${bg}"/><g transform="translate(1366,1366) scale(2.1) translate(-512,-512)">${shieldSvg(0.56)}</g></svg>`;
}

async function run() {
  let sharp;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.warn('[make-assets] sharp not available — skipping source asset generation (default icon/splash will be used).');
    process.exit(0);
  }

  await mkdir(assetsDir, { recursive: true });

  const jobs = [
    ['icon-foreground.png', iconForegroundSvg(), 1024],
    ['icon-background.png', iconBackgroundSvg(), 1024],
    ['icon-only.png', iconOnlySvg(), 1024],
    ['splash.png', splashSvg(BRAND), 2732],
    ['splash-dark.png', splashSvg(BRAND_DARK), 2732],
  ];

  for (const [name, svg, size] of jobs) {
    const out = path.join(assetsDir, name);
    await sharp(Buffer.from(svg)).resize(size, size).png().toFile(out);
    console.log('[make-assets] wrote', path.relative(path.resolve(here, '..'), out));
  }
  console.log('[make-assets] Source icon/splash generated in mobile/assets.');
}

run().catch((err) => {
  console.warn('[make-assets] non-fatal:', err && err.message);
  process.exit(0);
});
