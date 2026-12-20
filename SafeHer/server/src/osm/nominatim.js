// Geocoding + reverse geocoding via Nominatim (OpenStreetMap).
// Nominatim's usage policy: identify with a real User-Agent, max ~1 req/s, and
// cache results. Override the endpoint with NOMINATIM_URL (e.g. a self-hosted
// instance) to lift those limits.

import { TtlCache } from './cache.js';
import { fetchJson } from './http.js';

const NOMINATIM_URL = (process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '');
const TIMEOUT_MS = Number(process.env.NOMINATIM_TIMEOUT_MS || 8000);

// Nominatim is used only for submitted queries and reverse lookups.
// Reserve at most one public request per second across both methods.
let nextSlot = 0;
async function lookup(url) {
  if (new URL(url).hostname === 'nominatim.openstreetmap.org') {
    const now = Date.now();
    const slot = Math.max(nextSlot, now);
    if (slot - now > 3200) throw Error('Geocoder busy');
    nextSlot = slot + 1100;
    if (slot > now) await new Promise(resolve => setTimeout(resolve, slot - now));
  }
  return fetchJson(url, {timeoutMs: TIMEOUT_MS});
}

// Geocoding is stable; cache for a day.
const cache = new TtlCache({ ttlMs: 24 * 60 * 60 * 1000, max: 1000 });

// Forward geocode a free-text query to candidate places.
// `near` ([lat,lng]) biases results toward the user's area via a viewbox.
export async function geocode(query, { limit = 5, near = null, countryCodes = '' } = {}) {
  const q = (query || '').trim();
  if (!q) return [];
  const key = `g:${q.toLowerCase()}:${limit}:${near ? near.map(v => v.toFixed(2)).join(',') : ''}:${countryCodes}`;
  return cache.wrap(key, async () => {
    const params = new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', limit: String(limit) });
    if (countryCodes) params.set('countrycodes', countryCodes);
    if (near && near.length === 2) {
      const [lat, lng] = near.map(v => Number(v.toFixed(2)));
      const d = 0.6; // ~60km viewbox around the user, as a soft bias
      params.set('viewbox', `${lng - d},${lat + d},${lng + d},${lat - d}`);
      params.set('bounded', '0');
    }
    const data = await lookup(`${NOMINATIM_URL}/search?${params}`);
    return (Array.isArray(data) ? data : []).map((p) => ({
      name: p.display_name,
      shortName: p.name || (p.display_name || '').split(',')[0],
      lat: Number(p.lat),
      lng: Number(p.lon),
      type: p.type,
      category: p.category || p.class
    })).filter(p => p.name && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180);
  });
}

// Reverse geocode coordinates to a human-readable address.
export async function reverseGeocode(lat, lng) {
  if (lat == null || lng == null) return null;
  const key = `r:${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
  return cache.wrap(key, async () => {
    const params = new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'jsonv2', zoom: '18', addressdetails: '1' });
    const p = await lookup(`${NOMINATIM_URL}/reverse?${params}`);
    if (!p || p.error) return null;
    const a = p.address || {};
    const area = a.neighbourhood || a.quarter || a.suburb || a.city_district || a.town || a.village || a.city || a.county || '';
    return {
      address: p.display_name || '',
      area: [...new Set([a.road || a.pedestrian, area].filter(Boolean))].join(', '),
      city: a.city || a.town || a.village || '',
      lat: Number(p.lat),
      lng: Number(p.lon)
    };
  });
}
