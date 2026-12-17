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
export async function suggestPlaces(query: string, near: Point | undefined, signal: AbortSignal) {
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
    if (matches.length === 5) break;
  }
  return matches;
}
