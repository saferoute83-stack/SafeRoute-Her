import { Router } from 'express';
import { db } from '../supabase.js';

const router = Router();

// GET facilities with filtering by category, search term, and live GPS coordinates
router.get('/', async (req, res) => {
  try {
    const { category, search, lat, lng, area } = req.query;
    const facilities = await db.getFacilities(category, search, lat, lng, area);
    res.json({ success: true, count: facilities.length, facilities });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/facilities/nearby dedicated endpoint
router.get('/nearby', async (req, res) => {
  try {
    const { category, search, lat, lng, area } = req.query;
    const facilities = await db.getFacilities(category, search, lat, lng, area);
    res.json({ success: true, count: facilities.length, facilities });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
