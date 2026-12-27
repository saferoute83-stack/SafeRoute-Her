import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGraph, streetRoutes, allowedTurn } from '../src/osm/streets.js';
import { loadSupportIndex, regionalFacilities } from '../src/osm/regional.js';
import { facilitiesNearPoint, parseElements } from '../src/osm/overpass.js';

test('Chennai network has distinct connected alternatives with real maneuvers in every mode', () => {
  const graph = readGraph();
  const origin = [13.085,80.211], end = [13.0827,80.2707];
  const results = {};
  for (const mode of ['car','two_wheeler','walk']) {
    const routes = streetRoutes(graph,origin,end,mode);
    assert.equal(routes.length,3);
    assert.equal(new Set(routes.map(r=>JSON.stringify(r.coordinates))).size,3);
    assert.ok(routes.every(r=>r.distanceKm>5 && r.distanceKm<13 && r.steps.length>2));
    for (const route of routes) {
      assert.deepEqual(route.coordinates[0],route.steps[0].location);
      assert.deepEqual(route.coordinates.at(-1),route.steps.at(-1).location);
      assert.ok(route.steps.every(s=>s.text && s.distanceM>=0));
    }
    results[mode] = routes;
  }
  assert.ok(results.walk[0].durationMin > results.car[0].durationMin);
  assert.notDeepEqual(results.walk[0].coordinates,results.car[0].coordinates);
  assert.deepEqual(streetRoutes(graph,[28.6,77.2],[28.7,77.3],'walk'),[]);
});

test('turn limits are scoped to the relevant junction and travel mode', () => {
  const graph={restrictions:new Map([[1,[
    {at:3,to:2,modes:2,only:false}, {at:4,to:5,modes:4,only:true}
  ]]])};
  assert.equal(allowedTurn(graph,3,1,2,2),false);
  assert.equal(allowedTurn(graph,3,1,2,1),true);
  assert.equal(allowedTurn(graph,4,1,2,4),false);
  assert.equal(allowedTurn(graph,4,1,5,4),true);
});

test('regional index supplies nearby results without remote calls or leaked coordinates', async t=>{
  t.mock.method(globalThis,'fetch',async()=>{ throw Error('No external calls allowed'); });
  const data=readGraph();
  t.mock.method(Date,'now',()=>Date.parse(data.date)+86400000);
  loadSupportIndex();
  assert.equal(regionalFacilities([[51.5,0]],1000),null);
  const results=await facilitiesNearPoint(13.085,80.211);
  assert.ok(results.asOf);
  for (const category of ['Police','Hospitals','Metro','Pharmacies'])
    assert.ok(results.some(f=>f.category===category));
  assert.equal(new Set(results.map(f=>f.id)).size,results.length);
});

test('a metro entrance is not a station, and named way/point duplicates count once',()=>{
  const results=parseElements([
    {type:'node',id:1,lat:13,lon:80,tags:{railway:'subway_entrance'}},
    {type:'node',id:2,lat:13,lon:80,tags:{station:'subway',name:'Main'}},
    {type:'way',id:3,center:{lat:13.00001,lon:80},tags:{railway:'station',subway:'yes',name:'Main Metro Station'}},
    {type:'node',id:4,lat:13,lon:80,tags:{healthcare:'pharmacy'}}
  ]);
  assert.deepEqual(results.map(r=>r.category),['Metro','Pharmacies']);
});

test('tied support scores use precise travel times then distance',async()=>{
  const { rankBySafety } = await import('../src/osm/safety.js');
  const all = [{score:51,durationSec:629,distanceKm:2},{score:51,durationSec:612,distanceKm:3},
    {score:51,durationSec:612,distanceKm:2.8}];
  assert.deepEqual(rankBySafety(all),[all[2],all[1],all[0]]);
});
