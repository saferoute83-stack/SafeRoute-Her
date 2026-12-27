// Directed OpenStreetMap graph. Built with scripts/build-streets.py.
// Coordinates are integer microdegrees, edge lists are grouped by origin.
// Each edge has a destination, source way and packed flags (mode, signal, speed, name).
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { haversineMeters } from './geo.js';

export const modeBits = { walk: 1, two_wheeler: 2, car: 4 };

export function readGraph(file = new URL('./data/chennai.bin.gz', import.meta.url)) {
  const bytes = readFileSync(file);
  const raw = String(file).endsWith('.gz') ? gunzipSync(bytes) : bytes;
  const header = raw.readUInt32LE(0) + 4;
  const meta = JSON.parse(raw.toString('utf8', 4, header));
  const { nodes, turns } = meta;
  const coords = new Int32Array(raw.buffer, raw.byteOffset + header, nodes * 2);
  const offsets = new Uint32Array(raw.buffer, coords.byteOffset + coords.byteLength, nodes + 1);
  const edges = new Uint32Array(raw.buffer, offsets.byteOffset + offsets.byteLength, offsets[nodes] * 3);
  const restrictions = new Map();
  for (const [at, from, to, modes, only] of turns) {
    if (!restrictions.has(from)) restrictions.set(from, []);
    restrictions.get(from).push({at,to,modes,only});
  }
  const lngScale = .1112 * Math.cos((meta.bounds[0]+meta.bounds[2])*Math.PI/360);
  return { ...meta, lngScale, coords, offsets, edges, restrictions };
}

export function allowedTurn(graph, node, from, to, mode) {
  const rules = graph.restrictions.get(from);
  if (!rules) return true;
  return !rules.some(r => (r.at === node || r.at === -1) && (r.modes & mode) &&
    (r.only ? r.to !== to : r.to === to));
}

function push(queue, entry) {
  let i = queue.length;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (queue[parent].f <= entry.f) break;
    queue[i] = queue[parent];
    i = parent;
  }
  queue[i] = entry;
}

function pop(queue) {
  const best = queue[0], last = queue.pop();
  if (queue.length) {
    let i = 0;
    while (2 * i + 1 < queue.length) {
      let child = 2 * i + 1;
      if (child + 1 < queue.length && queue[child + 1].f < queue[child].f) child++;
      if (queue[child].f >= last.f) break;
      queue[i] = queue[child];
      i = child;
    }
    queue[i] = last;
  }
  return best;
}

// Local projection for search only. Final distance uses the actual path.
const metres = (g,dy,dx) => Math.sqrt((dy * .1112) ** 2 + (dx * g.lngScale) ** 2);
const point = (g,id) => [g.coords[id*2] / 1e6, g.coords[id*2+1] / 1e6];
function delta(g,a,b) {
  return metres(g,g.coords[a*2]-g.coords[b*2], g.coords[a*2+1]-g.coords[b*2+1]);
}
function nearest(g,[lat,lon],mode) {
  const y = lat*1e6, x = lon*1e6;
  const options = [];
  const max = mode === modeBits.walk ? 110 : 175;
  for (let i=0; i<g.nodes; i++) {
    const dy = g.coords[2*i]-y;
    if (Math.abs(dy) > 1600) continue;
    const d = metres(g,dy,g.coords[2*i+1]-x);
    if (d > max) continue;
    for (let k=g.offsets[i]; k<g.offsets[i+1]; k++) {
      if (g.edges[3*k+2] & mode) { options.push({id:i,d}); break; }
    }
  }
  return options.sort((a,b)=>a.d-b.d).slice(0,6);
}

function time(distance, flags, mode) {
  const speed = mode === modeBits.walk ? 4.8 : Math.min(flags >> 4 & 255, mode === modeBits.two_wheeler ? 38 : 55);
  return distance * 3.6 / speed + ((flags & 8) ? 12 : 0);
}

// Minimize metres or estimated seconds. A third search favours paths close
// to support and penalizes streets already represented in the comparison.
function search(g, start, end, mode, kind, used, support) {
  const cost = new Float64Array(g.nodes).fill(Infinity);
  const via = new Int32Array(g.nodes).fill(-1);
  const parent = new Int32Array(g.nodes).fill(-1);
  const queue = [{id:start, f:0, cost:0}];
  const factor = kind === 'distance' ? .99 : 3.55 / (mode === 1 ? 4.8 : mode === 2 ? 38 : 55);
  cost[start] = 0;
  while (queue.length) {
    const entry = pop(queue);
    const a = entry.id;
    if (entry.cost !== cost[a]) continue;
    if (a === end) {
      const nodes = [], edges = [];
      for (let n=end; n!==start; n=parent[n]) { nodes.push(n); edges.push(via[n]); }
      nodes.push(start);
      return { nodes:nodes.reverse(), edges:edges.reverse() };
    }
    for (let k=g.offsets[a]*3; k<g.offsets[a+1]*3; k+=3) {
      const b = g.edges[k], flags = g.edges[k+2];
      if (!(mode & flags) || b === parent[a]) continue;
      if (via[a] >= 0 && !allowedTurn(g,a,g.edges[via[a]+1],g.edges[k+1],mode)) continue;
      const length = Math.max(.1,delta(g,a,b));
      let weight = kind === 'distance' ? length : time(length,flags,mode);
      if (kind === 'support' || kind === 'diverse') {
        const nearby = support.has(Math.floor(g.coords[b*2]/1000)*100000 + Math.floor(g.coords[b*2+1]/1000));
        weight *= 1 + (nearby ? 0 : .45) + (used.has(k) ? (kind === 'diverse' ? 1.8 : .65) : 0);
      }
      const next = cost[a] + weight;
      if (next >= cost[b]) continue;
      cost[b] = next;
      parent[b] = a;
      via[b] = k;
      push(queue,{id:b, f:next + factor * delta(g,b,end), cost:next});
    }
  }
  return null;
}

function describe(g, path, mode) {
  const coordinates = path.nodes.map(n=>point(g,n));
  const steps = [];
  let length = 0, seconds = 0, lastStreet = '';
  const heading = (a,b) => Math.atan2((b[1]-a[1])*g.lngScale/.1112,b[0]-a[0])*180/Math.PI;
  for (let i=0; i<path.edges.length; i++) {
    const a = coordinates[i], b = coordinates[i+1];
    const flags = g.edges[path.edges[i]+2];
    const name = g.names[flags >>> 12];
    const distance = haversineMeters(...a,...b);
    length += distance;
    seconds += time(distance,flags,mode);
    const turn = i ? (heading(a,b)-heading(coordinates[i-1],a)+540)%360-180 : 0;
    const junction = g.offsets[path.nodes[i]+1] - g.offsets[path.nodes[i]] > 2;
    if (i === 0 || (name && name !== lastStreet) || (Math.abs(turn) > 38 && (junction || name !== lastStreet))) {
      const direction = !i ? 'Start' : Math.abs(turn)<28 ? 'Continue' : turn>0 ? 'Turn right' : 'Turn left';
      steps.push({text:direction + (name ? ' on ' + name : ''), street:name, distanceM:0,location:a});
    }
    steps.at(-1).distanceM += distance;
    lastStreet = name;
  }
  steps.push({text:'Arrive at the mapped endpoint',street:'',distanceM:0,location:coordinates.at(-1)});
  for (const s of steps) {
    s.distanceM = Math.round(s.distanceM);
    s.distance = s.distanceM + ' m';
  }
  return {coordinates, distanceKm:Math.round(length)/1000, durationSec:Math.round(seconds),
    durationMin:Math.max(1, Math.round(seconds/60)), steps, firstManeuver:steps[0]};
}

export function streetRoutes(g,start,end,modeName,support=new Set()) {
  const mode = modeBits[modeName];
  if (!mode) return [];
  const starts=nearest(g,start,mode), ends=nearest(g,end,mode);
  if (!starts.length || !ends.length || starts[0].id === ends[0].id) return [];
  const used = new Set();
  // If a point is on an isolated path, try the next closest accessible street.
  for (const [i,j] of [[0,0],[0,1],[1,0],[1,1],[2,0],[0,2],[2,2]]) {
    const a=starts[i], b=ends[j];
    if (!a || !b || a.id === b.id) continue;
    const paths = [];
    for (const kind of ['time','distance','support','diverse']) {
      if (paths.length >= 3) break;
      const path = search(g,a.id,b.id,mode,kind,used,support);
      if (!path) break;
      if (path.edges.every(k=>used.has(k)) && paths.some(p=>p.edges.length===path.edges.length &&
          p.edges.every((k,n)=>k===path.edges[n]))) continue;
      path.edges.forEach(k=>used.add(k));
      paths.push(path);
    }
    if (!paths.length) continue;
    const routes = paths.map(p=>describe(g,p,mode)).filter(r=>r.durationSec>0 && r.distanceKm>0);
    return routes.filter((r,i)=>!i || r.durationSec <= routes[0].durationSec*1.5 || r.distanceKm < routes[0].distanceKm);
  }
  return [];
}
