// Real road-network routing via OSRM (Open Source Routing Machine).
// Defaults to the public demo server; override with OSRM_URL / OSRM_PROFILE.
// The demo server only offers the driving profile.

import { TtlCache } from './cache.js';
import { USER_AGENT } from './http.js';

const OSRM_URL = (process.env.OSRM_URL || 'https://router.project-osrm.org').replace(/\/$/, '');
const OSRM_PROFILE = process.env.OSRM_PROFILE || 'driving';
const TIMEOUT_MS = Number(process.env.OSRM_TIMEOUT_MS || 8000);

// Routes between the same two points barely change; cache briefly.
const cache = new TtlCache({ ttlMs: 10 * 60 * 1000, max: 300 });

function round5(n) {
  return Number(n.toFixed(5));
}

// Turn an OSRM route object into our normalized shape.
function normalizeRoute(r) {
  const coordinates = (r.geometry?.coordinates || []).map((pt) => [round5(pt[1]), round5(pt[0])]);
  const steps = [];
  for (const leg of r.legs || []) {
    for (const s of leg.steps || []) {
      const m = s.maneuver || {};
      const name = s.name || '';
      if (name || m.type) {
        steps.push({
          text: `${m.type || 'proceed'} ${m.modifier || ''}${name ? ' onto ' + name : ''}`.replace(/\s+/g, ' ').trim(),
          distance: `${Math.round(s.distance || 0)} m`,
          street: name
        });
      }
    }
  }
  return {
    distanceKm: Number(((r.distance || 0) / 1000).toFixed(2)),
    durationMin: Math.max(1, Math.round((r.duration || 0) / 60)),
    coordinates,
    steps,
    firstManeuver: steps[0] || { text: 'Head toward your destination', distance: '150 m' }
  };
}

// Fetch route alternatives between start and end ([lat,lng] each).
// Returns an array of normalized routes (1..N). Throws on failure (caller
// decides how to degrade — we never fabricate a route).
export async function fetchRouteAlternatives(start, end, { alternatives = true } = {}) {
  const coords = `${start[1]},${start[0]};${end[1]},${end[0]}`;
  const key = `${OSRM_PROFILE}:${coords}:${alternatives ? 'alt' : 'one'}`;
  return cache.wrap(key, async () => {
    const url = `${OSRM_URL}/route/v1/${OSRM_PROFILE}/${coords}` +
      `?overview=full&geometries=geojson&steps=true&alternatives=${alternatives ? 'true' : 'false'}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    if (data.code !== 'Ok' || !Array.isArray(data.routes) || data.routes.length === 0) {
      throw new Error(`OSRM: ${data.code || 'no route'}`);
    }
    return data.routes.map(normalizeRoute);
  });
}
