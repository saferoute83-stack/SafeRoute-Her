// Real road-network routing via OSRM (Open Source Routing Machine).
// Defaults to the public demo server; override with OSRM_URL / OSRM_PROFILE.
// The demo server only offers the driving profile.

import { TtlCache } from './cache.js';
import { USER_AGENT } from './http.js';

const OSRM_URL = (process.env.OSRM_URL || 'https://router.project-osrm.org').replace(/\/$/, '');
const OSRM_PROFILE = process.env.OSRM_PROFILE || 'driving';
const TIMEOUT_MS = Number(process.env.OSRM_TIMEOUT_MS || 8000);

export const TRAVEL_MODES = ['car', 'two_wheeler', 'walk'];

export function resolveMode(raw) {
  const mode = TRAVEL_MODES.includes(raw) ? raw : 'car';
  if (mode === 'car') return { mode, url: OSRM_URL, profile: OSRM_PROFILE, exact: true };
  const walking = mode === 'walk';
  const dedicated = process.env[walking ? 'OSRM_WALK_URL' : 'OSRM_MOTORCYCLE_URL']?.replace(/\/$/, '');
  const profile = walking ? (process.env.OSRM_WALK_PROFILE || 'foot') : 'motorcycle';
  if (dedicated && dedicated !== OSRM_URL && (!walking || /^(foot|walk|pedestrian|walking)$/.test(profile)))
    return { mode, url: dedicated, profile, exact: true };
  const url = process.env.VALHALLA_URL?.replace(/\/$/, '') || '';
  return { mode, url, profile: walking ? 'pedestrian' : 'motorcycle', valhalla: true, exact: !!url };
}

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
        // maneuver.location is [lng, lat]; expose [lat, lng] so the client's
        // turn-by-turn engine can match the user's position to this maneuver.
        const loc = Array.isArray(m.location) && m.location.length === 2
          ? [round5(m.location[1]), round5(m.location[0])]
          : null;
        steps.push({
          text: `${m.type || 'proceed'} ${m.modifier || ''}${name ? ' onto ' + name : ''}`.replace(/\s+/g, ' ').trim(),
          distance: `${Math.round(s.distance || 0)} m`,
          distanceM: Math.round(s.distance || 0), // numeric step length for ETA / step advance
          location: loc,                          // [lat,lng] of the maneuver, or null
          street: name
        });
      }
    }
  }
  return {
    distanceKm: Number(((r.distance || 0) / 1000).toFixed(2)),
    durationSec: r.duration,
    durationMin: Math.max(1, Math.round((r.duration || 0) / 60)),
    coordinates,
    steps,
    firstManeuver: steps[0] || null
  };
}

// Fetch route alternatives between start and end ([lat,lng] each).
// Returns an array of normalized routes (1..N). Throws on failure (caller
// decides how to degrade — we never fabricate a route).
export async function fetchRouteAlternatives(start, end, { alternatives = true, profile = OSRM_PROFILE, url: server = OSRM_URL } = {}) {
  const coords = `${start[1]},${start[0]};${end[1]},${end[0]}`;
  const key = `${server}|${profile}:${coords}:${alternatives ? 'alt' : 'one'}`;
  return cache.wrap(key, async () => {
    const url = `${server}/route/v1/${profile}/${coords}` +
      `?overview=full&geometries=geojson&steps=true&alternatives=${alternatives ? 'true' : 'false'}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    if (data.code !== 'Ok' || !Array.isArray(data.routes) || data.routes.length === 0) {
      throw new Error(`OSRM: ${data.code || 'no route'}`);
    }
    const routes = data.routes.filter(r => Number.isFinite(r.distance) && r.distance > 0 &&
      Number.isFinite(r.duration) && r.duration > 0 && r.geometry?.coordinates?.length >= 2 &&
      r.geometry.coordinates.every(([x, y]) => Number.isFinite(x) && Math.abs(x) <= 180 &&
        Number.isFinite(y) && Math.abs(y) <= 90)).map(normalizeRoute);
    if (!routes.length) throw Error('No valid route geometry');
    return routes;
  });
}
