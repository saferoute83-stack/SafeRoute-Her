// Dated OSM extract. Only answer queries wholly inside the source region.
// Keep indexing work off the request path and expose the source date to the UI.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { polylineBBox } from './geo.js';

let index;
const cell = n => Math.floor(n * 50);
const key = (i, j) => i * 20000 + j;

export function loadSupportIndex() {
  if (process.env.OVERPASS_URLS || process.env.REGIONAL_SUPPORT === 'false') return;
  try {
    const file = new URL('./data/south-india.json.gz', import.meta.url);
    const { date, outline, rows } = JSON.parse(gunzipSync(readFileSync(file)).toString());
    if (!Number.isFinite(Date.parse(date)) || !rows.length || outline.length < 4) throw Error();
    const grid = new Map();
    for (const row of rows) {
      const id = key(cell(row[2]), cell(row[3]));
      if (!grid.has(id)) grid.set(id, []);
      grid.get(id).push(row);
    }
    index = { date, grid, outline };
    console.log('[nearby] Loaded OSM support index', date.slice(0, 10), rows.length);
  } catch { console.warn('[nearby] Using remote OpenStreetMap sources'); }
}

function inside(y, x) {
  let odd = false;
  const points = index.outline;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1], [c, d] = points[i];
    if ((b > y) !== (d > y) && x < a + (y - b) * (c - a) / (d - b)) odd = !odd;
  }
  return odd;
}

export function regionalFacilities(line, radius) {
  if (!index || !line.length || Date.now() - Date.parse(index.date) > 90 * 86400000) return null;
  const {minLat, maxLat, minLng, maxLng} = polylineBBox(line, radius + 10);
  if (maxLat - minLat > 0.5 || maxLng - minLng > 0.5 ||
      ![minLat, maxLat].every(y => [minLng, maxLng].every(x => inside(y, x)))) return null;
  // A concave boundary can also cut through a box with four interior corners.
  if (index.outline.some(([x,y])=>x >= minLng && x <= maxLng && y >= minLat && y <= maxLat)) return null;
  const elements = [];
  for (let i = cell(minLat); i <= cell(maxLat); i++) {
    for (let j = cell(minLng); j <= cell(maxLng); j++) {
      for (const [type, id, lat, lon, tags] of index.grid.get(key(i,j)) || []) {
        if (lat >= minLat && lat <= maxLat && lon >= minLng && lon <= maxLng)
          elements.push({ type: type === 'n' ? 'node' : 'way', id, lat, lon, tags });
      }
    }
  }
  return elements.length ? { elements, date: index.date.slice(0,10) } : null;
}
