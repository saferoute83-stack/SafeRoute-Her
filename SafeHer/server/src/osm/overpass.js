// Real points-of-interest (police, hospitals, pharmacies, transit, fuel) via
// the Overpass API over OpenStreetMap data.
//
// The public Overpass endpoints are frequently overloaded, so we try a list of
// mirrors in order (OVERPASS_URLS, comma-separated) and cache results for a day.
// A point lookup can fall back to Photon. Route scoring always requires
// a successful corridor query and never infers counts from nearby places.

import { regionalFacilities } from './regional.js';
import { TtlCache } from './cache.js';
import { USER_AGENT, fetchJson } from './http.js';
import { downsamplePolyline, haversineMeters } from './geo.js';

const customMirrors = Boolean(process.env.OVERPASS_URLS);
const OVERPASS_URLS = (process.env.OVERPASS_URLS || 'https://overpass.private.coffee/api/interpreter')
  .split(',').map((s) => s.trim()).filter(Boolean);
const ASIA_URL = 'https://ovp.dresel.systems/api-as/interpreter';
let regionalRequests = 0;

const TIMEOUT_MS = Number(process.env.OVERPASS_TIMEOUT_MS || 25000);
const QUERY_TIMEOUT_S = Math.max(10, Math.floor(TIMEOUT_MS / 1000) - 2);

// POIs are stable; cache a day.
const cache = new TtlCache({ ttlMs: 24 * 60 * 60 * 1000, max: 500 });

// Our safety categories and the OSM selectors that populate them. Order matters
// for classify(): the first matching rule wins.
const CATEGORY_RULES = [
  { category: 'Police', test: (t) => t.amenity === 'police' },
  { category: 'Hospitals', test: (t) => t.amenity === 'hospital' || t.healthcare === 'hospital' },
  { category: 'Clinics', test: (t) => t.amenity === 'clinic' || t.healthcare === 'clinic' },
  { category: 'Pharmacies', test: (t) => t.amenity === 'pharmacy' || t.healthcare === 'pharmacy' },
  { category: 'Metro', test: (t) => t.station === 'subway' || (t.railway === 'station' && t.subway === 'yes') },
  { category: 'Railway', test: (t) => t.railway === 'station' || t.railway === 'halt' },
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
  'nwr["healthcare"="hospital"]({AROUND})',
  'nwr["healthcare"="pharmacy"]({AROUND})',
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

const MAX_RESULTS = Number(process.env.OVERPASS_MAX_RESULTS || 600);

function buildQuery(aroundBody) {
  const body = SELECTORS.map((s) => '  ' + s.replace('{AROUND}', aroundBody) + ';').join('\n');
  return `[out:json][timeout:${QUERY_TIMEOUT_S}];\n(\n${body}\n);\nout center ${MAX_RESULTS};`;
}

const MAX_ROUNDS = Number(process.env.OVERPASS_ROUNDS || 1);

async function tryMirror(url, query, signal) {
  const res = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: 'data=' + encodeURIComponent(query)
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  const text = await res.text();
  // Overpass returns an HTML page on runtime/backend errors.
  if (!text.trim().startsWith('{')) throw new Error('Overpass non-JSON response');
  const data = JSON.parse(text);
  if (data.remark || !Array.isArray(data.elements)) throw new Error('Overpass malformed response');
  return data.elements;
}

// Run a query against the mirrors (in order), retrying the whole list up to
// MAX_ROUNDS times — the public endpoints are individually flaky.
async function runOverpass(query, budgetMs = 12000) {
  // Bound the whole lookup, including retries, so a stalled mirror cannot
  // prevent displaying a route or trying another source of nearby places.
  const signal = AbortSignal.timeout(budgetMs);
  let lastErr;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    for (const url of OVERPASS_URLS) {
      try {
        signal.throwIfAborted();
        return await tryMirror(url, query, signal);
      } catch (err) {
        if (signal.aborted) throw err;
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
  const named = new Map();
  for (const el of elements || []) {
    const tags = el.tags || {};
    const category = classify(tags);
    if (!category) continue;
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat == null || lng == null || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) continue;

    const key = `${el.type}/${el.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    // Merge a named building and its POI, but keep unnamed places distinct.
    const name = (tags.name || tags['name:en'] || '').trim();
    const normalized = name.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]+/gu,' ').trim();
    const identity = category + '/' + (category === 'Metro'
      ? normalized.replace(/ (?:metro(?: station)?|subway station)$/, '') : normalized);
    if (normalized) {
      const points = named.get(identity) || [];
      if (points.some(p => haversineMeters(lat,lng,p[0],p[1]) < (category === 'Metro' ? 160 : 35))) continue;
      points.push([lat,lng]);
      named.set(identity, points);
    }
    const phone = tags.phone || tags['contact:phone'] || tags['phone:mobile'] || null;
    const openingHours = tags.opening_hours || null;
    const addrParts = [
      tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'],
      tags['addr:city'], tags['addr:postcode']
    ].filter(Boolean);

    out.push({
      id: key,
      name: name || ({ Pharmacies:'Pharmacy', 'Bus Stops':'Bus stop' }[category] || category.replace(/s$/, '')),
      category,
      lat: Number(lat),
      lng: Number(lng),
      phone,                                   // null when OSM has none (never invented)
      opening_hours: openingHours,
      is_open_24_7: openingHours ? openingHours.trim() === '24/7' : null, // null = unknown
      address: addrParts.length ? addrParts.join(', ') : (tags['addr:full'] || null),
      source: 'OpenStreetMap'
    });
  }
  return out;
}

// Photon also indexes OpenStreetMap. Keep a configured private Overpass
// deployment private unless the operator explicitly enables a fallback.
const PHOTON_URL = process.env.PHOTON_URL ?? (customMirrors ? '' : 'https://photon.komoot.io');
const POI_TAGS = [
  'amenity:police', 'amenity:hospital', 'amenity:clinic', 'healthcare:clinic',
  'amenity:pharmacy', 'railway:station', 'railway:subway_entrance',
  'station:subway', 'amenity:bus_station', 'amenity:fuel'
];

async function photonFacilities(lat, lng, radiusM) {
  const url = new URL('reverse', PHOTON_URL.replace(/\/+$/, '') + '/');
  url.searchParams.set('lat', lat);
  url.searchParams.set('lon', lng);
  url.searchParams.set('radius', String(radiusM / 1000));
  url.searchParams.set('limit', '50');
  for (const tag of POI_TAGS) url.searchParams.append('osm_tag', tag);
  const data = await fetchJson(url.href, { timeoutMs: 6000 });
  if (!Array.isArray(data?.features)) throw new Error('Invalid nearby response');
  const elements = [];
  for (const feature of data.features) {
    const props = feature?.properties;
    const type = { N: 'node', W: 'way', R: 'relation' }[props?.osm_type];
    if (!type || !props.osm_id || feature.geometry?.type !== 'Point') continue;
    const [lon, lat] = feature.geometry.coordinates || [];
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (!POI_TAGS.includes(`${props.osm_key}:${props.osm_value}`)) continue;
    elements.push({
      type, id: props.osm_id, lat, lon,
      tags: {
        [props.osm_key]: props.osm_value,
        name: props.name, 'addr:street': props.street,
        'addr:suburb': props.locality, 'addr:city': props.city
      }
    });
  }
  return parseElements(elements);
}

const pendingAreas = new Map();

// Keep logs useful without writing a request URL, coordinates or provider body.
function failureCode(error) {
  const status = /^(?:Overpass )?HTTP (\d{3})$/.exec(error?.message)?.[1];
  if (status) return 'HTTP ' + status;
  if (error?.name === 'TimeoutError') return 'timeout';
  const code = error?.cause?.code;
  return typeof code === 'string' && /^[A-Z_]{2,40}$/.test(code) ? code : 'invalid response';
}

function inSouthAsia([lat,lng]) {
  return lat >= 5 && lat <= 37 && lng >= 60 && lng <= 98;
}

async function queryElements(query, regional, timeoutMs) {
  // The regional mirror serves the Asia extract and permits four concurrent
  // requests. Use it only for South Asian searches, never for a custom setup.
  if (!customMirrors && regional && regionalRequests < 4) {
    regionalRequests++;
    try {
      const elements = await tryMirror(ASIA_URL, query, AbortSignal.timeout(timeoutMs));
      if (elements.length) return elements;
    } catch (error) {
      console.warn('[nearby] Regional Overpass:', failureCode(error));
    } finally {
      regionalRequests--;
    }
  }
  return runOverpass(query, 3300);
}

// Bound memory separately from remote queries. The cache contains public
// OSM facilities for a padded grid cell, never a user's exact coordinates.
const localAreas = new TtlCache({ttlMs: 60000, max: 24});
export async function facilitiesNearPoint(lat, lng, radiusM = 2500) {
  const y = Number(lat).toFixed(3), x = Number(lng).toFixed(3);
  const key = `pt:${y},${x}:${radiusM}`;
  const area = await localAreas.wrap(key, () => {
    const local = regionalFacilities([[Number(y),Number(x)]], radiusM + 80);
    if (!local) return null;
    const places = { rows:parseElements(local.elements), date:local.date };
    // Avoid retaining very large citywide scans.
    return places.rows.length <= 800 ? places : null;
  });
  const local = area ? null : regionalFacilities([[lat,lng]], radiusM);
  if (area || local) {
    const rows = area?.rows ?? parseElements(local.elements);
    const hits = rows.filter(f => haversineMeters(lat,lng,f.lat,f.lng) <= radiusM);
    if (hits.length) return Object.assign(hits, { asOf: area?.date ?? local.date });
  }
  if (!pendingAreas.has(key)) {
    const pending = cache.wrap(key, async () => {
      const padded = radiusM + 80;
      try {
        const elements = await queryElements(buildQuery(`around:${padded},${y},${x}`),inSouthAsia([y,x]),3200);
        return Object.assign(parseElements(elements), { partial: elements.length >= MAX_RESULTS });
      } catch (error) {
        console.warn('[nearby] Overpass:', failureCode(error));
        if (!PHOTON_URL) throw error;
        try {
          return Object.assign(await photonFacilities(y, x, padded), { partial: true });
        } catch (fallbackError) {
          console.warn('[nearby] Photon:', failureCode(fallbackError));
          throw fallbackError;
        }
      }
    }).finally(() => pendingAreas.delete(key));
    pendingAreas.set(key, pending);
  }
  const facilities = await pendingAreas.get(key);
  const hits = facilities.filter(f => haversineMeters(lat, lng, f.lat, f.lng) <= radiusM);
  if (facilities.partial) Object.defineProperty(hits, 'partial', {value:true});
  return hits;
}

// All facilities within `radiusM` of a route polyline (array of [lat,lng]).
export async function facilitiesAlongPolyline(polyline, radiusM = 500) {
  const local = regionalFacilities(polyline, radiusM);
  if (local) return Object.assign(parseElements(local.elements), {asOf:local.date});
  const thinned = downsamplePolyline(polyline, 80);
  if (!thinned.length) return [];
  // Distinct alternatives can have the same endpoints and point count.
  const key = 'ln:' + radiusM + ':' + JSON.stringify(thinned);
  return cache.wrap(key, async () => {
    const flat = thinned.map((p) => `${p[0]},${p[1]}`).join(',');
    const around = `around:${radiusM},${flat}`;
    const elements = await queryElements(buildQuery(around),polyline.every(inSouthAsia),4000);
    const facilities = parseElements(elements);
    // The Overpass result limit can truncate a busy urban corridor.
    Object.defineProperty(facilities, 'truncated', {value: elements.length >= MAX_RESULTS});
    return facilities;
  });
}

// Union facility lists and drop repeats by stable OSM id (same facility can be
// returned by both the corridor query and a point-fallback query).
function unionById(lists) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const f of list || []) {
      if (seen.has(f.id)) continue;
      seen.add(f.id);
      out.push(f);
    }
  }
  return out;
}

// Pick up to `max` roughly evenly-spaced points along a polyline (always the
// first and last) so a corridor can be reconstructed from point queries.
function samplePoints(polyline, max = 5) {
  if (!Array.isArray(polyline) || polyline.length === 0) return [];
  if (polyline.length <= max) return polyline.slice();
  const out = [];
  const step = (polyline.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(polyline[Math.round(i * step)]);
  return out;
}

// Facilities along a route, resilient to a corridor-query failure.
//
// 1. Try the single corridor query (fast, exact).
// 2. If that throws, rebuild the corridor from a handful of point queries
//    (each of which has its own Photon fallback) and union the results.
// Returns { facilities, complete }:
//   complete=true  — the exact corridor query succeeded.
//   complete=false — assembled from point samples (good data, but a few gaps
//                    between samples are possible; callers must NOT read this
//                    as "zero facilities").
// Throws only when every source fails, so the caller can record the score as
// genuinely unknown (null) rather than zero.
export async function facilitiesAlongRouteResilient(polyline, radiusM = 500) {
  try {
    const facilities = await facilitiesAlongPolyline(polyline, radiusM);
    return { facilities, complete: !facilities.truncated, asOf: facilities.asOf };
  } catch (corridorErr) {
    console.warn('[route] corridor Overpass:', failureCode(corridorErr), '— falling back to point samples');
    const points = samplePoints(polyline, 2);
    const results = await Promise.allSettled(
      points.map(([lat, lng]) => facilitiesNearPoint(lat, lng, radiusM))
    );
    const ok = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (ok.length === 0) {
      // Every source failed — propagate so the route's score stays unknown.
      throw corridorErr;
    }
    return { facilities: unionById(ok), complete: false };
  }
}

export const CATEGORIES = CATEGORY_RULES.map((r) => r.category);
