import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NOMINATIM_URL = 'https://primary.invalid';
process.env.PHOTON_URL = 'https://alternate.invalid';
const {geocode,reverseGeocode} = await import('../src/osm/nominatim.js');
const point = (lon,lat) => ({geometry:{type:'Point',coordinates:[lon,lat]},
  properties:{name:'Example Park',district:'Anna Nagar',city:'Chennai'}});

test('geocoding recovers with valid distinct points, approximate search bias and cached results', async t => {
  let requests = 0;
  t.mock.method(globalThis,'fetch',async href => {
    const u = new URL(href);
    requests++;
    if (u.hostname === 'primary.invalid') return new Response(null,{status:503});
    assert.equal(u.pathname,'/api/');
    assert.equal(u.searchParams.get('lat'),'13.08');
    assert.equal(u.searchParams.get('q'),'example');
    return Response.json({features:[point(80,97),point(80.21,13.08),point(80.21,13.08)]});
  });
  const params = {near:[13.08021,80.212]};
  const results = await geocode('example',params);
  assert.equal(results.length,1);
  assert.equal(results[0].lat,13.08);
  assert.equal(results[0].lng,80.21);
  assert.match(results[0].name,/Chennai/);
  assert.deepEqual(await geocode('example',params),results);
  assert.equal(requests,2);
});

test('reverse fallback rejects distant labels and keeps known streets local', async t => {
  t.mock.method(globalThis,'fetch',async href => {
    const u = new URL(href);
    if (u.hostname === 'primary.invalid') throw Error('offline');
    assert.equal(u.pathname,'/reverse');
    return Response.json({features:[point(80.21,13.08)]});
  });
  assert.equal((await reverseGeocode(13.08001,80.21)).city,'Chennai');
  assert.equal(await reverseGeocode(12,79),null);
});

test('primary results stay authoritative and both providers can fail without invented results', async t => {
  t.mock.method(globalThis,'fetch',async href => {
    if (new URL(href).searchParams.get('q') === 'primary') return Response.json([{display_name:'Known',lat:'12',lon:'80'}]);
    throw Error('offline');
  });
  assert.equal((await geocode('primary'))[0].name,'Known');
  await assert.rejects(geocode('missing'));
  await assert.rejects(reverseGeocode(10,70));
});

test('a public provider rate limit pauses both directions without issuing more lookups', async t => {
  process.env.NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
  const api = await import('../src/osm/nominatim.js?cooldown');
  let attempts = 0;
  t.mock.method(globalThis,'fetch',async href => {
    if (new URL(href).hostname === 'nominatim.openstreetmap.org') {
      attempts++;
      return new Response(null,{status:429});
    }
    return Response.json({features:[point(80.21,13.08)]});
  });
  assert.equal((await api.geocode('park')).length,1);
  assert.equal((await api.reverseGeocode(13.08,80.21)).city,'Chennai');
  assert.equal(attempts,1);
});

test('a distant primary reverse label is discarded in favour of a nearby point',async t=>{
  t.mock.method(globalThis,'fetch',async href => new URL(href).hostname==='primary.invalid'
    ? Response.json({display_name:'Far away',lat:'12',lon:'79',address:{city:'Distant'}})
    : Response.json({features:[point(80.22,13.085)]}));
  assert.equal((await reverseGeocode(13.085,80.22)).city,'Chennai');
});
