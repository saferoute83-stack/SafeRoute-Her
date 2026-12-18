// Real road-network routing via OSRM (Open Source Routing Machine).
// Defaults to the public demo server; override with OSRM_URL / OSRM_PROFILE.
// The demo server only offers the driving profile.

import { TtlCache } from './cache.js';
import { USER_AGENT } from './http.js';

const OSRM_URL = (process.env.OSRM_URL || 'https://router.project-osrm.org').replace(/\/$/, '');
const OSRM_PROFILE = process.env.OSRM_PROFILE || 'driving';
const TIMEOUT_MS = Number(process.env.OSRM_TIMEOUT_MS || 8000);

// Optional walking-capable OSRM server. The public demo server only offers the
// driving profile, so real pedestrian routing needs a separately configured
// deployment. When it is absent we DO NOT fabricate a walking route — we serve
// the real driving route and flag modeExact=false so the UI can say so.
const OSRM_WALK_URL = (process.env.OSRM_WALK_URL || '').replace(/\/$/, '');
const OSRM_WALK_PROFILE = process.env.OSRM_WALK_PROFILE || 'foot';

// Travel modes the API advertises. Motorised two-wheelers follow the driving
// road network, so they share the driving profile (real roads, real distance);
// walking uses a pedestrian profile when one is configured.
export const TRAVEL_MODES = ['car', 'two_wheeler', 'walk'];

// Resolve a requested travel mode to the OSRM server + profile that will serve
// it. `exact` is false only when we had to fall back to the driving network for
// a mode we cannot route natively (so the response can be honest about it).
export function resolveMode(raw) {
  const mode = TRAVEL_MODES.includes(String(raw)) ? String(raw) : 'car';
  if (mode === 'walk') {
    if (OSRM_WALK_URL) return { mode, url: OSRM_WALK_URL, profile: OSRM_WALK_PROFILE, exact: true };
    // No pedestrian router configured: degrade to the real driving route.
    return { mode, url: OSRM_URL, profile: OSRM_PROFILE, exact: false };
  }
  // car and two_wheeler both travel the driving road network.
  return { mode, url: OSRM_URL, profile: OSRM_PROFILE, exact: true };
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
    durationMin: Math.max(1, Math.round((r.duration || 0) / 60)),
    coordinates,
    steps,
    firstManeuver: steps[0] || { text: 'Head toward your destination', distance: '150 m' }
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
    return data.routes.map(normalizeRoute);
  });
}
