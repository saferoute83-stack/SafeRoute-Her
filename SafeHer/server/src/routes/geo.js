import { localPlaces } from '../osm/local-places.js';
import { Router } from 'express';
import { geocode, reverseGeocode } from '../osm/nominatim.js';

const router = Router();

// Use POST to keep partial text and the coarse viewport out of URL logs.
router.post('/suggest', (req,res) => {
  const {q,lat,lng} = req.body ?? {};
  if (typeof q !== 'string' || q.trim().length < 3 || q.length > 120 ||
      !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180)
    return res.status(400).json({success:false,results:[]});
  res.json({success:true,results:localPlaces(q,[lat,lng])});
});

// GET /api/geo/search?q=...&lat=..&lng=.. — forward geocode (destination search).
router.get('/search', async (req, res) => {
  try {
    const { q, lat, lng, limit } = req.query;
    if (typeof q !== 'string' || !q.trim() || q.length > 200) {
      return res.status(400).json({ success: false, error: 'A search query (q) is required.' });
    }
    const near = (lat != null && lng != null && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180)
      ? [Number(lat), Number(lng)] : null;
    const results = await geocode(String(q), { limit: Math.max(1, Math.min(10, Math.floor(Number(limit)) || 5)), near });
    res.json({ success: true, results });
  } catch (err) {
    res.status(503).json({ success: false, error: 'Location search is temporarily unavailable.', results: [] });
  }
});

// GET /api/geo/reverse?lat=..&lng=.. — reverse geocode (coords -> address).
router.get('/reverse', async (req, res) => {
  try {
    const { lat, lng } = req.query;
    if (!lat?.trim?.() || !lng?.trim?.() || !(Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180)) {
      return res.status(400).json({ success: false, error: 'lat and lng are required.' });
    }
    const place = await reverseGeocode(Number(lat), Number(lng));
    res.json({ success: true, place });
  } catch (err) {
    res.status(503).json({ success: false, error: 'Reverse geocoding is temporarily unavailable.', place: null });
  }
});

export default router;
