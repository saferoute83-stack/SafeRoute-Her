import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGraph, streetRoutes, streetGrid, allowedTurn } from '../src/osm/streets.js';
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

test('24/7 labels require unconditional mapped hours',()=>{
  const rows = parseElements(['24/7','24/7; PH off',null].map((hours,i)=>({
    type:'node',id:i+1,lat:13,lon:80,tags:{amenity:'pharmacy',opening_hours:hours}
  })));
  assert.deepEqual(rows.map(r=>r.is_open_24_7),[true,false,null]);
});

test('one-way endpoints accept arrivals only in the mapped direction and modes',()=>{
  // A → B, and C → D in a separate component. No street within snap radius of another.
  const graph = {nodes:4,bounds:[12.99,79.99,13.02,80.02],lngScale:.108,
    offsets:[0,1,1,2,2],coords:[13000000,80000000,13000000,80005000,
      13010000,80000000,13010000,80005000],
    edges:[1,1,(30<<4)|5,3,2,(30<<4)|7],names:['Test'],restrictions:new Map()};
  graph.grid = streetGrid(graph);
  const a=[13,80], b=[13,80.005];
  for (const mode of ['car','walk']) {
    const routes=streetRoutes(graph,a,b,mode);
    assert.equal(routes.length,1);
    assert.deepEqual(routes[0].coordinates,[a,b]);
    assert.deepEqual(streetRoutes(graph,b,a,mode),[]);
    assert.deepEqual(streetRoutes(graph,a,[13.01,80.005],mode),[]);
  }
  assert.deepEqual(streetRoutes(graph,a,b,'two_wheeler'),[]);
});

test('Salem routes can diverge locally without moving endpoints or taking excessive detours',()=>{
  const graph = readGraph(new URL('../src/osm/data/salem.bin.gz',import.meta.url));
  const a=[11.652411,78.145684], b=[11.667507,78.124667];
  for(const mode of ['car','two_wheeler']) {
    const routes=streetRoutes(graph,a,b,mode);
    assert.equal(routes.length,3);
    assert.equal(new Set(routes.map(r=>JSON.stringify(r.coordinates))).size,3);
    for (const r of routes) {
      assert.ok(r.durationSec<=routes[0].durationSec*1.5);
      assert.deepEqual(r.coordinates[0],routes[0].coordinates[0]);
      assert.deepEqual(r.coordinates.at(-1),routes[0].coordinates.at(-1));
    }
  }
});

test('repeated graph searches across modes never reuse an earlier path or invent a detour',()=>{
  const count=16;
  const graph={nodes:count,bounds:[12.99,79.99,13.02,80.1],lngScale:.108,
    offsets:[],coords:[],edges:[],names:['Single street'],restrictions:new Map()};
  for(let i=0;i<count;i++) {
    graph.coords.push(13000000,80000000+i*4000);
    graph.offsets.push(i);
    if(i+1<count) graph.edges.push(i+1,1,(30<<4)|(i===6?5:7));
  }
  graph.offsets.push(count-1);
  graph.grid=streetGrid(graph);
  for(let i=0;i<60;i++) {
    assert.equal(streetRoutes(graph,[13,80],[13,80.06],'car').length,1);
    assert.equal(streetRoutes(graph,[13,80],[13,80.06],'two_wheeler').length,0);
    assert.equal(streetRoutes(graph,[13,80.06],[13,80],'walk').length,0);
  }
});

test('two shared corridors can yield a third legal path within the detour budget', async () => {
  const {trips} = await import('../../tests/regional-trips.mjs');
  const {supportCells} = await import('../src/osm/regional.js');
  loadSupportIndex();
  for (const city of ['Rameswaram','Ramagundam','Raichur','Tenkasi']) {
    const [,a,b] = trips.find(([name])=>name===city);
    const g = readGraph(new URL('../src/osm/data/'+city.toLowerCase()+'.bin.gz',import.meta.url));
    const cells = supportCells(g.bounds);
    const nodes = new Map();
    for (let i=0; i<g.nodes; i++) nodes.set([g.coords[2*i]/1e6,g.coords[2*i+1]/1e6].join(),i);
    for (const [name,bit] of [['car',4],['two_wheeler',2]]) {
      const routes = streetRoutes(g,a,b,name,cells);
      assert.equal(routes.length,3,city+' '+name);
      assert.equal(new Set(routes.map(r=>JSON.stringify(r.coordinates))).size,3);
      for (const r of routes) {
        assert.ok(r.durationSec<=routes[0].durationSec*1.5 && r.distanceKm<=routes[0].distanceKm*1.5);
        assert.deepEqual(r.coordinates[0],routes[0].coordinates[0]);
        assert.deepEqual(r.coordinates.at(-1),routes[0].coordinates.at(-1));
        const ids = r.coordinates.map(p=>nodes.get(p.join()));
        assert.equal(new Set(ids).size,ids.length,'no loops');
        let incoming = [null];
        for (let i=1; i<ids.length; i++) {
          const from=ids[i-1], to=ids[i], ways=[];
          for (let k=3*g.offsets[from]; k<3*g.offsets[from+1]; k+=3) {
            const way = g.edges[k+1];
            if (g.edges[k]===to && (g.edges[k+2]&bit) &&
                incoming.some(prev=>prev===null||allowedTurn(g,from,prev,way,bit))) ways.push(way);
          }
          assert.ok(ways.length,city+' '+name+' mapped turn at step '+i);
          incoming = ways;
        }
      }
    }
  }
});
