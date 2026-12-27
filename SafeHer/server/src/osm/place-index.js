// Keep only one city's prefix lists in memory. No saved searches or GPS history.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fresh, mapFile, prepared, regions } from './regions.js';
import { haversineMeters } from './geo.js';

const variants = new Map(Object.entries({
  rd:'road', stn:'station', hosp:'hospital', hospitl:'hospital', centre:'center',
  bangalore:'bengaluru', madras:'chennai', cochin:'kochi', trichy:'tiruchirappalli',
  trivandrum:'thiruvananthapuram', calicut:'kozhikode', mangalore:'mangaluru',
  mysore:'mysuru', vizag:'visakhapatnam', tuticorin:'thoothukudi', pondicherry:'puducherry'
}));
const tokens = value => value.normalize('NFKC').toLowerCase()
  .split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).map(t=>variants.get(t) || t);
const file = city => mapFile('prepared/'+city.toLowerCase()+'.places');
function source() {
  return JSON.parse(gunzipSync(readFileSync(mapFile('places.json.gz'))));
}
export function preparePlaces(catalog) {
  const data = source();
  for (const {region,date} of catalog) {
    const rows = data.regions[region];
    if (!rows?.length || data.date !== date) throw Error('Mismatched search data for '+region);
    writeFileSync(file(region),JSON.stringify({date,rows}));
  }
}

let current;
function indexFor(city) {
  if (current?.city === city) return current;
  const data = prepared ? JSON.parse(readFileSync(file(city))) : source();
  const rows = prepared ? data.rows : data.regions[city];
  const prefixes = new Map();
  const keys = rows.map(([labels,category,address],i)=>{
    const list = tokens([...labels,category,address].join(' '));
    for (const prefix of new Set(list.map(t=>t.slice(0,3)))) {
      if (!prefixes.has(prefix)) prefixes.set(prefix,[]);
      prefixes.get(prefix).push(i);
    }
    return list;
  });
  current = {city,date:data.date,rows,prefixes,keys};
  return current;
}

export function indexedPlaces(query,[lat,lng]) {
  const city = Object.keys(regions).find(k=>{
    const [s,w,n,e]=regions[k];
    return lat>=s && lat<=n && lng>=w && lng<=e;
  });
  if (!city) return [];
  let index;
  try { index = indexFor(city); } catch { return []; }
  if (!fresh(index.date)) return [];
  const parts = tokens(query);
  const cityWords = tokens(city);
  const filtered = parts.filter(p=>!cityWords.includes(p));
  const words = filtered.length ? filtered : parts;
  if (!words.length || words.length>10) return [];
  let ids;
  for (const token of words) {
    if (token.length<3) continue;
    const matches = index.prefixes.get(token.slice(0,3));
    if (!matches) return [];
    if (!ids || matches.length<ids.length) ids = matches;
  }
  if (!ids) return [];
  const hits = [];
  const phrase = words.join(' ');
  const specific = new Map([['police','police'],['police station','police'],['hospital','hospital'],
    ['pharmacy','pharmacy'],['college','college'],['shopping mall','mall'],['railway station','station'],
    ['metro','metro station'],['metro station','metro station'],['bus stop','bus stop']]).get(phrase);
  for (const id of ids) {
    if (!words.every(w=>index.keys[id].some(k=>k.startsWith(w)))) continue;
    const [labels,category,address,y,x] = index.rows[id];
    const distance = haversineMeters(lat,lng,y,x);
    if (specific && category!==specific) continue;
    const label = labels.find(l=>tokens(l).join(' ').startsWith(phrase)) || labels[0];
    const normalized = tokens(label).join(' ');
    const match = normalized===phrase ? 3 : normalized.startsWith(phrase) ? 1 : 0;
    const detail = [category,address,city,'OSM '+index.date.slice(0,10)].filter(Boolean).join(' · ');
    hits.push({name:label,detail,coords:[y,x],distance,rank:Math.log1p(distance/750)-match,category});
  }
  const results = [];
  for (const hit of hits.sort((a,b)=>a.rank-b.rank)) {
    if (results.some(r=>r.name.toLowerCase()===hit.name.toLowerCase() &&
        (r.category==='street' || haversineMeters(...r.coords,...hit.coords)<150))) continue;
    results.push(hit);
    if (results.length===5) break;
  }
  return results.map(({name,detail,coords})=>({name,detail,coords}));
}
