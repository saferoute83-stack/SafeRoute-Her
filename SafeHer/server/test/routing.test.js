// Phase 7 — route-calculation regression tests.
//
// These are DETERMINISTIC: global.fetch is stubbed with a canned OSRM payload,
// so they exercise the real request-building + normalization pipeline at real
// Indian coordinates without depending on the live OSRM service (which would
// make CI flaky). They also cover external-API-downtime handling.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { fetchRouteAlternatives, resolveMode } = await import('../src/osm/osrm.js');

// Real coordinates [lat, lng].
const CHENNAI_CENTRAL = [13.0827, 80.2757];
const CHENNAI_AIRPORT = [12.9941, 80.1709];
const BENGALURU = [12.9716, 77.5946];
const MUMBAI = [19.0760, 72.8777];

// Build a minimal but realistic OSRM /route response for a pair of points.
function osrmResponse({ distance, duration, from, to }) {
  return {
    code: 'Ok',
    routes: [{
      distance,          // metres
      duration,          // seconds
      geometry: { coordinates: [[from[1], from[0]], [to[1], to[0]]] }, // [lng,lat]
      legs: [{
        steps: [
          { distance: distance * 0.4, name: 'Poonamallee High Rd', maneuver: { type: 'depart', modifier: '', location: [from[1], from[0]] } },
          { distance: distance * 0.6, name: 'GST Rd', maneuver: { type: 'turn', modifier: 'left', location: [to[1], to[0]] } },
          { distance: 0, name: '', maneuver: { type: 'arrive', location: [to[1], to[0]] } }
        ]
      }]
    }]
  };
}

// Install a fetch stub for the duration of one call; always restore.
async function withFetch(stub, fn) {
  const original = global.fetch;
  global.fetch = stub;
  try { return await fn(); }
  finally { global.fetch = original; }
}

test('route calc: Chennai Central → Airport normalizes distance, ETA and turn-by-turn steps', async () => {
  const routes = await withFetch(
    async () => ({ ok: true, json: async () => osrmResponse({ distance: 18400, duration: 2100, from: CHENNAI_CENTRAL, to: CHENNAI_AIRPORT }) }),
    () => fetchRouteAlternatives(CHENNAI_CENTRAL, CHENNAI_AIRPORT, { alternatives: false })
  );
  assert.equal(routes.length, 1);
  const r = routes[0];
  assert.equal(r.distanceKm, 18.4, 'metres → km, 2dp');
  assert.equal(r.durationMin, 35, 'seconds → minutes');
  // Real maneuver steps are surfaced, each with a numeric length and [lat,lng].
  assert.ok(r.steps.length >= 2);
  assert.equal(typeof r.steps[0].distanceM, 'number');
  assert.ok(Array.isArray(r.steps[0].location) && r.steps[0].location.length === 2);
  // Location is exposed as [lat,lng] (not OSRM's [lng,lat]).
  assert.ok(Math.abs(r.steps[0].location[0] - CHENNAI_CENTRAL[0]) < 0.01);
  assert.ok(Math.abs(r.steps[0].location[1] - CHENNAI_CENTRAL[1]) < 0.01);
});

test('route calc: works for other Indian cities (Bengaluru, Mumbai) with correct request URL', async () => {
  let calledUrl = '';
  const routes = await withFetch(
    async (url) => { calledUrl = url; return { ok: true, json: async () => osrmResponse({ distance: 9000, duration: 1500, from: BENGALURU, to: MUMBAI }) }; },
    () => fetchRouteAlternatives(BENGALURU, MUMBAI, { alternatives: true })
  );
  // OSRM expects lng,lat;lng,lat ordering in the path.
  assert.ok(calledUrl.includes(`${BENGALURU[1]},${BENGALURU[0]};${MUMBAI[1]},${MUMBAI[0]}`), 'coords are lng,lat ordered');
  assert.ok(calledUrl.includes('alternatives=true'));
  assert.equal(routes[0].distanceKm, 9);
});

test('route calc: two_wheeler and car both use the driving network (free OSRM has no bike profile)', () => {
  assert.equal(resolveMode('car').profile, resolveMode('two_wheeler').profile);
  assert.equal(resolveMode('car').exact, true);
});

test('resilience: an OSRM HTTP error is surfaced, not silently turned into a fake route', async () => {
  await assert.rejects(
    () => withFetch(
      async () => ({ ok: false, status: 503, json: async () => ({}) }),
      () => fetchRouteAlternatives([1.0, 1.0], [2.0, 2.0])
    ),
    /OSRM HTTP 503/
  );
});

test('resilience: a network outage (fetch throws) rejects rather than fabricating a route', async () => {
  await assert.rejects(
    () => withFetch(
      async () => { throw new Error('network down'); },
      () => fetchRouteAlternatives([3.0, 3.0], [4.0, 4.0])
    ),
    /network down/
  );
});

test('resilience: OSRM "NoRoute" code is treated as no route, never a fabricated one', async () => {
  await assert.rejects(
    () => withFetch(
      async () => ({ ok: true, json: async () => ({ code: 'NoRoute', routes: [] }) }),
      () => fetchRouteAlternatives([5.0, 5.0], [6.0, 6.0])
    ),
    /OSRM: NoRoute/
  );
});
