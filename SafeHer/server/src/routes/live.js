import { Router } from 'express';
import { db } from '../supabase.js';
import { authenticate } from '../auth-middleware.js';

export function createLiveRouter(io) {
  const router = Router();

  // GET live sharing session — public share link (session ids are unguessable).
  router.get('/:id', async (req, res) => {
    try {
      const session = await db.getLiveSession(req.params.id);
      if (!session) {
        return res.status(404).json({ success: false, error: 'Live location link not found or expired.' });
      }
      res.json({ success: true, session });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // CREATE / START live sharing session (authenticated)
  router.post('/', authenticate, async (req, res) => {
    try {
      const session = await db.createLiveSession(req.body);
      if (io) {
        io.emit('live_session_started', session);
      }
      res.status(201).json({ success: true, session });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // UPDATE live location and battery (authenticated)
  router.put('/:id', authenticate, async (req, res) => {
    try {
      const updated = await db.updateLiveSession(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({ success: false, error: 'Session not found' });
      }

      if (io) {
        // Broadcast to specific recipient room and global
        io.to(`session_${req.params.id}`).emit('location_update', updated);
        io.emit('live_update', updated);
      }

      res.json({ success: true, session: updated });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // STOP live sharing session (authenticated)
  router.delete('/:id', authenticate, async (req, res) => {
    try {
      await db.stopLiveSession(req.params.id);
      if (io) {
        io.to(`session_${req.params.id}`).emit('sharing_stopped', { sessionId: req.params.id });
        io.emit('sharing_stopped', { sessionId: req.params.id });
      }
      res.json({ success: true, message: 'Live sharing stopped.' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}
