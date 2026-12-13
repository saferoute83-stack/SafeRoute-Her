import { Router } from 'express';
import { db } from '../supabase.js';
import { authenticate } from '../auth-middleware.js';

// User-facing read side of announcements & notifications. These are the ONLY
// way an ordinary user receives messages: a notification exists only because an
// admin published an announcement (routine admin actions never create any).

// GET /api/announcements — published announcements only.
export const announcementsRouter = Router();
announcementsRouter.get('/', authenticate, async (req, res) => {
  try {
    res.json({ success: true, announcements: await db.listPublishedAnnouncements() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// /api/notifications — the signed-in user's own notifications.
export const notificationsRouter = Router();

notificationsRouter.get('/', authenticate, async (req, res) => {
  try {
    const r = await db.getNotifications(req.user.sub);
    res.json({ success: true, notifications: r.notifications, unread: r.unread });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

notificationsRouter.post('/read-all', authenticate, async (req, res) => {
  try {
    const r = await db.markAllNotificationsRead(req.user.sub);
    res.json({ success: true, count: r.count });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

notificationsRouter.post('/:id/read', authenticate, async (req, res) => {
  try {
    const r = await db.markNotificationRead(req.user.sub, req.params.id);
    res.json({ success: r.ok });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
