import { Router } from 'express';
import { db } from '../supabase.js';

export function createSosRouter(io) {
  const router = Router();

  // TRIGGER SOS Emergency
  router.post('/', async (req, res) => {
    try {
      const { lat, lng, location_name, note } = req.body;
      const event = await db.triggerSOS({
        lat: lat || 13.0848,
        lng: lng || 80.2140,
        location_name: location_name || 'Near Central Street, Anna Nagar, Chennai',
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
