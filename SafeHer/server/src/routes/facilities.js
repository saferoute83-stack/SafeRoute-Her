import { Router } from 'express';
import { facilitiesNearPoint } from '../osm/overpass.js';
import { haversineMeters } from '../osm/geo.js';

const router = Router();
const DEFAULT_RADIUS_M = Number(process.env.FACILITIES_RADIUS_M || 2500);

function matchesCategory(fac, category) {
  if (!category || category === 'All') return true;
  const a = (fac.category || '').toLowerCase().replace(/ies$/, 'y').replace(/s$/, '');
  const b = category.toLowerCase().replace(/[^\w\s]/g, '').trim().replace(/ies$/, 'y').replace(/s$/, '');
  return !!a && !!b && (a === b || a.includes(b) || b.includes(a));
}

function matchesSearch(fac, search) {
  if (!search) return true;
  const q = search.toLowerCase();
  return (fac.name || '').toLowerCase().includes(q) || (fac.address || '').toLowerCase().includes(q);
}

// Real nearby facilities from OpenStreetMap when coordinates are supplied.
async function handleNearby(req, res) {
  const { category, search, lat, lng, radius } = req.query;
  if (!lat?.trim?.() || !lng?.trim?.() || !(Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180)
      || (category != null && typeof category !== 'string') || (search != null && typeof search !== 'string')) {
    return res.status(400).json({success:false, facilities:[], error:'A valid location is required.'});
  }

  const uLat = Number(lat), uLng = Number(lng);
  const radiusM = Math.min(8000, Math.max(300, Number(radius) || DEFAULT_RADIUS_M));

  try {
    const raw = await facilitiesNearPoint(uLat, uLng, radiusM);
    const facilities = raw
      .filter((f) => matchesCategory(f, category) && matchesSearch(f, search))
      .map(f => ({ f, metres:haversineMeters(uLat, uLng, f.lat, f.lng) }))
      .filter(row => row.metres <= radiusM)
      .sort((a,b) => a.metres - b.metres)
      .map(({f,metres}) => ({...f, distance_km:Number((metres/1000).toFixed(3))}));
    res.json({ success: true, source: 'openstreetmap', asOf: raw.asOf, degraded: !!raw.partial, count: facilities.length, facilities });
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
