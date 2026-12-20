import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.OVERPASS_URLS = 'https://overpass.test.invalid/query';
process.env.PHOTON_URL = 'https://poi.test.invalid';
process.env.OVERPASS_ROUNDS = '1';
const { facilitiesNearPoint, facilitiesAlongPolyline } = await import('../src/osm/overpass.js');

test('Nearby keeps coordinates for OpenStreetMap nodes and filters out distant results', async t => {
  let query;
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    query = new URLSearchParams(options.body).get('data');
    return Response.json({ elements: [
      { type: 'node', id: 1, lat: 13.081, lon: 80.27, tags: { amenity: 'pharmacy' } },
      { type: 'node', id: 2, lat: 13.25, lon: 80.27, tags: { amenity: 'police' } }
    ] });
  });
  const places = await facilitiesNearPoint(13.08, 80.27);
  assert.match(query, /out center /);
  assert.deepEqual(places.map(p => p.category), ['Pharmacies']);
});

test('an unavailable mirror falls back once per area and uses only mapped facilities', async t => {
  let attempts = 0;
  let fallback;
  const feature = (osm_id, osm_value, coordinates) => ({
    properties: { osm_type: 'N', osm_id, osm_key: 'amenity', osm_value, name: 'Test result' },
    geometry: { type: 'Point', coordinates }
  });
  t.mock.method(globalThis, 'fetch', async url => {
    attempts++;
    if (url.includes('overpass.test')) return new Response('<html>temporarily unavailable</html>');
    fallback = new URL(url);
    return Response.json({ features: [
      feature(1, 'hospital', [80.27, 13.101]),
      feature(1, 'hospital', [80.27, 13.101]),
      feature(2, 'restaurant', [80.27, 13.101]),
      feature(3, 'police', [80.27, 14.0]),
      feature(4, 'clinic', [null, null])
    ] });
  });
  const lookup = () => facilitiesNearPoint(13.10023, 80.27012);
  const [first, second] = await Promise.all([lookup(), lookup()]);
  assert.deepEqual(first, second);
  assert.deepEqual(await lookup(), first);
  assert.equal(attempts, 2);
  assert.equal(fallback.hostname, 'poi.test.invalid');
  assert.equal(fallback.searchParams.get('lat'), '13.100');
  assert.ok(fallback.searchParams.getAll('osm_tag').includes('amenity:police'));
  assert.equal(first.length, 1);
  assert.equal(first[0].category, 'Hospitals');
  assert.equal(first[0].phone, null);
  assert.equal(first[0].lat, 13.101);
});

test('failed requests can be retried and corridor scoring never uses point results', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(new URL(url).hostname);
    return new Response(null, { status: 503 });
  });
  await assert.rejects(facilitiesNearPoint(13.12, 80.27));
  await assert.rejects(facilitiesNearPoint(13.12, 80.27));
  await assert.rejects(facilitiesAlongPolyline([[13.12, 80.27], [13.13, 80.28]]));
  assert.deepEqual(requests, ['overpass.test.invalid', 'poi.test.invalid',
    'overpass.test.invalid', 'poi.test.invalid', 'overpass.test.invalid']);
});

// Import a fresh module with public defaults. All HTTP calls remain mocked.
delete process.env.OVERPASS_URLS;
delete process.env.PHOTON_URL;
const publicLookup = await import('../src/osm/overpass.js?public-defaults');

test('South Asian points use the regional data, other regions use global data', async t => {
  const hosts = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    hosts.push(new URL(url).hostname);
    const query = new URLSearchParams(options.body).get('data');
    const [, lat, lng] = query.match(/around:\d+,([\d.-]+),([\d.-]+)/);
    return Response.json({ elements: [
      { type: 'way', id: 3, center: { lat: +lat, lon: +lng }, tags: { amenity: 'hospital' } }
    ] });
  });
  assert.equal((await publicLookup.facilitiesNearPoint(13.08, 80.27))[0].category, 'Hospitals');
  assert.equal((await publicLookup.facilitiesNearPoint(51.5, -0.1))[0].category, 'Hospitals');
  assert.deepEqual(hosts, ['ovp.dresel.systems', 'overpass.private.coffee']);
});

test('regional failures fall through without logging locations or request details', async t => {
  const warnings = [];
  t.mock.method(console, 'warn', (...args) => warnings.push(args.join(' ')));
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('dresel.systems')) throw new Error('query with 13.12,80.24 in it');
    if (url.includes('private.coffee')) return new Response(null, { status: 503 });
    return Response.json({ features: [] });
  });
  assert.deepEqual(await publicLookup.facilitiesNearPoint(13.12, 80.24), []);
  assert.equal(warnings.length, 2);
  assert.match(warnings[1], /HTTP 503/);
  assert.doesNotMatch(warnings.join(' '), /13\.12|80\.24|query with/);
});

test('a fifth simultaneous request skips the busy regional mirror', async t => {
  const hosts = [];
  t.mock.method(globalThis, 'fetch', async url => {
    hosts.push(new URL(url).hostname);
    return Response.json({ elements: [
      { type: 'node', id: 4, lat: 13.171, lon: 80.27, tags: { amenity: 'police' } }
    ] });
  });
  const results = await Promise.all([13.17, 13.171, 13.172, 13.173, 13.174]
    .map(lat => publicLookup.facilitiesNearPoint(lat, 80.27)));
  assert.ok(results.every(matches => matches[0]?.category === 'Police'));
  assert.equal(hosts.filter(host => host === 'ovp.dresel.systems').length, 4);
  assert.equal(hosts.at(-1), 'overpass.private.coffee');
});

test('a South Asian route can use the same regional mirror as Nearby and recover through the global mirror', async t => {
  delete process.env.OVERPASS_URLS;
  const {facilitiesAlongRouteResilient} = await import('../src/osm/overpass.js?regional');
  const hosts = [];
  t.mock.method(globalThis,'fetch',async url => {
    hosts.push(new URL(url).hostname);
    if (hosts.length===2) return new Response(null,{status:503});
    return Response.json({elements:[{type:'node',id:21,lat:13.08,lon:80.27,tags:{amenity:'pharmacy'}}]});
  });
  for (const end of [13.09,13.10]) {
    const result = await facilitiesAlongRouteResilient([[13.08,80.27],[end,80.28]],500);
    assert.ok(result.complete);
    assert.equal(result.facilities.length,1);
  }
  assert.deepEqual(hosts,['ovp.dresel.systems','ovp.dresel.systems','overpass.private.coffee']);
});
