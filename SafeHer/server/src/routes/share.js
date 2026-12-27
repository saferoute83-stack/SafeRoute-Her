import { Router } from 'express';
import { db } from '../supabase.js';
import { authenticate } from '../auth-middleware.js';

// Live-location sharing routes. Mounted at /api/share.
//
//   POST   /api/share                 (auth)  create a session, return token + tracking URL
//   GET    /api/share/:token          (public) recipient reads latest location
//   POST   /api/share/:token/location (auth, owner) push a GPS fix
//   POST   /api/share/:token/stop     (auth, owner) stop sharing
//
// Location writes require JWT and ownership. Receipts use a per-link code. Reads are by token
// only (capability) so a trusted contact can open the link without an account;
// the global per-minute rate limiter in index.js throttles abusive polling.
export function createShareRouter(io) {
  const router = Router();

  // CREATE a sharing session (authenticated owner).
  router.post('/', authenticate, async (req, res) => {
    try {
      const { destination, contactIds, drill, notifyOnArrival } = req.body || {};
      if (destination != null && (!Number.isFinite(destination.lat) || !Number.isFinite(destination.lng) ||
          Math.abs(destination.lat) > 90 || Math.abs(destination.lng) > 180))
        return res.status(400).json({success:false,error:'Invalid destination.'});
      const session = db.createShareSession(req.user.sub, {
        ownerName: req.user.name || 'A SafeHer user',
        destination,
        contactIds,
        drill,                 // practice run — tracked, but the client must not message contacts
        notifyOnArrival        // user consent for a safe-arrival notification
      });
      if (!await db.confirmShareWrite(session)) {
        db.stopShareSession(session.token, req.user.sub);
        return res.status(503).json({ success: false, error: 'Could not start a tracking link. Try again.' });
      }
      const base = process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL ||
        (process.env.NODE_ENV !== 'production' ? req.protocol + '://' + req.get('host') : '');
      const trackingUrl = new URL('/t/' + session.token, base).href;
      res.status(201).json({
        success: true,
        token: session.token,
        trackingUrl,
        receipts: session.receipts.map(({contactId,code})=>({ contactId, code })),
        expiresAt: session.expiresAt,
        drill: session.drill,
        notifyOnArrival: session.notifyOnArrival
      });
    } catch (err) {
      res.status(503).json({ success: false, error: 'Tracking link unavailable.' });
    }
  });

  // Only the owner receives contact IDs. The recipient submits their random
  // code in a POST body and learns nothing about other recipients.
  router.get('/active', authenticate, (req, res) => {
    res.json({success:true, sessions: db.openShares(req.user.sub)});
  });
  router.get('/:token/receipts', authenticate, (req,res) => {
    const receipts = db.shareReceipts(req.params.token, req.user.sub);
    if (!receipts) return res.status(404).json({success:false});
    res.json({success:true,receipts});
  });
  router.post('/:token/acknowledge', async (req,res) => {
    const result = await db.acknowledgeShare(req.params.token,req.body?.code).catch(()=> 'retry');
    if (result !== 'ok') return res.status(result === 'retry' ? 503 : 404).json({success:false});
    res.json({success:true});
  });

  // READ latest location for recipients (token only, no account needed).
  router.get('/:token', (req, res) => {
    const view = db.getPublicShareView(req.params.token);
    if (view.status === 'not_found') {
      return res.status(404).json({ success: false, status: 'not_found', error: 'This tracking link is invalid or has expired.' });
    }
    // Ended/expired links return 410 Gone so the tracker page shows a clear
    // "sharing ended" message and stops polling.
    if (view.status === 'ended') {
      return res.status(410).json({ success: false, status: 'ended', stoppedReason: view.stoppedReason });
    }
    res.json({ success: true, ...view });
  });

  // UPDATE location (authenticated owner only).
  router.post('/:token/location', authenticate, async (req, res) => {
    const { lat, lng, accuracy, address, battery, timestamp } = req.body || {};
    const result = db.updateShareLocation(req.params.token, req.user.sub, { lat, lng, accuracy, address, battery, timestamp });

    if (result.status === 'not_found') return res.status(404).json({ success: false, error: 'Session not found.' });
    if (result.status === 'forbidden') return res.status(403).json({ success: false, error: 'You do not own this sharing session.' });
    if (result.ok && result.session.active && !await db.confirmShareWrite(result.session)) {
      return res.status(503).json({success:false,error:'Location could not be confirmed.'});
    }
    if (result.session?.active === false && !await db.confirmShareWrite(result.session)) {
      return res.status(503).json({ success: false, status: 'stop_unconfirmed', error: 'Retry stopping this link.' });
    }
    if (result.status === 'ended') return res.status(410).json({ success: false, status: 'ended', error: 'This session has ended.' });
    if (result.status === 'bad_fix') return res.status(400).json({ success: false, error: 'Invalid GPS coordinates.' });

    // Push the new fix to any recipient watching this token's room.
    if (io) {
      const payload = {
        token: req.params.token,
        current: result.session.current,
        active: result.session.active,
        stoppedReason: result.session.stoppedReason
      };
      if (payload.active) io.to(`track_${req.params.token}`).emit('track_update', payload);
      if (!result.session.active) {
        io.to(`track_${req.params.token}`).emit('track_ended', { token: req.params.token, stoppedReason: result.session.stoppedReason });
      }
    }

    res.json({
      success: true,
      arrived: result.arrived,
      drill: result.drill,
      notifyOnArrival: result.notifyOnArrival,
      active: result.session.active,
      stoppedReason: result.session.stoppedReason,
      arrivalStreak: result.arrivalStreak,
      confirmationsNeeded: result.confirmationsNeeded
    });
  });

  // STOP sharing (authenticated owner only).
  router.post('/:token/stop', authenticate, async (req, res) => {
    const result = db.stopShareSession(req.params.token, req.user.sub, 'manual');
    if (result.status === 'not_found') return res.status(404).json({ success: false, error: 'Session not found.' });
    if (result.status === 'forbidden') return res.status(403).json({ success: false, error: 'You do not own this sharing session.' });

    if (!await db.confirmShareWrite(result.session)) {
      return res.status(503).json({ success: false, status: 'stop_unconfirmed', error: 'Retry stopping this link.' });
    }
    if (io) {
      io.to(`track_${req.params.token}`).emit('track_ended', { token: req.params.token, stoppedReason: 'manual' });
    }
    res.json({ success: true, confirmed: true, message: 'Sharing stopped.' });
  });

  return router;
}
