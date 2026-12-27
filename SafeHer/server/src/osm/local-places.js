import { indexedPlaces } from './place-index.js';
import { regionalFacilities } from './regional.js';
import { parseElements } from './overpass.js';
import { haversineMeters } from './geo.js';

const words = s => s.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);

// A local-only fallback for failed prefix lookups. Never autocomplete against
// the public Nominatim endpoint. Return actual mapped features, not centroids
// for a guessed street or an inferred house number.
export function localPlaces(query,near) {
  const tokens = words(query);
  if (!tokens.length || tokens.length > 10) return [];
  const matches = indexedPlaces(query,near);
  if (matches.length) return matches;
  const area = regionalFacilities([near],8000);
  if (!area) return [];
  const found = [];
  for (const place of parseElements(area.elements)) {
    const {name,address,category,lat,lng} = place;
    const distance = haversineMeters(...near,lat,lng);
    if (distance > 8000) continue;
    const keys = words([name,address,category].filter(Boolean).join(' '));
    if (!tokens.every(token=>keys.some(k=>k.startsWith(token)))) continue;
    found.push({distance, name, detail:[address || category,Math.round(distance)+' m', 'OSM '+area.date].join(' · '), coords:[lat,lng]});
  }
  return found.sort((a,b)=>a.distance-b.distance).slice(0,5)
    .map(({name,detail,coords})=>({name,detail,coords}));
}
