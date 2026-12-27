// Messaging routes. By DEFAULT the released surface is config-only and every
// other path returns 404 — exactly the quarantine Codex applied. The secure,
// owner-scoped endpoints are mounted ONLY when MESSAGING_API_ENABLED=true, so
// automatic messaging stays disabled in production until the owner approves.
//
// The secure endpoints fix the issues Codex flagged: records are owner-scoped
// and persisted (store.js), the recipient phone is resolved server-side from the
// owner's trusted contacts (never browser-supplied), the template is chosen
// server-side, consent must be recipient-confirmed, and webhooks are verified.
// The manual wa.me sharing in the SOS screen is unchanged and remains the
// fallback. See docs/WHATSAPP-CLOUD-API.md.
import { Router } from 'express';
import crypto from 'node:crypto';
import { authenticate } from '../auth-middleware.js';
import { db } from '../supabase.js';
import { SecureMessagingService, realMessagingEnabled } from '../messaging/secure.js';

const router = Router();

// Capabilities only — no secrets, no in-memory state. Always available.
router.get('/config', (_req, res) => res.json({
  success: true,
  provider: realMessagingEnabled() ? 'whatsapp_cloud' : 'disabled',
  realMessagingEnabled: realMessagingEnabled(),
  manualFallbackAlwaysAvailable: true,
  consentRequired: true
}));

if (process.env.MESSAGING_API_ENABLED === 'true') {
  const svc = new SecureMessagingService({
    // Resolve the recipient ONLY from the authenticated owner's own contacts.
    resolveContact: async (ownerId, contactId) => {
      const contacts = await db.getContacts(ownerId);
      return (contacts || []).find(c => String(c.id) === String(contactId)) || null;
    }
  });
  mountSecureEndpoints(router, svc);
}

// Everything else is disabled.
router.use((_req, res) => res.status(404).json({ success: false, sent: false, error: 'Automatic messaging is disabled.' }));
export default router;

function mountSecureEndpoints(router, svc) {
  // Webhook verification (Meta hub.* GET). Public by design.
  router.get('/webhook', (req, res) => {
    const r = svc.verifyWebhook({ mode: req.query['hub.mode'], token: req.query['hub.verify_token'], challenge: req.query['hub.challenge'] });
    return r.ok ? res.status(200).send(String(r.challenge ?? '')) : res.sendStatus(403);
  });

  // Webhook receipts. Public but HMAC-verified over the exact bytes Meta sent.
  router.post('/webhook', async (req, res) => {
    const raw = Buffer.isBuffer(req.rawBody) ? req.rawBody : Buffer.from(JSON.stringify(req.body || {}));
    if (!signatureOk(raw, req.get('X-Hub-Signature-256'))) return res.sendStatus(403);
    const result = await svc.ingestWebhook(req.body || {});
    res.status(200).json({ success: true, received: result.received, applied: result.applied });
  });

  // Recipient confirms consent via a one-time token (recipient is not logged in).
  router.post('/consent/confirm', async (req, res) => {
    const token = req.body?.token;
    if (!token) return res.status(400).json({ success: false, error: 'A token is required.' });
    const r = await svc.confirmConsent(token);
    return r.ok ? res.json({ success: true }) : res.status(400).json({ success: false, error: 'Invalid or used token.' });
  });

  // Owner requests consent for one of THEIR contacts; returns a token to deliver
  // to the recipient out of band (never a real message is sent here).
  router.post('/consent/request', authenticate, async (req, res) => {
    const { contactId } = req.body || {};
    if (!contactId) return res.status(400).json({ success: false, error: 'A contactId is required.' });
    const r = await svc.requestConsent(req.user.sub, contactId);
    return r.ok ? res.json({ success: true, confirmToken: r.confirmToken }) : res.status(404).json({ success: false, error: 'Unknown contact.' });
  });

  router.post('/consent/revoke', authenticate, async (req, res) => {
    const { contactId } = req.body || {};
    if (!contactId) return res.status(400).json({ success: false, error: 'A contactId is required.' });
    await svc.revokeConsent(req.user.sub, contactId);
    res.json({ success: true });
  });

  // Send via the provider. The browser supplies only contactId + sessionId;
  // the phone and template are resolved server-side. Simulated unless enabled.
  router.post('/send', authenticate, async (req, res) => {
    const { sessionId, contactId, kind, practice } = req.body || {};
    if (!sessionId || !contactId) return res.status(400).json({ success: false, error: 'sessionId and contactId are required.' });
    const r = await svc.sendEmergency({ ownerId: req.user.sub, sessionId, contactId, kind, practice: practice === true });
    res.json({ success: r.sent || r.deduped === true || r.practice === true, ...r });
  });

  // Owner-scoped status reads — only the caller's own records.
  router.get('/session/:sessionId/status', authenticate, async (req, res) => {
    res.json({ success: true, statuses: await svc.sessionStatuses(req.user.sub, req.params.sessionId) });
  });
  router.post('/cancel', authenticate, async (req, res) => {
    const { sessionId } = req.body || {};
    if (!sessionId) return res.status(400).json({ success: false, error: 'A sessionId is required.' });
    res.json({ success: true, ...(await svc.cancel(req.user.sub, sessionId)) });
  });
  router.get('/failures', authenticate, async (req, res) => {
    res.json({ success: true, failures: await svc.failures(req.user.sub) });
  });
}

// When a real provider is enabled the app secret is REQUIRED; otherwise (tests /
// simulated) an unsigned webhook is accepted so the parser can be exercised.
function signatureOk(rawBuf, header) {
  const secret = (process.env.WHATSAPP_APP_SECRET || '').trim();
  if (!secret) return !realMessagingEnabled();
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBuf).digest('hex');
  const a = Buffer.from(String(header || '')); const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
