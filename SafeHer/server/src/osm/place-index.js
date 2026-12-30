// Keep only one city's prefix lists in memory. No saved searches or GPS history.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fresh, mapFile, prepared, regions } from './regions.js';
import { haversineMeters } from './geo.js';

const variants = new Map(Object.entries({
  hosptial:'hospital', hosptal:'hospital', hospial:'hospital', hospitals:'hospital',
  pharmcy:'pharmacy', pharamcy:'pharmacy', pharmacies:'pharmacy', polcie:'police',
  railay:'railway', railwy:'railway', staton:'station', staiton:'station', chennnai:'chennai',
  tirupur:'tiruppur', tutukudi:'thoothukudi', trichur:'thrissur', quilon:'kollam',
  bellary:'ballari', shimoga:'shivamogga', gulbarga:'kalaburagi', belgaum:'belagavi',
  rd:'road', stn:'station', hosp:'hospital', hospitl:'hospital', centre:'center',
  bangalore:'bengaluru', madras:'chennai', cochin:'kochi', trichy:'tiruchirappalli',
  trivandrum:'thiruvananthapuram', calicut:'kozhikode', mangalore:'mangaluru',
  mysore:'mysuru', vizag:'visakhapatnam', tuticorin:'thoothukudi', pondicherry:'puducherry'
}));
const tokens = value => value.normalize('NFKC').toLowerCase()
  .split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).map(t=>variants.get(t) || t);
// Recognize unambiguous category prefixes. Keep proper names in their
// original script and preserve postcode / address terms when narrowing.
const categories = new Map(Object.entries({
  'மருத்துவமனை':'hospital', 'மருந்தகம்':'pharmacy', 'காவல் நிலையம்':'police',
  'பள்ளி':'school', 'கல்லூரி':'college', 'ரயில் நிலையம்':'railway station',
  'மெட்ரோ':'metro', 'மெட்ரோ நிலையம்':'metro', 'பேருந்து நிறுத்தம்':'bus stop',
  'police station':'police', 'metro station':'metro station', 'shopping mall':'mall'
}));
const specificCategories = new Map([
  ['police','police'], ['hospital','hospital'], ['pharmacy','pharmacy'], ['school','school'],
  ['college','college'], ['mall','mall'], ['railway station','station'], ['metro','metro station'],
  ['metro station','metro station'], ['bus stop','bus stop'], ['bus station','bus station']
]);
function categoryFor(phrase) {
  const exact = categories.get(phrase);
  if (exact) return exact;
  // A Tamil prefix should also find places that only have an English label.
  // Never discard a second word that narrows a search to a named place.
  if (phrase.length < 4 || !/^\p{Script=Tamil}/u.test(phrase)) return phrase;
  const matches = new Set();
  for (const [key,value] of categories) if (key.startsWith(phrase)) matches.add(value);
  return matches.size===1 ? [...matches][0] : phrase;
}
const file = city => mapFile('prepared/'+city.toLowerCase()+'.places');
function source() {
  return JSON.parse(gunzipSync(readFileSync(mapFile('places.json.gz'))));
}
const rowTokens = ([labels,category,address]) => tokens([...labels,category,address].join(' '));

// Build the posting lists once alongside the graph. IDs are byte offsets into
// UTF-8 JSON lines, so a request decodes only matching features. JSON escapes
// newlines in labels. No feature information is derived from visitor queries.
function pack(rows,date) {
  const prefixes = new Map();
  const records = [];
  let offset = 0;
  for (const row of rows) {
    for (const prefix of new Set(rowTokens(row).map(t=>t.slice(0,3)))) {
      if (prefix.length<3) continue;
      if (!prefixes.has(prefix)) prefixes.set(prefix,[]);
      prefixes.get(prefix).push(offset);
    }
    const line = JSON.stringify(row)+'\n';
    records.push(line);
    offset += Buffer.byteLength(line);
  }
  return Buffer.from(JSON.stringify({date,prefixes:[...prefixes]})+'\n'+records.join(''));
}

export function preparePlaces(catalog) {
  const data = source();
  for (const {region,date} of catalog) {
    const rows = data.regions[region];
    if (!rows?.length || data.date !== date) throw Error('Mismatched search data for '+region);
    writeFileSync(file(region),pack(rows,date));
  }
}

let current;
function indexFor(city) {
  if (current?.city === city) return current;
  let buffer;
  if (prepared) buffer = readFileSync(file(city));
  else {
    const data = source();
    buffer = pack(data.regions[city],data.date);
  }
  const end = buffer.indexOf(10);
  const header = JSON.parse(buffer.toString('utf8',0,end));
  current = {city,byCategory:new Map(),date:header.date,prefixes:new Map(header.prefixes),records:buffer.subarray(end+1)};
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
  const phrase = (filtered.length ? filtered : parts).join(' ');
  const intent = categoryFor(phrase);
  const specific = specificCategories.get(intent);
  // OSM railway and bus stations need not include a category in the name.
  const words = (specific || intent).split(' ');
  if (!words.length || words.length>10) return [];
  let ids;
  for (const token of words) {
    if (token.length<3) continue;
    const matches = index.prefixes.get(token.slice(0,3));
    if (!matches) return [];
    if (!ids || matches.length<ids.length) ids = matches;
  }
  if (!ids) return [];
  const read = id => JSON.parse(index.records.toString('utf8',id,index.records.indexOf(10,id)));
  // Group only mapped features for the current city. No search text,
  // user position or calculated distance is retained. For a category query
  // the category itself already matches every requested token.
  let rows;
  if (specific) {
    rows = index.byCategory.get(specific);
    if (!rows) {
      rows = ids.map(read).filter(row=>row[1]===specific);
      if (rows.length<=1500) index.byCategory.set(specific,rows);
    }
  } else {
    rows = [];
    for (const id of ids) {
      const row = read(id);
      const keys = rowTokens(row);
      if (words.every(w=>keys.some(k=>k.startsWith(w)))) rows.push(row);
    }
  }
  const hits = rows.map(row=>{
    const [labels, , ,y,x] = row;
    const distance = haversineMeters(lat,lng,y,x);
    let name, match=0;
    if (!specific) {
      name = labels.find(l=>tokens(l).join(' ').startsWith(phrase)) || labels[0];
      const normalized = tokens(name).join(' ');
      match = normalized===phrase ? 3 : normalized.startsWith(phrase) ? 1 : 0;
    }
    return {row,name,rank:Math.log1p(distance/750)-match};
  });
  const results = [];
  for (const hit of hits.sort((a,b)=>a.rank-b.rank)) {
    const [labels,category,address,y,x] = hit.row;
    const name = hit.name || labels.find(l=>tokens(l).join(' ').startsWith(phrase)) || labels[0];
    if (results.some(r=>r.name.toLowerCase()===name.toLowerCase() &&
        (r.category==='street' || haversineMeters(...r.coords,y,x)<150))) continue;
    const detail = [category,address,city,'OSM '+index.date.slice(0,10)].filter(Boolean).join(' · ');
    results.push({name,detail,category,coords:[y,x]});
    if (results.length===5) break;
  }
  return results.map(({name,detail,coords})=>({name,detail,coords}));
}
