// Dated OSM extract. Only answer queries wholly inside the source region.
// Keep indexing work off the request path and expose the source date to the UI.
import { fresh, mapFile, prepared } from './regions.js';
import { readFileSync, writeFileSync, openSync, readSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { polylineBBox } from './geo.js';

let index;
const cell = n => Math.floor(n * 50);
const key = (i, j) => i * 20000 + j;

function rawIndex() {
  const { date, outline, rows } = JSON.parse(gunzipSync(readFileSync(mapFile('south-india.json.gz'))));
  if (!Number.isFinite(Date.parse(date)) || !rows.length || outline.length < 4) throw Error();
  const grid = new Map();
  for (const row of rows) {
    const id = key(cell(row[2]), cell(row[3]));
    if (!grid.has(id)) grid.set(id, []);
    grid.get(id).push(row);
  }
  return {date,outline,grid,count:rows.length};
}

// One indexed file avoids tens of thousands of tiny files. Byte offsets
// allow multilingual labels. Parse only cells intersecting a request.
export function packFacilities() {
  const {date,outline,grid,count} = rawIndex();
  const chunks = [], offsets = {};
  let pos = 0;
  for (const [id, rows] of grid) {
    const data = Buffer.from(JSON.stringify(rows));
    offsets[id] = [pos,pos+data.length];
    chunks.push(data);
    pos += data.length;
  }
  writeFileSync(mapFile('prepared/cells.bin'),Buffer.concat(chunks));
  writeFileSync(mapFile('prepared/grid.json'),JSON.stringify({date,outline,offsets,count}));
}

function packedIndex() {
  const {date,outline,offsets,count} = JSON.parse(readFileSync(mapFile('prepared/grid.json')));
  // The immutable release has one descriptor for its lifetime. Fetch only
  // cells near the route, without reading the whole regional file on boot.
  const file = mapFile('prepared/cells.bin');
  const size = statSync(file).size;
  if (!size || !count || !fresh(date)) throw Error('Unavailable regional data');
  const fd = openSync(file,'r');
  const cells = new Map();
  const grid = { get(id) {
    const pair = offsets[id];
    if (!pair) return;
    if (!cells.has(id)) {
      if (cells.size >= 512) cells.delete(cells.keys().next().value);
      const [start,end] = pair;
      if (!(start>=0 && end>start && end<=size)) throw Error('Invalid map offsets');
      const buffer = Buffer.allocUnsafe(end-start);
      let pos = 0;
      while (pos<buffer.length) {
        const bytes = readSync(fd,buffer,pos,buffer.length-pos,start+pos);
        if (!bytes) throw Error('Incomplete facility cell');
        pos+=bytes;
      }
      cells.set(id,JSON.parse(buffer.toString('utf8')));
    }
    return cells.get(id);
  }};
  return {date,outline,grid,count};
}

export function loadSupportIndex() {
  if (process.env.OVERPASS_URLS || process.env.REGIONAL_SUPPORT === 'false' || index) return;
  try {
    index = prepared ? packedIndex() : rawIndex();
    console.log('[nearby] Loaded OSM support index', index.date.slice(0,10), index.count);
  } catch { console.warn('[nearby] Using remote OpenStreetMap sources'); }
}

export function supportCoverage() {
  return index && fresh(index.date) ? index.date.slice(0,10) : null;
}

function inside(y, x) {
  let odd = false;
  const points = index.outline;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1], [c, d] = points[i];
    if ((b > y) !== (d > y) && x < a + (y - b) * (c - a) / (d - b)) odd = !odd;
  }
  return odd;
}

export function regionalFacilities(line, radius) {
  if (!index || !line.length || !fresh(index.date)) return null;
  const {minLat, maxLat, minLng, maxLng} = polylineBBox(line, radius + 10);
  if (maxLat - minLat > 0.5 || maxLng - minLng > 0.5 ||
      ![minLat, maxLat].every(y => [minLng, maxLng].every(x => inside(y, x)))) return null;
  // A concave boundary can also cut through a box with four interior corners.
  if (index.outline.some(([x,y])=>x >= minLng && x <= maxLng && y >= minLat && y <= maxLat)) return null;
  const elements = [];
  for (let i = cell(minLat); i <= cell(maxLat); i++) {
    for (let j = cell(minLng); j <= cell(maxLng); j++) {
      let rows;
      try { rows = index.grid.get(key(i,j)); }
      catch { return null; }
      for (const [type, id, lat, lon, tags] of rows || []) {
        if (lat >= minLat && lat <= maxLat && lon >= minLng && lon <= maxLng)
          elements.push({ type: type === 'n' ? 'node' : 'way', id, lat, lon, tags });
      }
    }
  }
  return elements.length ? { elements, date: index.date.slice(0,10) } : null;
}

export function supportCells(bounds) {
  const support = new Set();
  const [south,west,north,east] = bounds;
  const mid = (south + north)/2;
  // The facility index only accepts small boxes. Split tall regions.
  for (const [a,b] of [[south,mid],[mid,north]]) {
    const area = regionalFacilities([[a,west],[b,east]],0);
    for (const {lat,lon,tags} of area?.elements || []) {
      if (!['hospital','police','pharmacy'].includes(tags.amenity) &&
          !['hospital','pharmacy'].includes(tags.healthcare) && tags.station !== 'subway' &&
          !(tags.railway === 'station' && tags.subway === 'yes')) continue;
      // Only candidate generation uses these cells. Each final score is
      // recomputed from deduplicated features and true corridor distances.
      for (let i=-2; i<=2; i++) for (let j=-2; j<=2; j++)
        support.add((Math.floor(lat*1000)+i)*100000 + Math.floor(lon*1000)+j);
    }
  }
  return support;
}
