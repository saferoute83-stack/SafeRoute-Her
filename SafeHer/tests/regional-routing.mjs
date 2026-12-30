// Exercise the release image's real OSM data with no provider traffic.
// Run node server/src/osm/prepare.js, then PREPARED_MAPS=1 node tests/regional-routing.mjs
import { trips as cities, sampledCounts } from './regional-trips.mjs';
import assert from 'node:assert/strict';
import {cityCoverage,cityRoutes,loadCityRouter} from '../server/src/osm/city-router.js';
import {loadSupportIndex,supportCoverage} from '../server/src/osm/regional.js';
import {facilitiesNearPoint} from '../server/src/osm/overpass.js';
import {indexedPlaces} from '../server/src/osm/place-index.js';
import {localPlaces} from '../server/src/osm/local-places.js';
import {fresh} from '../server/src/osm/regions.js';

globalThis.fetch = async () => { throw Error('Remote calls forbidden'); };
assert.equal(fresh('invalid'),false);
assert.equal(fresh(new Date(Date.now()-91*86400000).toISOString()),false);
loadSupportIndex();
await loadCityRouter();
assert.deepEqual(cityCoverage()?.regions,cities.map(([name])=>name));
assert.equal(cityCoverage(cities[0][1],cities[1][1]),null);
assert.ok(localPlaces('metR',[13.085,80.211]).some(p=>/metro/i.test(p.name)));
assert.deepEqual(localPlaces('metro',[51.5,0]),[]);
for (const query of ['anna sal','600040','சென்னை','anna nagar metro','central railway','college','shopping mall','police','bus stop']) {
  const hits=localPlaces(query,[13.08,80.21]);
  assert.ok(hits.length && hits.length<=5 && hits.every(h=>h.coords.every(Number.isFinite)),query);
}
assert.match(localPlaces('madras anna sal',[13.08,80.21])[0].name,/Anna Salai/i);
assert.match(localPlaces('police',[13.08,80.21])[0].detail,/^police/);
for (const [phrase,category] of Object.entries({
  'மருத்துவமனை':'hospital','காவல் நிலையம்':'police','மருந்தகம்':'pharmacy',
  'பள்ளி':'school','கல்லூரி':'college','ரயில் நிலையம்':'station','மெட்ரோ':'metro station',
  'பேருந்து நிறுத்தம்':'bus stop','chennnai hosptial':'hospital','railwy staiton':'station',
  'pharamcy':'pharmacy','polcie station':'police',
  'காவல்':'police','மருத்து':'hospital','மருந்த':'pharmacy','ரயில்':'station',
  'பேருந்து':'bus stop','மெட்ரோ நி':'metro station'
})) {
  const hits=indexedPlaces(phrase,[13.08,80.21]);
  assert.ok(hits.length && hits.every(p=>p.detail.startsWith(category+' · ')),phrase);
}
// Category caches store public candidates, never rankings or the last fix.
const first = indexedPlaces('hospital',[13.08,80.21]);
assert.notDeepEqual(first,indexedPlaces('hospital',[13.04,80.25]));
assert.deepEqual(first,indexedPlaces('மருத்து',[13.08,80.21]));
assert.deepEqual(indexedPlaces('காவல் நிலையம் zzzz',[13.08,80.21]),[]);
for (const [city,start,end] of cities) {
  const t = performance.now();
  // Exercise the packed index itself, so the separate facility fallback
  // cannot conceal a bad byte offset, stale city or missing prefix file.
  const hospitals = indexedPlaces('hospital',start);
  assert.ok(hospitals.length && hospitals.every(p=>p.detail.includes(' · '+city+' · ')),city);
  const facilities = await facilitiesNearPoint(...start);
  assert.ok(facilities.asOf && facilities.asOf===supportCoverage());
  assert.equal(new Set(facilities.map(f=>f.id)).size,facilities.length);
  const counts = ['Police','Hospitals','Pharmacies','Metro'].map(k=>facilities.filter(p=>p.category===k).length);
  assert.ok(facilities.length && counts[1],city);
  if (cities.slice(0,28).some(([name])=>name===city)) assert.ok(counts[0],city);
  assert.equal(facilities.asOf,'2026-12-27');
  assert.deepEqual(counts,sampledCounts[city],city);
  assert.equal(cityCoverage(start,end).region,city);
  const results = {};
  for (const mode of ['walk','two_wheeler','car']) {
    const routes = await cityRoutes(start,end,mode);
    assert.ok(routes.length && routes.length<=3,city+' '+mode);
    assert.equal(new Set(routes.map(r=>JSON.stringify(r.coordinates))).size,routes.length);
    for (const r of routes) {
      assert.ok(r.distanceKm>0 && r.durationSec>0 && r.steps.length>=2);
      assert.deepEqual(r.steps.at(-1).location,r.coordinates.at(-1));
    }
    results[mode] = routes[0];
    assert.equal(await cityRoutes(start,end,mode),routes);
  }
  // Access can legitimately coincide in small towns. Keep our original
  // mode-specific fixtures and check every new pair for separate timings.
  if (cities.slice(0,6).some(([name])=>name===city)) assert.notDeepEqual(results.walk.coordinates,results.car.coordinates);
  assert.notEqual(results.walk.durationSec,results.car.durationSec);
  console.log(city,facilities.length,'facilities, all modes passed in',Math.round(performance.now()-t),'ms');
}
assert.ok(indexedPlaces('சென்னை',[13.08,80.21]).some(p=>p.name==='சென்னை'));
assert.deepEqual(indexedPlaces('Anna Salai',[51.5,0]),[]);
