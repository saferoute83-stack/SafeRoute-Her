// Exercise the release image's real OSM data with no provider traffic.
// Run node server/src/osm/prepare.js, then PREPARED_MAPS=1 node tests/regional-routing.mjs
import assert from 'node:assert/strict';
import {cityCoverage,cityRoutes,loadCityRouter} from '../server/src/osm/city-router.js';
import {loadSupportIndex,supportCoverage} from '../server/src/osm/regional.js';
import {facilitiesNearPoint} from '../server/src/osm/overpass.js';
import {localPlaces} from '../server/src/osm/local-places.js';
import {fresh} from '../server/src/osm/regions.js';

globalThis.fetch = async () => { throw Error('Remote calls forbidden'); };
const cities = [
  ['Chennai',[13.085,80.211],[13.0827,80.2707]],
  ['Bengaluru',[12.9716,77.5946],[12.9767,77.5713]],
  ['Hyderabad',[17.385,78.4867],[17.4126,78.4601]],
  ['Coimbatore',[11.0168,76.9558],[10.9966,76.9675]],
  ['Madurai',[9.9252,78.1198],[9.9177,78.1035]],
  ['Kochi',[9.9816,76.2999],[9.9675,76.2891]]
];
assert.equal(fresh('invalid'),false);
assert.equal(fresh(new Date(Date.now()-91*86400000).toISOString()),false);
loadSupportIndex();
await loadCityRouter();
assert.deepEqual(cityCoverage()?.regions,cities.map(([name])=>name));
assert.equal(cityCoverage(cities[0][1],cities[1][1]),null);
assert.ok(localPlaces('metR',[13.085,80.211]).some(p=>/metro/i.test(p.name)));
assert.deepEqual(localPlaces('metro',[51.5,0]),[]);
for (const [city,start,end] of cities) {
  const t = performance.now();
  const facilities = await facilitiesNearPoint(...start);
  assert.ok(facilities.asOf && facilities.asOf===supportCoverage());
  assert.equal(new Set(facilities.map(f=>f.id)).size,facilities.length);
  for (const type of ['Police','Hospitals','Pharmacies','Metro']) {
    if (type==='Metro' && ['Coimbatore','Madurai'].includes(city)) continue;
    assert.ok(facilities.some(f=>f.category===type),city+' '+type);
  }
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
  assert.notDeepEqual(results.walk.coordinates,results.car.coordinates);
  console.log(city,facilities.length,'facilities, all modes passed in',Math.round(performance.now()-t),'ms');
}
