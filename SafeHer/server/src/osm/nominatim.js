// Geocoding + reverse geocoding via Nominatim (OpenStreetMap).
// Nominatim's usage policy: identify with a real User-Agent, max ~1 req/s, and
// cache results. Override the endpoint with NOMINATIM_URL (e.g. a self-hosted
// instance) to lift those limits.

import { TtlCache } from './cache.js';
import { fetchJson } from './http.js';

const NOMINATIM_URL = (process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '');
const TIMEOUT_MS = Number(process.env.NOMINATIM_TIMEOUT_MS || 8000);

// Geocoding is stable; cache for a day.
const cache = new TtlCache({ ttlMs: 24 * 60 * 60 * 1000, max: 1000 });

// Forward geocode a free-text query to candidate places.
// `near` ([lat,lng]) biases results toward the user's area via a viewbox.
export async function geocode(query, { limit = 5, near = null, countryCodes = '' } = {}) {
  const q = (query || '').trim();
  if (!q) return [];
  const key = `g:${q.toLowerCase()}:${limit}:${near ? near.join(',') : ''}:${countryCodes}`;
  return cache.wrap(key, async () => {
    const params = new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', limit: String(limit) });
    if (countryCodes) params.set('countrycodes', countryCodes);
    if (near && near.length === 2) {
      const [lat, lng] = near;
      const d = 0.6; // ~60km viewbox around the user, as a soft bias
      params.set('viewbox', `${lng - d},${lat + d},${lng + d},${lat - d}`);
      params.set('bounded', '0');
    }
    const data = await fetchJson(`${NOMINATIM_URL}/search?${params}`, { timeoutMs: TIMEOUT_MS });
    return (Array.isArray(data) ? data : []).map((p) => ({
      name: p.display_name,
      shortName: p.name || (p.display_name || '').split(',')[0],
      lat: Number(p.lat),
      lng: Number(p.lon),
      type: p.type,
      category: p.category || p.class
    }));
  });
}

// Reverse geocode coordinates to a human-readable address.
export async function reverseGeocode(lat, lng) {
  if (lat == null || lng == null) return null;
  const key = `r:${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
  return cache.wrap(key, async () => {
    const params = new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'jsonv2', zoom: '16' });
    const p = await fetchJson(`${NOMINATIM_URL}/reverse?${params}`, { timeoutMs: TIMEOUT_MS });
    if (!p || p.error) return null;
    const a = p.address || {};
    const area = a.suburb || a.neighbourhood || a.city_district || a.town || a.village || a.city || a.county || '';
    return {
      address: p.display_name || '',
      area,
      city: a.city || a.town || a.village || '',
      lat: Number(p.lat),
      lng: Number(p.lon)
    };
  });
}
