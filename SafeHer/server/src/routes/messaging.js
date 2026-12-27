// Messaging routes: the official-provider path (automatic emergency / arrival
// messaging + delivery receipts). DISABLED BY DEFAULT — the simulated provider
// is used unless WhatsApp Cloud is explicitly configured and enabled, and this
// path never replaces the existing manual WhatsApp (wa.me) sharing in the SOS
// screen, which stays as the fallback.
//
// Shared SOS interfaces (share.js / sos.js / SOSCenter.tsx) are intentionally
// NOT modified here — this router is self-contained and additive. See
// docs/WHATSAPP-CLOUD-API.md for how Codex can wire these statuses into the UI.
import express from 'express';
import crypto from 'node:crypto';
import { authenticate } from '../auth-middleware.js';
import { messaging, isRealMessagingEnabled } from '../messaging/index.js';

const router = express.Router();

const EMERGENCY_TEMPLATE = process.env.WHATSAPP_EMERGENCY_TEMPLATE || 'safeher_emergency';
const ARRIVAL_TEMPLATE = process.env.WHATSAPP_ARRIVAL_TEMPLATE || 'safeher_arrival';

// --- Public config (no secrets) so the client/UX can show whether automatic
//     provider messaging is available or whether only the manual flow applies.
router.get('/config', (_req, res) => {
  res.json({
    success: true,
    provider: messaging.providerName(),
    realMessagingEnabled: isRealMessagingEnabled(), // false by default
    manualFallbackAlwaysAvailable: true,
    consentRequired: true
  });
});

// --- Webhook verification (Meta hub.* GET handshake). Public by design.
router.get('/webhook', (req, res) => {
  const result = messaging.verifyWebhook({
    mode: req.query['hub.mode'], token: req.query['hub.verify_token'], challenge: req.query['hub.challenge']
  });
  if (result.ok) return res.status(200).send(String(result.challenge ?? ''));
  return res.sendStatus(403);
});

// Verify Meta's X-Hub-Signature-256 over the raw body. When a real provider is
// enabled the app secret is REQUIRED; a missing/invalid signature is rejected.
function signatureOk(rawBuf, header) {
  const secret = (process.env.WHATSAPP_APP_SECRET || '').trim();
  if (!secret) return !isRealMessagingEnabled(); // real provider ⇒ secret mandatory
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBuf).digest('hex');
  const a = Buffer.from(String(header || '')); const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// --- Webhook delivery/read/failed receipts. Public (signature-authenticated).
//     The HMAC is computed over the exact bytes Meta sent (captured as
//     req.rawBody by the app's JSON parser), while req.body is the parsed JSON.
router.post('/webhook', (req, res) => {
  const raw = Buffer.isBuffer(req.rawBody) ? req.rawBody : Buffer.from(JSON.stringify(req.body || {}));
  if (!signatureOk(raw, req.get('X-Hub-Signature-256'))) return res.sendStatus(403);
  const result = messaging.ingestWebhook(req.body || {});
  // Always 200 so Meta does not retry a payload we have already processed.
  res.status(200).json({ success: true, received: result.received, applied: result.applied });
});

// --- Recipient consent (owner-authenticated). Consent is required before the
//     automatic provider may message a contact.
router.post('/consent', authenticate, (req, res) => {
  const { contactId, granted } = req.body || {};
  if (!contactId) return res.status(400).json({ success: false, error: 'A contactId is required.' });
  const key = `${req.user.sub}:${contactId}`;
  const r = messaging.setConsent(key, granted === true);
  res.json({ success: true, contactId, granted: r.granted });
});

// --- Send an emergency/arrival message via the provider (owner-authenticated).
//     Simulated by default; practice mode never sends; consent + dedup enforced.
router.post('/send', authenticate, async (req, res) => {
  const { sessionId, contactId, to, kind, practice } = req.body || {};
  if (!sessionId || !contactId || !to) {
    return res.status(400).json({ success: false, error: 'sessionId, contactId and to are required.' });
  }
  const template = kind === 'arrival' ? ARRIVAL_TEMPLATE : EMERGENCY_TEMPLATE;
  const result = await messaging.sendEmergency({
    sessionId, contactId, to, template, params: Array.isArray(req.body?.params) ? req.body.params : [],
    consentKey: `${req.user.sub}:${contactId}`, practice: practice === true, kind: kind === 'arrival' ? 'arrival' : 'emergency'
  });
  // Honest surface: never claim more than the provider evidence supports.
  res.json({ success: result.sent || result.deduped === true || result.practice === true, ...result });
});

// --- Per-session delivery statuses (owner-authenticated).
router.get('/session/:sessionId/status', authenticate, (req, res) => {
  res.json({ success: true, statuses: messaging.sessionStatuses(req.params.sessionId) });
});

// --- Emergency cancellation: stop further sends/retries for a session.
router.post('/cancel', authenticate, (req, res) => {
  const { sessionId } = req.body || {};
  if (!sessionId) return res.status(400).json({ success: false, error: 'A sessionId is required.' });
  res.json({ success: true, ...messaging.cancelSession(sessionId) });
});

// --- Delivery-failure report (owner-authenticated).
router.get('/failures', authenticate, (_req, res) => {
  res.json({ success: true, failures: messaging.failureReport() });
});

export default router;
