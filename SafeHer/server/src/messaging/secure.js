// Secure, owner-scoped messaging service (Task 4). Resolves the fixes Codex
// required before the messaging endpoints may be re-enabled:
//   - persistent, owner-scoped records (via store.js) — no cross-user access
//   - recipient-confirmed consent (a token the recipient confirms)
//   - the recipient phone is resolved SERVER-SIDE from the owner's trusted
//     contacts — the browser never supplies a number
//   - the template is chosen server-side from `kind` — never browser-supplied
//   - persistent message identifiers + idempotency-key de-dup across restarts
//   - safe retry, cancellation, per-contact statuses, verified webhooks
// Automatic messaging stays DISABLED until approved; real sends are gated by the
// provider (whatsappEnabled()). Practice mode never reaches a provider.
import crypto from 'node:crypto';
import { STATUS, EVIDENCE, isForward, fromWhatsAppStatus } from './status.js';
import { createSimulatedProvider } from './simulatedProvider.js';
import { createWhatsAppCloudProvider, whatsappEnabled } from './whatsappCloudProvider.js';
import * as store from './store.js';

const EMERGENCY_TEMPLATE = process.env.WHATSAPP_EMERGENCY_TEMPLATE || 'safeher_emergency';
const ARRIVAL_TEMPLATE = process.env.WHATSAPP_ARRIVAL_TEMPLATE || 'safeher_arrival';

function selectProvider() {
  return process.env.MESSAGING_PROVIDER === 'whatsapp_cloud'
    ? createWhatsAppCloudProvider() : createSimulatedProvider();
}
export function realMessagingEnabled() {
  return process.env.MESSAGING_PROVIDER === 'whatsapp_cloud' && whatsappEnabled();
}

const contactDigest = contact => contact?.phone && contact.is_active !== false
  ? store.hashToken(String(contact.phone)) : null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MAX_RETRIES = Math.min(2, Math.max(0, Math.floor(Number(process.env.MESSAGING_MAX_RETRIES ?? 2) || 0)));

export class SecureMessagingService {
  // `resolveContact(ownerId, contactId)` MUST return the owner's contact
  // (or null). Injected so the service never trusts a browser-supplied number.
  constructor({ provider = selectProvider(), resolveContact } = {}) {
    this.provider = provider;
    this.resolveContact = resolveContact;
  }
  providerName() { return realMessagingEnabled() ? this.provider.name : 'disabled'; }

  idemKey(ownerId, sessionId, contactId, kind) {
    return crypto.createHash('sha256').update(`${ownerId}|${sessionId}|${contactId}|${kind}`).digest('hex').slice(0, 40);
  }

  // ---- recipient-confirmed consent ----
  // Owner asks a contact for consent. Returns a one-time token the RECIPIENT
  // confirms (e.g. via a link); consent is not "granted" until confirmed.
  async requestConsent(ownerId, contactId) {
    const contact = this.resolveContact ? await this.resolveContact(ownerId, contactId) : null;
    if (!contactDigest(contact)) return { ok: false, error: 'unknown_contact' };
    const token = crypto.randomBytes(24).toString('base64url');
    await store.upsertConsent(ownerId, contactId, { status:'pending', contact_digest:contactDigest(contact),
      expires_at:new Date(Date.now()+15*60*1000).toISOString(), token_hash: store.hashToken(token), confirmed_at: null });
    return { ok: true, confirmToken: token }; // the token is delivered to the recipient out of band
  }
  async confirmConsent(token) {
    const r = await store.confirmConsentByToken(store.hashToken(token));
    return r ? { ok: true, ...r } : { ok: false, error: 'invalid_or_used' };
  }
  async revokeConsent(ownerId, contactId) {
    await store.upsertConsent(ownerId, contactId, { status: 'revoked', token_hash: null });
    return { ok: true };
  }
  async hasConfirmedConsent(ownerId, contactId) {
    const c = await store.getConsent(ownerId, contactId);
    if (c?.status !== 'granted' || !c.contact_digest) return false;
    return c.contact_digest === contactDigest(await this.resolveContact(ownerId,contactId));
  }

  // ---- send ----
  async sendEmergency({ ownerId, sessionId, contactId, kind = 'emergency', practice = false }) {
    kind = kind === 'arrival' ? 'arrival' : 'emergency';
    const key = this.idemKey(ownerId, sessionId, contactId, kind);

    // Resolve the recipient from the owner's own contacts — never from input.
    const contact = this.resolveContact ? await this.resolveContact(ownerId, contactId) : null;
    if (!contactDigest(contact)) return { key, status: STATUS.NOT_SENT, blocked: 'unknown_contact', sent: false };

    if (practice) return { key, status: STATUS.READY, practice: true, sent: false };

    // Recipient-confirmed consent is required.
    if (!(await this.hasConfirmedConsent(ownerId, contactId))) {
      return { key, status: STATUS.NOT_SENT, blocked: 'no_consent', sent: false };
    }

    // Cross-restart de-dup: an existing record is returned as-is.
    const existing = await store.getDeliveryByIdem(key);
    if (existing && existing.cancelled) return { key, status: STATUS.NOT_SENT, cancelled: true, sent: false };
    if (existing) {
      return { key, status: existing.status, providerMessageId: existing.provider_message_id, deduped: true, sent: false };
    }
    const rec = await store.createDelivery({
      user_id: ownerId, contact_id: String(contactId), session_id: String(sessionId), kind,
      idempotency_key: key, status: STATUS.PREPARING
    });

    // Only the winner of the unique insert may contact the provider.
    if (!rec) return { key, status:STATUS.PREPARING, deduped:true, sent:false };
    const template = kind === 'arrival' ? ARRIVAL_TEMPLATE : EMERGENCY_TEMPLATE;
    let last = { ok: false, status: STATUS.FAILED, error: 'not_attempted' };
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const consent = await store.getConsent(ownerId,contactId);
      const active = await this.resolveContact(ownerId,contactId);
      const claim = await store.getDeliveryByIdem(key);
      if (!claim || claim.cancelled || consent?.status !== 'granted' ||
          consent.contact_digest !== contactDigest(contact) || contactDigest(active) !== contactDigest(contact)) {
        await store.updateDelivery(key,{status:STATUS.NOT_SENT,cancelled:true});
        return {key,status:STATUS.NOT_SENT,sent:false,cancelled:true};
      }
      last = await this.provider.sendTemplate({ to: contact.phone, template, params: [], idempotencyKey: key });
      await store.updateDelivery(key, { attempts: attempt + 1 });
      if (last.ok || last.status === STATUS.DELIVERY_UNKNOWN || !last.retriable) break;
      if (attempt < MAX_RETRIES) await sleep(Math.min(2000, 150 * (attempt + 1)));
    }

    if (last.ok) {
      await store.updateDelivery(key, { provider_message_id: last.providerMessageId || null, status: last.status || STATUS.PROVIDER_ACCEPTED });
      return { key, status: last.status || STATUS.PROVIDER_ACCEPTED, providerMessageId: last.providerMessageId || null, sent: true, simulated: !this.provider.real };
    }
    const status = last.disabled ? STATUS.NOT_SENT :
      last.status === STATUS.DELIVERY_UNKNOWN ? STATUS.DELIVERY_UNKNOWN : STATUS.FAILED;
    await store.updateDelivery(key, { status, last_error: last.error || 'send_failed' });
    return { key, status, error: last.error || 'send_failed', disabled: last.disabled === true, sent: false };
  }

  // ---- webhook ingest (provider receipts) ----
  // Only the in-process simulator can pass a parsed body. The HTTP webhook
  // path MUST instead pass { rawBody, signature }: the provider then confirms
  // the signature over the exact bytes before anything is parsed or trusted,
  // and the parsed payload is taken from those same bytes. A forged, unsigned
  // or tampered POST is rejected and advances no status.
  async ingestWebhook(body, opts = {}) {
    let payload = body;
    const simulated = this.provider.real === false && this.provider.name === 'simulated';
    if (!simulated || opts.rawBody !== undefined || opts.signature !== undefined) {
      if (typeof this.provider.verifySignature !== 'function' ||
          !this.provider.verifySignature(opts.rawBody, opts.signature)) {
        return { received: 0, applied: 0, rejected: 'invalid_signature' };
      }
      try {
        payload = JSON.parse(Buffer.isBuffer(opts.rawBody) ? opts.rawBody.toString('utf8') : String(opts.rawBody));
      } catch {
        return { received: 0, applied: 0, rejected: 'invalid_body' };
      }
    }
    const updates = this.provider.parseWebhook(payload) || [];
    let applied = 0;
    for (const u of updates) {
      const rec = await store.getDeliveryByProviderId(u.providerMessageId);
      if (!rec) continue;
      // Never downgrade a proven delivered/read with a late failure/accepted.
      const regressFail = u.status === STATUS.FAILED && [STATUS.DELIVERED, STATUS.READ].includes(rec.status);
      if (!regressFail && (isForward(rec.status,u.status) ||
          (u.status === STATUS.FAILED && rec.status === STATUS.PROVIDER_ACCEPTED))) {
        if (await store.updateDelivery(rec.idempotency_key,{status:u.status},rec.status)) applied++;
      }
    }
    return { received: updates.length, applied };
  }

  // ---- owner-scoped reads ----
  async sessionStatuses(ownerId, sessionId) {
    const rows = await store.listDeliveries(ownerId, sessionId);
    return rows.map(r => ({ contactId: r.contact_id, sessionId: r.session_id, status: r.status,
      providerMessageId: r.provider_message_id, attempts: r.attempts, evidence: EVIDENCE[r.status] }));
  }
  async failures(ownerId) {
    const rows = await store.listDeliveries(ownerId);
    return rows.filter(r => r.status === STATUS.FAILED)
      .map(r => ({ contactId: r.contact_id, sessionId: r.session_id, lastError: r.last_error, attempts: r.attempts }));
  }
  async cancel(ownerId, sessionId) {
    await store.cancelSession(ownerId, sessionId);
    return { ok: true, sessionId };
  }

  verifyWebhook(params) { return this.provider.verifyWebhook(params); }
  fromWhatsAppStatus(s) { return fromWhatsAppStatus(s); }
}
