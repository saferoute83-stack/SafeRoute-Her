import { parentPort } from 'node:worker_threads';
import { readGraph, streetRoutes } from './streets.js';

const graph = readGraph();
const support = new Set();
parentPort.postMessage({bounds:graph.bounds, date:graph.date});
parentPort.on('message', ({ id, start, end, mode, locations }) => {
  if (locations) {
    for (const [y,x] of locations) {
      // Nearby support influences candidate generation. The exact corridor
      // distance and score are recalculated separately for each returned path.
      for (let i=-2; i<=2; i++) for (let j=-2; j<=2; j++)
        support.add((Math.floor(y*1000)+i)*100000 + Math.floor(x*1000)+j);
    }
    return;
  }
  try { parentPort.postMessage({ id, routes:streetRoutes(graph,start,end,mode,support) }); }
  catch { parentPort.postMessage({ id, routes:[] }); }
});
