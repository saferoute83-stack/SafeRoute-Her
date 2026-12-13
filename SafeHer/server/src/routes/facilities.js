import { Router } from 'express';
import { db } from '../supabase.js';
import { facilitiesNearPoint } from '../osm/overpass.js';
import { haversineMeters } from '../osm/geo.js';

const router = Router();
const DEFAULT_RADIUS_M = Number(process.env.FACILITIES_RADIUS_M || 2500);

function matchesCategory(fac, category) {
  if (!category || category === 'All') return true;
  const a = (fac.category || '').toLowerCase().replace(/s$/, '');
  const b = category.toLowerCase().replace(/[^\w\s]/g, '').trim().replace(/s$/, '');
  return a === b || a.includes(b) || b.includes(a);
}

function matchesSearch(fac, search) {
  if (!search) return true;
  const q = search.toLowerCase();
  return (fac.name || '').toLowerCase().includes(q) || (fac.address || '').toLowerCase().includes(q);
}

// Real nearby facilities from OpenStreetMap when coordinates are supplied.
async function handleNearby(req, res) {
  const { category, search, lat, lng, radius } = req.query;
  const hasCoords = lat != null && lng != null && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng));

  // Without a location we cannot query live POIs; return the seed list (used by
  // admin / back-compat), never fabricated per-location data.
  if (!hasCoords) {
    const facilities = await db.getFacilities(category, search);
    return res.json({ success: true, source: 'seed', count: facilities.length, facilities });
  }

  const uLat = Number(lat), uLng = Number(lng);
  const radiusM = Math.min(8000, Math.max(300, Number(radius) || DEFAULT_RADIUS_M));

  try {
    const raw = await facilitiesNearPoint(uLat, uLng, radiusM);
    const facilities = raw
      .map((f) => ({ ...f, distance_km: Number((haversineMeters(uLat, uLng, f.lat, f.lng) / 1000).toFixed(2)) }))
      .filter((f) => matchesCategory(f, category) && matchesSearch(f, search))
      .sort((a, b) => a.distance_km - b.distance_km);
    res.json({ success: true, source: 'openstreetmap', count: facilities.length, facilities });
  } catch (err) {
    // Honest degradation — no invented facilities.
    res.status(503).json({
      success: false,
      degraded: true,
      error: 'Live facility data is temporarily unavailable. Emergency numbers below still work.',
      facilities: []
    });
  }
}

router.get('/', handleNearby);
router.get('/nearby', handleNearby);

export default router;
