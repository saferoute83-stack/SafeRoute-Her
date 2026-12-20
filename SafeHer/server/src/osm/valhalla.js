// Configurable Valhalla instance. Never send labels, contact data or account IDs.
import { fetchJson } from './http.js';
import { TtlCache } from './cache.js';

const cache = new TtlCache({ ttlMs: 600000, max: 150 });
let nextRequest = 0;

// Valhalla returns latitude first, at six decimal places.
function decodeShape(encoded) {
  if (typeof encoded !== 'string' || encoded.length > 500000) throw Error('Invalid route shape');
  const path = [];
  let i = 0, lat = 0, lon = 0;
  function delta() {
    let value = 0;
    for (let factor = 1; factor <= 32 ** 6; factor *= 32) {
      const code = encoded.charCodeAt(i++) - 63;
      if (!(code >= 0 && code <= 63)) break;
      value += (code % 32) * factor;
      if (code < 32) return value % 2 ? -(value + 1) / 2 : value / 2;
    }
    throw Error('Bad polyline');
  }
  while (i < encoded.length) {
    lat += delta();
    lon += delta();
    if (Math.abs(lat) > 90000000 || Math.abs(lon) > 180000000) throw Error('Invalid coordinates');
    path.push([lat / 1e6, lon / 1e6]);
  }
  return path;
}

export function valhallaRoute(trip, profile) {
  if (trip?.status !== 0 || trip.units !== 'kilometers' || trip.legs?.length !== 1 ||
      !Number.isFinite(trip.summary?.length) || trip.summary.length <= 0 ||
      !Number.isFinite(trip.summary.time) || trip.summary.time <= 0) throw Error('Invalid trip');
  const leg = trip.legs[0];
  const coordinates = decodeShape(leg.shape);
  if (coordinates.length < 2 || !leg.maneuvers?.length) throw Error('Missing directions');
  const steps = leg.maneuvers.map(m => {
    const verified = profile === 'pedestrian'
      ? m.travel_mode === 'pedestrian' && m.travel_type === 'foot'
      : profile === 'motorcycle' && m.travel_mode === 'drive' && m.travel_type === 'motorcycle';
    const location = coordinates[m.begin_shape_index];
    if (!verified || !location || !m.instruction || !Number.isFinite(m.length) || m.length < 0)
      throw Error('Unverified maneuver');
    const distanceM = Math.round(m.length * 1000);
    return { text: m.instruction, distanceM, distance: distanceM + ' m', location, street: m.street_names?.[0] || '' };
  });
  return { distanceKm: trip.summary.length, durationMin: Math.max(1, Math.round(trip.summary.time / 60)),
    durationSec: trip.summary.time, coordinates, steps, firstManeuver: steps[0] };
}

export async function fetchValhalla(start, end, {profile, url}) {
  const request = JSON.stringify({ locations: [start, end].map(([lat, lon]) => ({lat, lon})),
    costing: profile, shape_format: 'polyline6', units: 'kilometers', alternates: 2 });
  return cache.wrap(url + request, async () => {
    const target = new URL(url + '/route');
    if (target.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(target.hostname))
      throw Error('Routing requires HTTPS');
    if (target.hostname.endsWith('.openstreetmap.de')) {
      if (Date.now() < nextRequest) throw Error('Router busy');
      nextRequest = Date.now() + 1050;
    }
    target.searchParams.set('json', request);
    const result = await fetchJson(target, {timeoutMs: 9500});
    const routes = [valhallaRoute(result.trip, profile)];
    for (const alt of result.alternates?.slice(0, 2) || []) {
      try { routes.push(valhallaRoute(alt.trip, profile)); } catch { /* discard unsupported alternatives */ }
    }
    return routes;
  });
}
