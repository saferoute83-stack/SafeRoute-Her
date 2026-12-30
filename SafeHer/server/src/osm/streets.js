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
  const graph = { ...meta, lngScale, coords, offsets, edges, restrictions };
  return { ...graph, grid: streetGrid(graph) };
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
// One compact grid per resident graph. Cell size exceeds the largest snap
// distance on both axes across these regions. ID + 1 reserves zero for empty.
const CELL = 4000;
export function streetGrid(g) {
  const [s,w,n,e] = g.bounds.map(d=>Math.floor(d*1e6/CELL));
  const width = e-w+1, height = n-s+1;
  const head = new Uint32Array(width*height), next = new Uint32Array(g.nodes);
  const incoming = new Uint8Array(g.nodes);
  for (let i=0;i<g.nodes;i++) {
    const row = Math.floor(g.coords[2*i]/CELL)-s;
    const column = Math.floor(g.coords[2*i+1]/CELL)-w;
    const bucket = row*width+column;
    next[i] = head[bucket];
    head[bucket] = i+1;
  }
  for (let k=0;k<g.edges.length;k+=3) incoming[g.edges[k]] |= g.edges[k+2] & 7;
  return {s,w,width,height,head,next,incoming};
}

function nearest(g,[lat,lon],mode,destination=false) {
  const y = lat*1e6, x = lon*1e6;
  const options = [];
  const max = mode === modeBits.walk ? 110 : 175;
  const {s,w,width,height,head,next,incoming} = g.grid;
  const row = Math.floor(y/CELL)-s, column = Math.floor(x/CELL)-w;
  for (let r=Math.max(row-1,0);r<=Math.min(row+1,height-1);r++) {
    for (let c=Math.max(column-1,0);c<=Math.min(column+1,width-1);c++) {
      for (let i=head[r*width+c]-1;i>=0;i=next[i]-1) {
        const d = metres(g,g.coords[2*i]-y,g.coords[2*i+1]-x);
        if (d>max) continue;
        // A one-way road can have a reachable end with no outgoing edges.
        if (destination) {
          if (incoming[i] & mode) options.push({id:i,d});
          continue;
        }
        for (let k=g.offsets[i]; k<g.offsets[i+1]; k++) {
          if (g.edges[3*k+2] & mode) { options.push({id:i,d}); break; }
        }
      }
    }
  }
  return options.sort((a,b)=>a.d-b.d || a.id-b.id).slice(0,3);
}

function time(distance, flags, mode) {
  const speed = mode === modeBits.walk ? 4.8 : Math.min(flags >> 4 & 255, mode === modeBits.two_wheeler ? 38 : 55);
  return distance * 3.6 / speed + ((flags & 8) ? 12 : 0);
}

// Minimize metres or estimated seconds. A third search favours paths close
// to support and penalizes streets already represented in the comparison.
// Each worker searches one graph at a time. Only the vertices reached in
// this pass have valid costs and parents. Avoid clearing city-sized arrays
// on every attempt (especially when two priorities share the same route).
const buffers = new WeakMap();
function search(g, start, end, mode, kind, used, support, penalty = 30) {
  if (!buffers.has(g)) buffers.set(g,{
    cost:new Float64Array(g.nodes), via:new Int32Array(g.nodes),
    parent:new Int32Array(g.nodes), seen:new Uint8Array(g.nodes), pass:0
  });
  const work = buffers.get(g);
  const {cost, via, parent, seen} = work;
  if (work.pass === 255) { seen.fill(0); work.pass = 0; }
  const pass = ++work.pass;
  seen[start] = pass;
  via[start] = parent[start] = -1;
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
      if (kind === 'section' && used.has(k)) weight *= penalty;
      if (kind === 'detour' && used.has(k)) weight *= 1.24;
      if (kind === 'support' || kind === 'diverse') {
        const nearby = support.has(Math.floor(g.coords[b*2]/1000)*100000 + Math.floor(g.coords[b*2+1]/1000));
        weight *= 1 + (nearby ? 0 : .45) + (used.has(k) ? (kind === 'diverse' ? 1.8 : .65) : 0);
      }
      const next = cost[a] + weight;
      if (seen[b] === pass && next >= cost[b]) continue;
      seen[b] = pass;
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

function section(edges, tenth) {
  return edges.slice(Math.floor(edges.length*tenth/10),Math.ceil(edges.length*(tenth+1)/10));
}

// For two existing alternatives, avoiding one section of the fastest path
// often just reproduces the second path. Try a few staggered pairs along
// both paths. Use lighter costs so a shared trunk remains usable.
function* sections(paths) {
  for (const tenth of [1,0,5,8]) yield [new Set(section(paths[0].edges,tenth)),30];
  if (paths.length !== 2 || paths[1].edges.length < 10) return;
  for (const [first,second,penalty] of [[4,8,3],[0,2,3],[0,7,7]]) {
    yield [new Set([...section(paths[0].edges,first),...section(paths[1].edges,second)]),penalty];
  }
}

export function streetRoutes(g,start,end,modeName,support=new Set()) {
  const mode = modeBits[modeName];
  if (!mode) return [];
  const starts=nearest(g,start,mode), ends=nearest(g,end,mode,true);
  if (!starts.length || !ends.length || starts[0].id === ends[0].id) return [];
  const used = new Set();
  // If a point is on an isolated path, try the next closest accessible street.
  for (const [i,j] of [[0,0],[0,1],[1,0],[1,1],[2,0],[0,2],[2,2]]) {
    const a=starts[i], b=ends[j];
    if (!a || !b || a.id === b.id) continue;
    const routes = [], seen = new Set(), paths = [];
    // An excessively long support detour must not occupy the final slot.
    // Try a gentler reuse penalty when the other searches converge.
    for (const kind of ['time','distance','support','diverse','detour']) {
      if (routes.length >= 3) break;
      const path = search(g,a.id,b.id,mode,kind,used,support);
      if (!path) break;
      const geometry = path.nodes.join(',');
      if (seen.has(geometry)) continue;
      seen.add(geometry);
      const route = describe(g,path,mode);
      if (!route.durationSec || !route.distanceKm) continue;
      if (routes.length && route.durationSec > routes[0].durationSec*1.5 &&
          route.distanceKm >= routes[0].distanceKm) continue;
      path.edges.forEach(k=>used.add(k));
      routes.push(route);
      paths.push(path);
    }
    // A penalty on the entire route can either leave a shared trunk unchanged
    // or force a very long bypass. Explore a few shorter sections of that same
    // path, without moving either endpoint or relaxing access and turn rules.
    if (paths.length < 3 && paths[0]?.edges.length >= 10) {
      for (const [avoid,penalty] of sections(paths)) {
        const path = search(g,a.id,b.id,mode,'section',avoid,support,penalty);
        if (!path) continue;
        const geometry = path.nodes.join(',');
        if (seen.has(geometry)) continue;
        seen.add(geometry);
        const route = describe(g,path,mode);
        if (route.durationSec > routes[0].durationSec*1.5 || route.distanceKm > routes[0].distanceKm*1.5) continue;
        // Avoid near-duplicates, e.g. just taking a different slip lane.
        const edges = new Set(path.edges);
        const distinct = paths.every((prior,index) => {
          let different = 0;
          for (let n=0; n<prior.edges.length; n++) {
            if (!edges.has(prior.edges[n])) different += delta(g,prior.nodes[n],prior.nodes[n+1]);
          }
          return different >= Math.max(60, routes[index].distanceKm*100);
        });
        if (distinct) {
          routes.push(route);
          paths.push(path);
          if (routes.length === 3) break;
        }
      }
    }
    if (routes.length) return routes;
  }
  return [];
}
