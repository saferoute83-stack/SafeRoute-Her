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
