// Manual, bounded release check. Public sample coordinates only. No account,
// tracking, messaging, provider load tests, retries or periodic invocation.
import { setTimeout as wait } from 'node:timers/promises';
import { strict as assert } from 'node:assert';
import { regions } from '../server/src/osm/regions.js';
import { trips, sampledCounts } from '../tests/regional-trips.mjs';

const expected = process.argv[2];
assert.match(expected || '',/^[a-f0-9]{40}$/,'Supply the full deployed commit SHA.');
const site = 'https://safeher-route.onrender.com';
let previous = -Infinity;
async function read(path) {
  // Space the public sample below the global API limit. Exclude deliberate waits.
  const delay = previous + 275 - performance.now();
  if (delay>0) await wait(delay);
  previous = performance.now();
  const start = performance.now();
  const res = await fetch(site+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
  assert.equal(res.status,200,path.split('?')[0]);
  const result = await res.json();
  return {result,ms:Math.round(performance.now()-start)};
}
async function ready() {
  const {result} = await read('/api/ready');
  assert.equal(result.commit,expected);
  assert.equal(result.status,'ready');
  assert.deepEqual(result.regionalRouting?.regions, Object.keys(regions));
  assert.match(result.regionalSupport || '',/^\d{4}-\d{2}-\d{2}$/);
  return result.regionalSupport;
}
const snapshot = await ready();
assert.equal(snapshot,'2026-12-27');
const profiles = {walk:'pedestrian',two_wheeler:'motorcycle',car:'driving'};
const times = {nearby:[],route:[],walk:[],two_wheeler:[],car:[]};
const geometries = {1:0,2:0,3:0};
const priorityWinners = {unavailable:0,1:0,2:0,3:0};
assert.deepEqual(trips.map(row=>row[0]).sort(),Object.keys(regions).sort());
for (const [city,[y,x],[lat,lng]] of trips) {
  const {result:nearby,ms} = await read('/api/facilities/nearby?'+new URLSearchParams({lat:y,lng:x,radius:2500}));
  times.nearby.push(ms);
  assert.equal(nearby.asOf,snapshot,city);
  assert.ok(!nearby.degraded);
  assert.equal(new Set(nearby.facilities.map(p=>p.id)).size,nearby.facilities.length);
  assert.ok(nearby.facilities.every(f=>f.distance_km>=0 && f.distance_km<=2.5));
  const counts = ['Police','Hospitals','Pharmacies','Metro'].map(k=>nearby.facilities.filter(f=>f.category===k).length);
  assert.ok(nearby.facilities.length && nearby.facilities.every((f,i,rows)=>!i || f.distance_km>=rows[i-1].distance_km));
  assert.deepEqual(counts,sampledCounts[city],city);
  console.log(city,'Nearby',ms,'ms, police / hospitals / pharmacies / metro',counts.join(' / '));
  for (const [mode,profile] of Object.entries(profiles)) {
    const params = new URLSearchParams({mode,startLat:y,startLng:x,endLat:lat,endLng:lng});
    const {result:data,ms:duration} = await read('/api/routes/calculate?'+params);
    times.route.push(duration);
    times[mode].push(duration);
    assert.equal(data.regionalRouting?.region,city);
    assert.equal(data.mode,mode);
    assert.equal(data.modeApplied,profile);
    assert.equal(data.modeExact,true);
    const paths = data.routes;
    assert.ok(paths.length>0 && paths.length<=3,city);
    assert.equal(new Set(paths.map(p=>JSON.stringify(p.waypoints))).size,paths.length);
    assert.ok(paths.every(p=>p.waypoints.length>=2 && p.distanceKm>0 && p.durationSec>0 && p.steps.length>1));
    for (const [flag,metric] of [['fastest','durationSec'],['shortest','distanceKm']]) {
      const winner = paths.filter(p=>p[flag]);
      assert.equal(winner.length,1);
      assert.equal(winner[0][metric],Math.min(...paths.map(p=>p[metric])));
    }
    const winner = paths.filter(p=>p.isRecommended);
    assert.equal(winner.length,data.safetyAvailable ? 1 : 0);
    if (data.safetyAvailable) {
      assert.ok(paths.length>=2 && paths.every(p=>p.facilitiesAvailable && p.dataComplete && Number.isFinite(p.score)));
      assert.equal(winner[0].score,Math.max(...paths.map(p=>p.score)));
    }
    // A trip can offer three geometries and still share a priority winner.
    geometries[paths.length]++;
    if (data.safetyAvailable) {
      const selected = new Set([winner[0], paths.find(p=>p.fastest), paths.find(p=>p.shortest)]);
      priorityWinners[selected.size]++;
    } else {
      priorityWinners.unavailable++;
    }
    console.log(' ',mode,duration,'ms,',paths.length,'paths, support comparison',data.safetyAvailable);
  }
}
assert.equal(await ready(),snapshot);
for (const [name,values] of Object.entries(times)) {
  values.sort((a,b)=>a-b);
  const middle=values.length/2;
  const median=(values[Math.floor(middle)]+values[Math.ceil(middle)-1])/2;
  const p95=values[Math.ceil(values.length*.95)-1];
  console.log(name,values.length,'requests, median',median,'ms, p95',p95,'ms, max',values.at(-1),'ms');
}
console.log('Distinct geometries per trip',geometries);
console.log('Distinct priority winners per trip',priorityWinners);
