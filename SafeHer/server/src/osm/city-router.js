// One bounded routing worker so path searches cannot stall SOS or login.
import { Worker } from 'node:worker_threads';
import { TtlCache } from './cache.js';
import { regionalFacilities } from './regional.js';

let worker, bounds, date, serial = 0;
const jobs = new Map();
const cache = new TtlCache({ ttlMs:600000, max:60 });

export function loadCityRouter() {
  if (process.env.CITY_ROUTING === 'false' || worker) return;
  worker = new Worker(new URL('./street-worker.js', import.meta.url), { execArgv: [] });
  // Production must not advertise readiness between database restore and
  // the routing worker publishing its coverage. Optional providers may fail.
  let settled;
  const started = new Promise(resolve => { settled = resolve; });
  worker.on('message', message => {
    if (message.bounds) {
      date = message.date;
      if (!date || Date.now() - Date.parse(date) > 90 * 86400000) {
        void worker.terminate();
        return;
      }
      bounds = message.bounds;
      const [south,west,north,east] = bounds;
      const locations = [];
      for (const [a,b] of [[south,13],[13,north]]) {
        const area = regionalFacilities([[a,west],[b,east]],0);
        for (const el of area?.elements || []) {
          if (['hospital','police','pharmacy'].includes(el.tags.amenity) || el.tags.station === 'subway')
            locations.push([el.lat,el.lon]);
        }
      }
      worker.postMessage({ locations });
      settled();
      console.log('[routes] Chennai street graph ready', date.slice(0,10));
      return;
    }
    jobs.get(message.id)?.(message.routes);
  });
  worker.on('error', () => console.warn('[routes] Regional graph unavailable'));
  worker.on('exit', () => {
    settled();
    bounds = worker = undefined;
    for (const resolve of jobs.values()) resolve([]);
  });
  worker.unref();
  return started;
}

export function cityCoverage() { return bounds ? { region:'Chennai', asOf:date.slice(0,10) } : null; }

export async function cityRoutes(start,end,mode) {
  if (!bounds || ![start,end].every(([y,x])=> y>=bounds[0] && y<=bounds[2] && x>=bounds[1] && x<=bounds[3]))
    return [];
  const routes = await cache.wrap([mode,...start,...end].join(','), () => {
    if (jobs.size >= 8) return null;
    return new Promise(resolve => {
      const id = ++serial;
      const timer = setTimeout(()=>jobs.get(id)?.([]),3200);
      jobs.set(id, value => {
        clearTimeout(timer);
        jobs.delete(id);
        resolve(value.length ? value : null);
      });
      worker.postMessage({id,start,end,mode});
    });
  });
  return routes ?? [];
}
