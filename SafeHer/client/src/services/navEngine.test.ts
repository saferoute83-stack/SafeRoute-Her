import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  haversineMeters,
  cumulativeDistances,
  snapToRoute,
  stepStartDistances,
  currentStepIndex,
  computeNavState,
  formatDistance,
  type NavRoute,
  type LatLng
} from './navEngine.ts';

// A simple ~2.2 km east-west route at lat 13 with three maneuvers.
const COORDS: LatLng[] = [
  [13.0, 80.000],
  [13.0, 80.005],
  [13.0, 80.010],
  [13.0, 80.015],
  [13.0, 80.020]
];
const ROUTE: NavRoute = {
  coordinates: COORDS,
  distanceKm: 2.17,
  durationMin: 6,
  steps: [
    { text: 'head east onto Start Rd', distanceM: 1084, location: [13.0, 80.000] },
    { text: 'turn right onto Mid Rd', distanceM: 1085, location: [13.0, 80.010] },
    { text: 'arrive at destination', distanceM: 0, location: [13.0, 80.020] }
  ]
};

test('haversineMeters matches ~111 km per degree of latitude', () => {
  assert.equal(Math.round(haversineMeters(13, 80, 13, 80)), 0);
  const km = haversineMeters(13, 80, 14, 80) / 1000;
  assert.ok(km > 110 && km < 112, `got ${km}`);
});

test('cumulativeDistances is monotonic and ends at the total length', () => {
  const cum = cumulativeDistances(COORDS);
  assert.equal(cum[0], 0);
  for (let i = 1; i < cum.length; i++) assert.ok(cum[i] > cum[i - 1]);
  assert.ok(cum[cum.length - 1] > 2100 && cum[cum.length - 1] < 2250);
});

test('snapToRoute: a point on the line snaps with ~0 offset and correct alongM', () => {
  const snap = snapToRoute([13.0, 80.010], COORDS);
  assert.ok(snap.distanceToRouteM < 2, 'on the line');
  // 80.010 is the midpoint -> ~half the ~2.17km route.
  assert.ok(snap.alongM > 1000 && snap.alongM < 1150, `alongM ~1084, got ${snap.alongM}`);
});

test('snapToRoute: an off-route point reports a real perpendicular distance', () => {
  // ~0.0045° north of the line ≈ 500 m off.
  const snap = snapToRoute([13.0045, 80.010], COORDS);
  assert.ok(snap.distanceToRouteM > 450 && snap.distanceToRouteM < 550, `~500m, got ${snap.distanceToRouteM}`);
});

test('stepStartDistances accumulate each step length from the start', () => {
  const starts = stepStartDistances(ROUTE.steps);
  assert.deepEqual(starts, [0, 1084, 2169]);
});

test('currentStepIndex advances as the user moves along the route', () => {
  const starts = stepStartDistances(ROUTE.steps);
  assert.equal(currentStepIndex(ROUTE.steps, 0, starts), 0);
  assert.equal(currentStepIndex(ROUTE.steps, 500, starts), 0);
  assert.equal(currentStepIndex(ROUTE.steps, 1100, starts), 1);
  assert.equal(currentStepIndex(ROUTE.steps, 2200, starts), 2);
});

test('computeNavState at the start: full distance, full ETA, first instruction', () => {
  const s = computeNavState(ROUTE, [13.0, 80.000]);
  assert.ok(s.remainingM > 2100 && s.remainingM < 2250);
  assert.equal(s.etaMin, 6);
  assert.equal(s.stepIndex, 0);
  assert.match(s.nextInstruction, /head east/);
  assert.equal(s.offRoute, false);
  assert.equal(s.arrived, false);
});

test('computeNavState at the midpoint: ~half remaining, ETA scaled to the REAL duration', () => {
  const s = computeNavState(ROUTE, [13.0, 80.010]);
  assert.ok(s.remainingM > 1000 && s.remainingM < 1150, `~half left, got ${s.remainingM}`);
  assert.equal(s.etaMin, 3, 'half of the 6-min OSRM duration');
  assert.equal(s.stepIndex, 1);
});

test('computeNavState flags off-route when far from the geometry', () => {
  const s = computeNavState(ROUTE, [13.01, 80.010]); // ~1.1 km north
  assert.equal(s.offRoute, true);
  assert.ok(s.distanceToRouteM > 1000);
});

test('computeNavState detects arrival within the arrival radius', () => {
  const s = computeNavState(ROUTE, [13.00005, 80.02001]); // a few metres from the end
  assert.equal(s.arrived, true);
  assert.equal(s.offRoute, false, 'arrival is never reported as off-route');
  assert.equal(s.remainingM, 0);
});

test('off-route and arrival thresholds are configurable', () => {
  const near = computeNavState(ROUTE, [13.0004, 80.010], { offRouteThresholdM: 60 }); // ~44 m off
  assert.equal(near.offRoute, false, '44 m is within a 60 m threshold');
  const strict = computeNavState(ROUTE, [13.0004, 80.010], { offRouteThresholdM: 20 });
  assert.equal(strict.offRoute, true, '44 m exceeds a 20 m threshold');
});

test('computeNavState is safe on an empty route', () => {
  const s = computeNavState({ coordinates: [], steps: [], distanceKm: 0, durationMin: 0 }, [13, 80]);
  assert.equal(s.arrived, false);
  assert.equal(s.remainingM, 0);
  assert.equal(s.stepIndex, -1);
});

test('formatDistance switches from metres to km', () => {
  assert.equal(formatDistance(120), '120 m');
  assert.equal(formatDistance(1500), '1.5 km');
});

test('finishing the road is distinct from reaching a requested pin', () => {
  const requestedDestination: LatLng = [13,80.021];
  const end = computeNavState(ROUTE,COORDS[COORDS.length-1],{requestedDestination});
  assert.equal(end.arrived,false);
  assert.equal(end.mappedEndOnly,true);
  const actual = computeNavState(ROUTE,requestedDestination,{requestedDestination});
  assert.equal(actual.arrived,true);
  assert.equal(actual.offRoute,false);
  assert.equal(actual.mappedEndOnly,false);
});
