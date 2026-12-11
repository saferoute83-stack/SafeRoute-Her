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

      // Real-time broadcast to all connected apps/recipients
      if (io) {
        io.emit('sos_alert', {
          event,
          message: 'EMERGENCY: SOS Distress alert triggered!',
          timestamp: new Date().toISOString()
        });
      }

      res.status(201).json({
        success: true,
        message: 'Emergency SOS dispatched to Police and Trusted Contacts.',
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
