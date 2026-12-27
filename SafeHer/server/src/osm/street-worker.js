import { readFileSync } from 'node:fs';
import { parentPort } from 'node:worker_threads';
import { readGraph, streetRoutes } from './streets.js';
import { loadSupportIndex, supportCells } from './regional.js';
import { checkHeader, fresh, mapFile, prepared, regions } from './regions.js';

let current;
if (!prepared) loadSupportIndex();

function load(region) {
  if (!Object.hasOwn(regions,region)) throw Error('Unknown city');
  current = undefined;
  const file = region.toLowerCase()+'.bin';
  const graph = readGraph(mapFile(prepared ? 'prepared/'+file : file+'.gz'));
  checkHeader(region, graph);
  const support = prepared
    ? new Set(JSON.parse(readFileSync(mapFile('prepared/'+region.toLowerCase()+'.cells'))))
    : supportCells(graph.bounds);
  current = {region,graph,support};
}

parentPort.on('message', ({id,start,end,mode,region,deadline,hasSupport}) => {
  let routes = [];
  try {
    if (Date.now() < deadline && current?.region !== region) load(region);
    if (Date.now() < deadline && current?.region === region && fresh(current.graph.date))
      routes = streetRoutes(current.graph,start,end,mode,hasSupport ? current.support : undefined);
  } catch { console.warn('[routes] Regional search unavailable'); }
  parentPort.postMessage({id,routes});
});
