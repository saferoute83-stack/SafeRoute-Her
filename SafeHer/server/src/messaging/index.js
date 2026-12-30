// Messaging service: a provider-agnostic layer for emergency / arrival
// messaging. It owns recipient consent, per-contact delivery tracking, message
// identifiers + duplicate prevention, safe retries, emergency cancellation and
// delivery-failure reporting. The transport is a pluggable provider.
//
// DEFAULT = simulated provider (no real messages). The real WhatsApp Cloud
// provider is selected only by MESSAGING_PROVIDER=whatsapp_cloud and still
// refuses to send unless WHATSAPP_ENABLED=true with credentials. Practice mode
// can NEVER send. Nothing here sends a real message by default.
import crypto from 'node:crypto';
import { STATUS, EVIDENCE, isForward } from './status.js';
import { createSimulatedProvider } from './simulatedProvider.js';
import { createWhatsAppCloudProvider, whatsappEnabled } from './whatsappCloudProvider.js';

export { STATUS, EVIDENCE } from './status.js';

function selectProvider() {
  if (process.env.MESSAGING_PROVIDER === 'whatsapp_cloud') return createWhatsAppCloudProvider();
  return createSimulatedProvider();
}

// True only when a REAL provider is both selected and fully enabled.
export function isRealMessagingEnabled() {
  return process.env.MESSAGING_PROVIDER === 'whatsapp_cloud' && whatsappEnabled();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class MessagingService {
  constructor(provider = selectProvider()) {
    this.provider = provider;
    this.consent = new Map();      // contactKey -> { granted, at }
    this.messages = new Map();     // idempotencyKey -> record
    this.byProviderId = new Map(); // providerMessageId -> idempotencyKey
    this.cancelledSessions = new Set();
    this.maxRetries = Math.min(2, Math.max(0, Math.floor(Number(process.env.MESSAGING_MAX_RETRIES ?? 2) || 0)));
  }

  providerName() { return this.provider.name; }
  realEnabled() { return this.provider.real === true && isRealMessagingEnabled(); }

  // ---- consent ----
  setConsent(contactKey, granted) {
    if (!contactKey) return { ok: false };
    this.consent.set(contactKey, { granted: granted === true, at: Date.now() });
    return { ok: true, granted: granted === true };
  }
  hasConsent(contactKey) {
    return this.consent.get(contactKey)?.granted === true;
  }

  // Stable idempotency key so retries and double-taps never double-send.
  idempotencyKey({ sessionId, contactId, kind = 'emergency' }) {
    return crypto.createHash('sha256').update(`${kind}|${sessionId}|${contactId}`).digest('hex').slice(0, 32);
  }

  record(key) { return this.messages.get(key) || null; }
  sessionStatuses(sessionId) {
    return [...this.messages.values()].filter(m => m.sessionId === sessionId)
      .map(({ idempotencyKey, contactId, status, providerMessageId, attempts }) =>
        ({ idempotencyKey, contactId, status, providerMessageId, attempts, evidence: EVIDENCE[status] }));
  }
  failureReport() {
    return [...this.messages.values()].filter(m => m.status === STATUS.FAILED)
      .map(({ contactId, sessionId, lastError, attempts }) => ({ contactId, sessionId, lastError, attempts }));
  }

  // Send a templated emergency/arrival message to one consented contact.
  // Guards: practice (never sends), consent, duplicate prevention, retries.
  async sendEmergency({ sessionId, contactId, to, template, params = [], consentKey, practice = false, kind = 'emergency' }) {
    const key = this.idempotencyKey({ sessionId, contactId, kind });

    // Practice mode must NEVER reach a provider.
    if (practice) return { key, status: STATUS.READY, practice: true, sent: false };

    if (this.cancelledSessions.has(sessionId)) return { key, status: STATUS.NOT_SENT, cancelled: true, sent: false };

    // Consent is required to message a contact through the automatic provider.
    const ck = consentKey || `${sessionId}:${contactId}`;
    if (!this.hasConsent(ck)) return { key, status: STATUS.NOT_SENT, blocked: 'no_consent', sent: false };

    // Duplicate prevention: an existing record is returned as-is.
    const existing = this.messages.get(key);
    if (existing && existing.status !== STATUS.FAILED) {
      return { key, status: existing.status, providerMessageId: existing.providerMessageId, deduped: true, sent: false };
    }

    const base = existing || {
      idempotencyKey: key, sessionId, contactId, to, template,
      status: STATUS.PREPARING, providerMessageId: null, attempts: 0, lastError: null,
      history: [{ status: STATUS.PREPARING, at: Date.now() }], createdAt: Date.now()
    };
    base.status = STATUS.PREPARING;
    this.messages.set(key, base);

    // Safe retry on retriable failures, reusing the same idempotency key.
    let last = { ok: false, status: STATUS.FAILED, error: 'not_attempted' };
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (this.cancelledSessions.has(sessionId)) { base.status = STATUS.NOT_SENT; return { key, status: STATUS.NOT_SENT, cancelled: true, sent: false }; }
      base.attempts = attempt + 1;
      last = await this.provider.sendTemplate({ to, template, params, idempotencyKey: key });
      if (last.ok) break;
      if (last.status === STATUS.DELIVERY_UNKNOWN || !last.retriable) break;
      if (attempt < this.maxRetries) await sleep(Math.min(2000, 150 * (attempt + 1)));
    }

    if (last.ok) {
      base.providerMessageId = last.providerMessageId || null;
      if (base.providerMessageId) this.byProviderId.set(base.providerMessageId, key);
      this._advance(base, last.status || STATUS.PROVIDER_ACCEPTED);
      return { key, status: base.status, providerMessageId: base.providerMessageId, sent: true, simulated: !this.provider.real };
    }
    base.lastError = last.error || 'send_failed';
    if (last.disabled) base.status = STATUS.NOT_SENT;
    else this._advance(base, last.status === STATUS.DELIVERY_UNKNOWN ? STATUS.DELIVERY_UNKNOWN : STATUS.FAILED);
    return { key, status: base.status, error: base.lastError, disabled: last.disabled === true, sent: false };
  }

  _advance(record, next) {
    if (!record || (next === STATUS.FAILED && [STATUS.DELIVERED, STATUS.READ].includes(record.status))) return;
    if (next === STATUS.FAILED || isForward(record.status, next)) {
      record.status = next;
      record.history.push({ status: next, at: Date.now() });
    }
  }

  // Apply one provider status update (from a webhook) by provider message id.
  applyProviderStatus(providerMessageId, status) {
    const key = this.byProviderId.get(providerMessageId);
    if (!key) return { ok: false, reason: 'unknown_message' };
    const rec = this.messages.get(key);
    if (!rec) return { ok: false, reason: 'unknown_message' };
    const before = rec.status;
    this._advance(rec, status);
    return { ok: true, key, contactId: rec.contactId, from: before, to: rec.status };
  }

  // Legacy parsed callbacks are only available to the in-process simulator.
  ingestWebhook(body) {
    if (this.provider.real !== false || this.provider.name !== 'simulated') {
      return { received: 0, applied: 0, updates: [], rejected: 'invalid_signature' };
    }
    const updates = this.provider.parseWebhook(body) || [];
    const applied = [];
    for (const u of updates) {
      const r = this.applyProviderStatus(u.providerMessageId, u.status);
      if (r.ok) applied.push(r);
    }
    return { received: updates.length, applied: applied.length, updates: applied };
  }

  // Emergency cancellation: stop any further sends/retries for a session. A
  // message already accepted by the provider cannot be recalled; this prevents
  // NEW sends and records the cancellation.
  cancelSession(sessionId) {
    this.cancelledSessions.add(sessionId);
    return { ok: true, sessionId };
  }

  verifyWebhook(params) { return this.provider.verifyWebhook(params); }
}

// Shared singleton used by the routes.
export const messaging = new MessagingService();
