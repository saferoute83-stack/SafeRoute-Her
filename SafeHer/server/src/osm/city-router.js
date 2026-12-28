// One worker and one resident street graph. No path search blocks login or SOS.
import { Worker } from 'node:worker_threads';
import { createReadStream, readFileSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { supportCoverage } from './regional.js';
import { TtlCache } from './cache.js';
import { checkHeader, fresh, mapFile, prepared, regions } from './regions.js';

let catalog = [], worker, serial = 0;
const jobs = new Map();
const cache = new TtlCache({ ttlMs:600000, max:60 });

// Development builds can read the small header without unpacking each graph.
async function readHeader(name) {
  const file = createReadStream(mapFile(name.toLowerCase()+'.bin.gz'));
  const stream = createGunzip();
  file.on('error', error => stream.destroy(error)).pipe(stream);
  const chunks = [];
  let size = 0, end;
  try {
    for await (const chunk of stream) {
      chunks.push(chunk);
      size += chunk.length;
      end ??= chunk.readUInt32LE()+4;
      if (size >= end) return checkHeader(name,JSON.parse(Buffer.concat(chunks).toString('utf8',4,end)));
    }
    throw Error('Incomplete graph header');
  } finally { file.destroy(); }
}

export async function loadCityRouter() {
  if (process.env.CITY_ROUTING === 'false') return;
  if (prepared) {
    catalog = JSON.parse(readFileSync(mapFile('prepared/catalog.json')));
  } else {
    const found = await Promise.allSettled(Object.keys(regions).map(readHeader));
    catalog = found.filter(r => r.status === 'fulfilled').map(r => r.value);
  }
  // Avoid competing with startup and account hydration. Start on the first local route.
  console.log('[routes] Regional street catalog ready', cityCoverage()?.regions.length ?? 0);
}

export function cityCoverage(...points) {
  const valid = catalog.filter(c => fresh(c.date));
  const match = valid.find(({bounds:[s,w,n,e]}) =>
    points.every(([y,x]) => y>=s && y<=n && x>=w && x<=e));
  return match ? {region:match.region, asOf:match.asOf, regions:valid.map(c=>c.region)} : null;
}

function getWorker() {
  if (worker) return worker;
  const instance = new Worker(new URL('./street-worker.js', import.meta.url), {execArgv:[]});
  instance.on('message', ({id, routes}) => jobs.get(id)?.(routes));
  instance.on('error', () => console.warn('[routes] Regional graph unavailable'));
  instance.on('exit', () => {
    if (worker !== instance) return;
    worker = undefined;
    for (const resolve of jobs.values()) resolve([]);
  });
  instance.unref();
  worker = instance;
  return worker;
}

export async function cityRoutes(start,end,mode) {
  const city = cityCoverage(start,end);
  if (!city) return [];
  const routes = await cache.wrap([city.region,mode,...start,...end].join(','), () => {
    if (jobs.size >= 8) return null;
    return new Promise(resolve => {
      const id = ++serial;
      const timer = setTimeout(()=>jobs.get(id)?.([]),3200);
      jobs.set(id, value => {
        clearTimeout(timer);
        jobs.delete(id);
        resolve(value.length ? value : null);
      });
      try {
        getWorker().postMessage({id,start,end,mode,region:city.region,hasSupport:!!supportCoverage(),deadline:Date.now()+3200});
      } catch { jobs.get(id)([]); }
    });
  });
  return routes ?? [];
}
