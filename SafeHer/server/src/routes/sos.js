import { Router } from 'express';
import { db } from '../supabase.js';

export function createSosRouter() {
  const router = Router();

  // TRIGGER SOS Emergency
  router.post('/', async (req, res) => {
    try {
      const { lat, lng, location_name } = req.body || {};

      // An SOS must carry the user's REAL location. Never fabricate one: if no
      // valid coordinates were supplied we reject rather than stamp a made-up
      // place on the event. The on-screen emergency actions (Call 112, share)
      // still work regardless — the client never blocks on this request.
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return res.status(400).json({
          success: false,
          error: 'Your current location is required to record an SOS. Enable location access and try again.'
        });
      }

      const event = await db.triggerSOS({
        lat, lng,
        // Prefer the client-resolved place name; otherwise use the raw
        // coordinates. Never invent a street or city.
        location_name: (location_name && String(location_name).trim())
          || `${lat.toFixed(5)}, ${lng.toFixed(5)}`
      }, req.user.sub);

      // SOS activation is private to this requester. Location sharing is
      // separate, explicitly initiated and scoped to a tracking link.
      res.status(201).json({
        success: true,
        message: 'Emergency mode activated. Use Call 112 and share your live location with a trusted contact.',
        event
      });
    } catch (err) {
      res.status(503).json({ success: false, error: 'The emergency record could not be saved.' });
    }
  });

  // Legacy clients can dismiss their local panel without affecting other users.
  router.post('/cancel', (req, res) => {
    res.json({ success: true, message: 'Emergency panel dismissed.' });
  });

  return router;
}
