import { test } from 'node:test';
import assert from 'node:assert/strict';

import { haversineMeters, pointToPolylineMeters, downsamplePolyline, polylineLengthMeters } from '../src/osm/geo.js';
import { parseElements } from '../src/osm/overpass.js';
import { scoreRoute, facilitiesInCorridor, countByCategory, rankBySafety, getWeights, dedupeById } from '../src/osm/safety.js';
import { resolveMode, TRAVEL_MODES } from '../src/osm/osrm.js';

test('haversineMeters is ~0 for identical points and ~111km per degree lat', () => {
  assert.equal(Math.round(haversineMeters(13.08, 80.21, 13.08, 80.21)), 0);
  const km = haversineMeters(13.0, 80.0, 14.0, 80.0) / 1000;
  assert.ok(km > 110 && km < 112, `1° latitude ≈ 111km, got ${km}`);
});

test('pointToPolylineMeters: on-line is ~0, perpendicular offset is measured', () => {
  const line = [[13.00, 80.00], [13.00, 80.02]]; // east-west segment
  assert.ok(pointToPolylineMeters(13.00, 80.01, line) < 2, 'midpoint lies on the line');
  // ~0.009° latitude north ≈ 1km off the line.
  const off = pointToPolylineMeters(13.009, 80.01, line);
  assert.ok(off > 900 && off < 1100, `~1km offset expected, got ${off}`);
});

test('downsamplePolyline keeps endpoints and thins dense points', () => {
  const dense = [];
  for (let i = 0; i <= 100; i++) dense.push([13.0 + i * 0.00001, 80.0]); // ~1.1m steps
  const thin = downsamplePolyline(dense, 60);
  assert.deepEqual(thin[0], dense[0]);
  assert.deepEqual(thin[thin.length - 1], dense[dense.length - 1]);
  assert.ok(thin.length < dense.length, 'should remove near-duplicate points');
});

test('parseElements maps OSM tags to categories; never invents phone/hours', () => {
  const elements = [
    { type: 'node', id: 1, lat: 13.0, lon: 80.0, tags: { amenity: 'police', name: 'J4 Police', phone: '+91 44 111' } },
    { type: 'way', id: 2, center: { lat: 13.1, lon: 80.1 }, tags: { amenity: 'hospital', name: 'City Hosp', opening_hours: '24/7' } },
    { type: 'node', id: 3, lat: 13.2, lon: 80.2, tags: { amenity: 'pharmacy' } }, // unnamed, no phone
    { type: 'node', id: 4, lat: 13.3, lon: 80.3, tags: { amenity: 'cafe', name: 'Not a facility' } }, // ignored
    { type: 'node', id: 1, lat: 13.0, lon: 80.0, tags: { amenity: 'police', name: 'dup' } } // duplicate id
  ];
  const out = parseElements(elements);
  const byCat = Object.fromEntries(out.map((f) => [f.category, f]));
  assert.equal(out.length, 3, 'cafe ignored, duplicate deduped');
  assert.equal(byCat['Police'].phone, '+91 44 111');
  assert.equal(byCat['Hospitals'].is_open_24_7, true);
  assert.equal(byCat['Pharmacies'].phone, null, 'no phone tag -> null, never invented');
  assert.equal(byCat['Pharmacies'].is_open_24_7, null, 'no opening_hours -> unknown (null)');
  assert.ok(out.every((f) => f.source === 'OpenStreetMap'));
});

test('facilitiesInCorridor keeps only facilities within the corridor', () => {
  const line = [[13.00, 80.00], [13.00, 80.02]];
  const facs = [
    { category: 'Police', lat: 13.000, lng: 80.010 },   // on the line
    { category: 'Hospitals', lat: 13.009, lng: 80.010 } // ~1km away
  ];
  const within = facilitiesInCorridor(line, facs, 500);
  assert.equal(within.length, 1);
  assert.equal(within[0].category, 'Police');
  assert.ok(typeof within[0].corridor_distance_m === 'number');
});

test('scoreRoute weights police/hospitals highest and is bounded 0-100', () => {
  const line = [[13.00, 80.00], [13.00, 80.02]];
  const near = (n, cat) => Array.from({ length: n }, () => ({ category: cat, lat: 13.0, lng: 80.01 }));
  const safe = scoreRoute({ polyline: line, facilities: [...near(3, 'Police'), ...near(2, 'Hospitals')] });
  const meh = scoreRoute({ polyline: line, facilities: near(2, 'Bus Stops') });
  assert.ok(safe.score > meh.score, 'more police/hospitals => higher score');
  assert.ok(safe.score >= 0 && safe.score <= 100);
  assert.equal(safe.policeCount, 3);
  assert.equal(safe.hospitalCount, 2);
  const empty = scoreRoute({ polyline: line, facilities: [] });
  assert.equal(empty.score, 0);
});

test('rankBySafety orders by score desc, ties by shorter duration', () => {
  const ranked = rankBySafety([
    { score: 70, durationMin: 10 },
    { score: 90, durationMin: 20 },
    { score: 90, durationMin: 12 }
  ]);
  assert.equal(ranked[0].durationMin, 12); // 90 & faster
  assert.equal(ranked[2].score, 70);
});

test('getWeights returns police/hospital as the top weights by default', () => {
  const w = getWeights();
  assert.ok(w.Police >= w.Hospitals);
  assert.ok(w.Hospitals > w.Pharmacies);
  assert.ok(w.Police > w['Bus Stops']);
});

test('countByCategory tallies per category', () => {
  const counts = countByCategory([
    { category: 'Police' }, { category: 'Police' }, { category: 'Pharmacies' }
  ]);
  assert.equal(counts.Police, 2);
  assert.equal(counts.Pharmacies, 1);
});

// ---------------------------------------------------------------------------
// Phase 2 regressions: length-normalised scoring, dedup, geometry length.
// ---------------------------------------------------------------------------

test('polylineLengthMeters sums great-circle hops along the line', () => {
  const line = [[13.0, 80.00], [13.0, 80.02]]; // ~2.17 km east-west at lat 13
  const m = polylineLengthMeters(line);
  assert.ok(m > 2100 && m < 2250, `~2.17km expected, got ${m}`);
  assert.equal(polylineLengthMeters([[13, 80]]), 0, 'single point has no length');
});

test('scoreRoute is length-normalised: a longer route with MORE facilities but LOWER density does not win', () => {
  const police = (lng, id) => ({ id, category: 'Police', lat: 13.0, lng });

  // Short, dense route (~540 m) with 4 police tightly spaced.
  const shortLine = [[13.0, 80.000], [13.0, 80.005]];
  const shortFacs = [
    police(80.0007, 'n/1'), police(80.0020, 'n/2'),
    police(80.0033, 'n/3'), police(80.0046, 'n/4')
  ];
  const shortRoute = scoreRoute({ polyline: shortLine, facilities: shortFacs });

  // Long, sparse route (~4.3 km) with 6 police spread thin.
  const longLine = [[13.0, 80.000], [13.0, 80.040]];
  const longFacs = [
    police(80.003, 'n/5'), police(80.010, 'n/6'), police(80.017, 'n/7'),
    police(80.024, 'n/8'), police(80.031, 'n/9'), police(80.038, 'n/10')
  ];
  const longRoute = scoreRoute({ polyline: longLine, facilities: longFacs });

  assert.ok(longRoute.policeCount > shortRoute.policeCount, 'the long route really does have more facilities');
  assert.ok(shortRoute.density > longRoute.density, 'short route is denser (per km)');
  assert.ok(
    shortRoute.score > longRoute.score,
    `denser short route must score higher (short ${shortRoute.score} vs long ${longRoute.score})`
  );
});

test('scoreRoute exposes length-normalised fields and stays 0-100', () => {
  const line = [[13.0, 80.00], [13.0, 80.01]];
  const r = scoreRoute({ polyline: line, facilities: [
    { id: 'n/11', category: 'Police', lat: 13.0, lng: 80.005 }
  ] });
  assert.ok(r.lengthKm > 0, 'lengthKm computed');
  assert.ok(r.density >= 0 && Number.isFinite(r.density));
  assert.ok(r.densityScore >= 0 && r.densityScore <= 100);
  assert.ok(r.score >= 0 && r.score <= 100);
});

test('dedupeById collapses the same OSM id, keeps id-less items', () => {
  const list = [
    { id: 'node/1', category: 'Police', lat: 13, lng: 80 },
    { id: 'node/1', category: 'Police', lat: 13, lng: 80 },   // same id -> dropped
    { id: 'node/2', category: 'Hospitals', lat: 13, lng: 80 },
    { category: 'Pharmacies', lat: 13, lng: 80 },             // no id -> kept
    { category: 'Pharmacies', lat: 13, lng: 80 }              // no id -> kept
  ];
  const out = dedupeById(list);
  assert.equal(out.length, 4, 'one duplicate id removed, id-less kept');
});

test('scoreRoute does not double-count a facility returned twice (same id)', () => {
  const line = [[13.0, 80.00], [13.0, 80.02]];
  const dup = { id: 'node/42', category: 'Police', lat: 13.0, lng: 80.01 };
  const r = scoreRoute({ polyline: line, facilities: [dup, { ...dup }] });
  assert.equal(r.policeCount, 1, 'the same police station counted once');
});

// ---------------------------------------------------------------------------
// Phase 1 regressions: travel-mode resolution (honest, never fabricated).
// ---------------------------------------------------------------------------

test('resolveMode: motorcycle never substitutes car travel', () => {
  assert.equal(resolveMode('car').exact, true);
  const bike = resolveMode('two_wheeler');
  assert.equal(bike.profile, 'motorcycle');
  assert.equal(bike.exact, Boolean(bike.url));
});

test('resolveMode: unknown mode falls back to car', () => {
  assert.equal(resolveMode('rocket').mode, 'car');
  assert.equal(resolveMode(undefined).mode, 'car');
});

test('resolveMode: missing pedestrian routing is explicit', () => {
  const r = resolveMode('walk');
  assert.notEqual(r.profile, 'driving');
  assert.equal(r.exact, Boolean(r.url));
});

test('TRAVEL_MODES advertises exactly the three supported modes', () => {
  assert.deepEqual([...TRAVEL_MODES].sort(), ['car', 'two_wheeler', 'walk']);
});

test('support coverage follows distance rather than vertex density', () => {
  const facilities = [{category:'Police',lat:13,lng:80.0002}];
  const straight = [[13,80],[13,80.04]];
  const dense = [...Array.from({length:60},(_,i)=>[13,80+i*.00001]),straight[1]];
  const score = polyline=>scoreRoute({polyline,facilities});
  assert.equal(score(straight).coveragePct,score(dense).coveragePct);
  assert.ok(score(dense).coveragePct<20 && score(dense).coveragePct>0);
});

test('equally numerous but distant facilities have less weight', () => {
  const score = lat=>scoreRoute({polyline:[[13,80],[13,80.02]],facilities:[{lat,lng:80.01,category:'Police'}]});
  const close = score(13), far = score(13.004);
  assert.equal(close.policeCount,far.policeCount);
  assert.ok(close.score>far.score);
});
