import { Router } from 'express';
import { db } from '../supabase.js';
import { authenticate } from '../auth-middleware.js';

export function createAlertsRouter(io) {
  const router = Router();

  // GET community alerts (optional ?category=Harassment)
  router.get('/', async (req, res) => {
    try {
      const { category } = req.query;
      const alerts = await db.getAlerts(category);
      res.json({ success: true, alerts });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // POST new incident report (authenticated)
  router.post('/', authenticate, async (req, res) => {
    try {
      const { title, category, risk_level, location_name, lat, lng, details } = req.body;
      if (!title || !category || !location_name) {
        return res.status(400).json({ success: false, error: 'Title, category and location are required.' });
      }

      const newAlert = await db.createAlert({
        title,
        category,
        risk_level: risk_level || 'Medium Risk',
        location_name,
        lat: lat || 13.0830,
        lng: lng || 80.2150,
        details: details || '',
        reported_by: (req.user && req.user.name) ? req.user.name : 'Community member'
      });

      // Real-time broadcast to all connected users
      if (io) {
        io.emit('new_alert', newAlert);
      }

      res.status(201).json({ success: true, alert: newAlert });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}
