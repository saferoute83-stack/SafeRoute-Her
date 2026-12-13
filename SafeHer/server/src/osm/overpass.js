// Real points-of-interest (police, hospitals, pharmacies, transit, fuel) via
// the Overpass API over OpenStreetMap data.
//
// The public Overpass endpoints are frequently overloaded, so we try a list of
// mirrors in order (OVERPASS_URLS, comma-separated) and cache results for a day.
// If every mirror fails we throw — callers degrade honestly and NEVER fabricate
// facilities.

import { TtlCache } from './cache.js';
import { USER_AGENT } from './http.js';
import { downsamplePolyline } from './geo.js';

const OVERPASS_URLS = (process.env.OVERPASS_URLS ||
  'https://overpass-api.de/api/interpreter,https://overpass.private.coffee/api/interpreter,https://overpass.kumi.systems/api/interpreter')
  .split(',').map((s) => s.trim()).filter(Boolean);

const TIMEOUT_MS = Number(process.env.OVERPASS_TIMEOUT_MS || 25000);
const QUERY_TIMEOUT_S = Math.max(10, Math.floor(TIMEOUT_MS / 1000) - 2);

// POIs are stable; cache a day.
const cache = new TtlCache({ ttlMs: 24 * 60 * 60 * 1000, max: 500 });

// Our safety categories and the OSM selectors that populate them. Order matters
// for classify(): the first matching rule wins.
const CATEGORY_RULES = [
  { category: 'Police', test: (t) => t.amenity === 'police' },
  { category: 'Hospitals', test: (t) => t.amenity === 'hospital' },
  { category: 'Clinics', test: (t) => t.amenity === 'clinic' || t.healthcare === 'clinic' },
  { category: 'Pharmacies', test: (t) => t.amenity === 'pharmacy' },
  { category: 'Metro', test: (t) => t.station === 'subway' || t.railway === 'subway_entrance' },
  { category: 'Railway', test: (t) => t.railway === 'station' },
  { category: 'Bus Stops', test: (t) => t.amenity === 'bus_station' || t.highway === 'bus_stop' },
  { category: 'Petrol Stations', test: (t) => t.amenity === 'fuel' }
];

// The Overpass statements that fetch every category. `{AROUND}` is substituted
// with the around-filter body (a radius + point, or a radius + polyline).
const SELECTORS = [
  'nwr["amenity"="police"]({AROUND})',
  'nwr["amenity"="hospital"]({AROUND})',
  'nwr["amenity"="clinic"]({AROUND})',
  'nwr["healthcare"="clinic"]({AROUND})',
  'nwr["amenity"="pharmacy"]({AROUND})',
  'nwr["station"="subway"]({AROUND})',
  'node["railway"="subway_entrance"]({AROUND})',
  'nwr["railway"="station"]({AROUND})',
  'nwr["amenity"="bus_station"]({AROUND})',
  'nwr["amenity"="fuel"]({AROUND})'
];

function classify(tags = {}) {
  for (const rule of CATEGORY_RULES) {
    if (rule.test(tags)) return rule.category;
  }
  return null;
}

const MAX_RESULTS = Number(process.env.OVERPASS_MAX_RESULTS || 200);

function buildQuery(aroundBody) {
  const body = SELECTORS.map((s) => '  ' + s.replace('{AROUND}', aroundBody) + ';').join('\n');
  return `[out:json][timeout:${QUERY_TIMEOUT_S}];\n(\n${body}\n);\nout tags center ${MAX_RESULTS};`;
}

const MAX_ROUNDS = Number(process.env.OVERPASS_ROUNDS || 2);

async function tryMirror(url, query) {
  const res = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'data=' + encodeURIComponent(query)
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  const text = await res.text();
  // Overpass returns an HTML page on runtime/backend errors.
  if (!text.trim().startsWith('{')) throw new Error('Overpass non-JSON response');
  const data = JSON.parse(text);
  if (!Array.isArray(data.elements)) throw new Error('Overpass malformed response');
  return data.elements;
}

// Run a query against the mirrors (in order), retrying the whole list up to
// MAX_ROUNDS times — the public endpoints are individually flaky.
async function runOverpass(query) {
  let lastErr;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    for (const url of OVERPASS_URLS) {
      try {
        return await tryMirror(url, query);
      } catch (err) {
        lastErr = err;
      }
    }
  }
  throw lastErr || new Error('All Overpass mirrors failed');
}

// Convert raw OSM elements into our facility objects. Phone/opening-hours/
// address are taken ONLY from real OSM tags — never invented.
export function parseElements(elements) {
  const out = [];
  const seen = new Set();
  for (const el of elements || []) {
    const tags = el.tags || {};
    const category = classify(tags);
    if (!category) continue;
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat == null || lng == null) continue;

    const key = `${el.type}/${el.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const phone = tags.phone || tags['contact:phone'] || tags['phone:mobile'] || null;
    const openingHours = tags.opening_hours || null;
    const addrParts = [
      tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'],
      tags['addr:city'], tags['addr:postcode']
    ].filter(Boolean);

    out.push({
      id: key,
      name: tags.name || tags['name:en'] || category.replace(/s$/, ''),
      category,
      lat: Number(lat),
      lng: Number(lng),
      phone,                                   // null when OSM has none (never invented)
      opening_hours: openingHours,
      is_open_24_7: openingHours ? /24\/7/.test(openingHours) : null, // null = unknown
      address: addrParts.length ? addrParts.join(', ') : (tags['addr:full'] || null),
      source: 'OpenStreetMap'
    });
  }
  return out;
}

// All facilities within `radiusM` of a point.
export async function facilitiesNearPoint(lat, lng, radiusM = 2500) {
  const key = `pt:${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}:${radiusM}`;
  return cache.wrap(key, async () => {
    const around = `around:${radiusM},${lat},${lng}`;
    const elements = await runOverpass(buildQuery(around));
    return parseElements(elements);
  });
}

// All facilities within `radiusM` of a route polyline (array of [lat,lng]).
export async function facilitiesAlongPolyline(polyline, radiusM = 500) {
  const thinned = downsamplePolyline(polyline, 80);
  if (!thinned.length) return [];
  // Cache key: rounded endpoints + length + radius (geometry is deterministic).
  const a = thinned[0], b = thinned[thinned.length - 1];
  const key = `ln:${a[0].toFixed(3)},${a[1].toFixed(3)}:${b[0].toFixed(3)},${b[1].toFixed(3)}:${thinned.length}:${radiusM}`;
  return cache.wrap(key, async () => {
    const flat = thinned.map((p) => `${p[0]},${p[1]}`).join(',');
    const around = `around:${radiusM},${flat}`;
    const elements = await runOverpass(buildQuery(around));
    return parseElements(elements);
  });
}

export const CATEGORIES = CATEGORY_RULES.map((r) => r.category);
