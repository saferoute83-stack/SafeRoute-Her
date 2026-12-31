import type { Point } from '../useDeviceLocation';

export type RouteStop = { name: string; coords?: Point };
export type PlaceSuggestion = { name: string; detail: string; coords: Point };

type Feature = {
  geometry?: { type?: string; coordinates?: number[] };
  properties?: Record<string, unknown>;
};

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

// Photon supports prefix search. Keep Nominatim for explicitly submitted addresses.
async function photon(query: string, near: Point | undefined, signal: AbortSignal) {
  const params = new URLSearchParams({ q: query, limit: '8', lang: 'en' });
  if (near) {
    params.set('lat', near[0].toFixed(2));
    params.set('lon', near[1].toFixed(2));
  }
  const response = await fetch(`https://photon.komoot.io/api/?${params}`, {
    signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'strict-origin'
  });
  if (!response.ok) throw new Error('Place suggestions unavailable');
  const data = await response.json();
  if (!Array.isArray(data?.features)) throw new Error('Invalid place suggestions');

  const matches: PlaceSuggestion[] = [];
  const seen = new Set<string>();
  for (const feature of data.features as Feature[]) {
    const p = feature?.properties;
    if (!p || feature.geometry?.type !== 'Point' || !Array.isArray(feature.geometry.coordinates)) continue;
    // GeoJSON uses longitude first. Leaflet and routing use latitude first.
    const [lng, lat] = feature.geometry.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const street = [text(p.housenumber), text(p.street)].filter(Boolean).join(' ');
    const name = text(p.name) || street;
    if (!name) continue;
    const parts = [street, p.locality, p.district, p.city, p.county, p.state, p.country].map(text);
    const detail = [...new Set(parts.filter(part => part && part !== name))].join(', ');
    const key = `${name.toLowerCase()}:${lat.toFixed(3)}:${lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    matches.push({ name, detail, coords: [lat, lng] });

  }
  // Keep Photon relevance for unrelated names. Prefer close matches within the same prefix.
  const normalize = (s: string) => s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
  const q = normalize(query);
  const score = (place: PlaceSuggestion, rank: number) => {
    const name = normalize(place.name);
    const words = normalize(place.name + ' ' + place.detail).split(/[\s,./-]+/);
    const partial = q.split(/[\s,./-]+/).every(part => words.some(w=>w.startsWith(part)));
    const prefix = name === q ? 4 : name.startsWith(q) ? 2 : partial ? 1 : 0;
    const km = near ? 111 * Math.hypot(place.coords[0] - near[0],
      (place.coords[1] - near[1]) * Math.cos(near[0] * Math.PI / 180)) : 0;
    return prefix - rank * 0.25 - Math.min(4, Math.log1p(km) / 1.6);
  };
  return matches.map((place, index) => ({place, value:score(place, index)}))
    .sort((a, b) => b.value - a.value).slice(0,5).map(item => item.place);
}

// Prefer a same-origin match. An external prefix lookup is only needed
// outside local coverage, or if the local index is slow or unavailable.
export async function suggestPlaces(query: string, near: Point | undefined, signal: AbortSignal) {
  if (signal.aborted) throw new Error('Search cancelled');
  if (near && query.length <= 120) {
    const base = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');
    const local = new AbortController();
    const stop = () => local.abort();
    signal.addEventListener('abort',stop,{once:true});
    const timer = setTimeout(stop,850);
    try {
      const response = await fetch(base+'/geo/suggest',{method:'POST',signal:local.signal,
        credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({q:query,lat:+near[0].toFixed(2),lng:+near[1].toFixed(2)})});
      if (response.ok) {
        const rows = (await response.json())?.results;
        if (!signal.aborted && Array.isArray(rows)) {
          const valid = rows.filter(place => typeof place?.name === 'string' && place.name.trim() &&
            typeof place.detail === 'string' && Array.isArray(place.coords) && place.coords.length === 2 &&
            place.coords.every(Number.isFinite) && Math.abs(place.coords[0])<=90 && Math.abs(place.coords[1])<=180);
          if (valid.length) return valid.slice(0,5) as PlaceSuggestion[];
        }
      }
    } catch { /* Try Photon while the query is current. */ }
    finally {
      clearTimeout(timer);
      signal.removeEventListener('abort',stop);
    }
  }
  if (signal.aborted) throw new Error('Search cancelled');
  return photon(query,near,signal);
}
