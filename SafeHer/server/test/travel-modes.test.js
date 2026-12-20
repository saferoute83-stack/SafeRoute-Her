import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {valhallaRoute} from '../src/osm/valhalla.js';
import {TtlCache} from '../src/osm/cache.js';

process.env.OVERPASS_URLS = 'https://facilities.invalid/api';
process.env.OSRM_WALK_URL = '';
process.env.OSRM_MOTORCYCLE_URL = '';
process.env.VALHALLA_URL = '';
const {default: routes} = await import('../src/routes/routes.js');
const {facilitiesAlongPolyline} = await import('../src/osm/overpass.js');
function trip(profile) {
  return {status:0,units:'kilometers',summary:{length:0.414,time:282},legs:[{
    shape:'shs}Wa~z~wC`AkvA',maneuvers:[{travel_mode:profile==='pedestrian'?'pedestrian':'drive',
      travel_type:profile==='pedestrian'?'foot':profile,length:0.414,begin_shape_index:0,instruction:'Head east'}]
  }]};
}

test('directions require verified travel types and valid shape data', () => {
  assert.throws(()=>valhallaRoute(trip('car'),'motorcycle'));
  assert.throws(()=>valhallaRoute(trip('motorcycle'),'pedestrian'));
  const bad=trip('pedestrian');
  bad.legs[0].shape='~';
  assert.throws(()=>valhallaRoute(bad,'pedestrian'));
});

test('dedicated modes reject car fallback and preserve confirmed route lengths and maneuvers',async t=>{
  const app=express();
  app.use(routes);
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const fetchApp=globalThis.fetch;
  const requests=[];
  t.mock.method(globalThis,'fetch',async url=>{
    const target = new URL(url);
    if (target.hostname==='facilities.invalid') return Response.json({elements:[]});
    assert.equal(target.hostname,'router.invalid');
    const params=JSON.parse(target.searchParams.get('json'));
    requests.push(params.costing);
    const result=trip(params.costing);
    return Response.json({trip:result,alternates:[{trip:result}]});
  });
  const calculate=mode=>fetchApp('http://127.0.0.1:'+server.address().port+
    '/calculate?startLat=13.0848&startLng=80.214&endLat=13.085&endLng=80.224&mode='+mode);
  assert.equal((await calculate('unknown')).status,400);
  for(const m of ['walk','two_wheeler']){
    const response=await calculate(m);
    assert.equal(response.status,503);
    assert.equal((await response.json()).modeExact,false);
  }
  assert.deepEqual(requests,[]);
  process.env.VALHALLA_URL='https://router.invalid';
  for(const mode of ['walk','two_wheeler']){
    const r=await (await calculate(mode)).json();
    assert.equal(r.modeExact,true);
    assert.equal(r.modeApplied,mode==='walk'?'pedestrian':'motorcycle');
    assert.equal(r.routes.length,1);
    assert.equal(r.routes[0].isRecommended,false);
    assert.equal(r.routes[0].steps[0].distanceM,414);
    assert.ok(Math.abs(r.routes[0].waypoints[0][0]-13.0848)<0.001);
  }
  assert.deepEqual(requests,['pedestrian','motorcycle']);
});

test('corridors with equal endpoint and point counts never share facility data', async t => {
  let id=0;
  t.mock.method(globalThis,'fetch',async()=>Response.json({elements:[{type:'node',id:++id,
    tags:{amenity:'police'},lat:13,lon:80}]}));
  const a=await facilitiesAlongPolyline([[13,80],[13.1,80],[13.2,80]]);
  const b=await facilitiesAlongPolyline([[13,80],[13.1,80.1],[13.2,80]]);
  assert.notEqual(a[0].id,b[0].id);
});
test('concurrent requests share one lookup and failures are retriable', async()=>{
  const cache=new TtlCache();
  let count=0;
  const load=()=>cache.wrap('same',async()=>++count);
  assert.deepEqual(await Promise.all([load(),load(),load()]),[1,1,1]);
  await assert.rejects(cache.wrap('retry',async()=>{throw Error('busy');}));
  assert.equal(await cache.wrap('retry',async()=>2),2);
});
