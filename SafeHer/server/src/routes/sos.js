import { Router } from 'express';
import { db } from '../supabase.js';

export function createSosRouter(io) {
  const router = Router();

  // TRIGGER SOS Emergency
  router.post('/', async (req, res) => {
    try {
      const { lat, lng, location_name, note } = req.body;
      const latN = Number(lat);
      const lngN = Number(lng);

      // An SOS must carry the user's REAL location. Never fabricate one: if no
      // valid coordinates were supplied we reject rather than stamp a made-up
      // place on the event. The on-screen emergency actions (Call 112, share)
      // still work regardless — the client never blocks on this request.
      if (!Number.isFinite(latN) || !Number.isFinite(lngN)) {
        return res.status(400).json({
          success: false,
          error: 'Your current location is required to record an SOS. Enable location access and try again.'
        });
      }

      const event = await db.triggerSOS({
        lat: latN,
        lng: lngN,
        // Prefer the client-resolved place name; otherwise use the raw
        // coordinates. Never invent a street or city.
        location_name: (location_name && String(location_name).trim())
          || `${latN.toFixed(5)}, ${lngN.toFixed(5)}`,
        note: note || 'Emergency SOS triggered by user!'
      }, req.user && req.user.sub);

      // Real-time broadcast to any connected dashboards. This is an in-app
      // signal only — SafeHer does not contact police or message contacts.
      if (io) {
        io.emit('sos_alert', {
          event,
          message: 'Emergency SOS activated by a user.',
          timestamp: new Date().toISOString()
        });
      }

      res.status(201).json({
        success: true,
        message: 'Emergency mode activated. Use Call 112 and share your live location with a trusted contact.',
        event
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // CANCEL SOS
  router.post('/cancel', (req, res) => {
    if (io) {
      io.emit('sos_cancelled', { timestamp: new Date().toISOString() });
    }
    res.json({ success: true, message: 'SOS alert cancelled.' });
  });

  return router;
}
