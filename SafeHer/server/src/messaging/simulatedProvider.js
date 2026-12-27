// Simulated messaging provider — the DEFAULT. It never opens a network
// connection and never sends a real message. It lets the whole messaging
// pipeline (accept → delivered → read / failed) and its statuses be exercised
// in automated tests and local runs, with no cost and no real recipients.
import crypto from 'node:crypto';
import { STATUS, fromWhatsAppStatus } from './status.js';

export function createSimulatedProvider() {
  const sent = []; // in-memory record of what WOULD have been sent

  return {
    name: 'simulated',
    real: false,

    // Pretend-accept a templated message. Returns a provider message id and the
    // honest "accepted" status — never "delivered" (there is no real recipient).
    async sendTemplate({ to, template, params = [], idempotencyKey }) {
      if (!to || !template) return { ok: false, status: STATUS.FAILED, error: 'missing to/template' };
      const providerMessageId = 'sim-' + crypto.randomUUID();
      sent.push({ providerMessageId, to, template, params, idempotencyKey, at: Date.now() });
      return { ok: true, providerMessageId, status: STATUS.PROVIDER_ACCEPTED };
    },

    // Webhook verification handshake (mirrors Meta's hub.* challenge). In the
    // simulated provider the verify token is MESSAGING_WEBHOOK_VERIFY_TOKEN.
    verifyWebhook({ mode, token, challenge }) {
      const expected = process.env.MESSAGING_WEBHOOK_VERIFY_TOKEN || '';
      if (mode === 'subscribe' && expected && token === expected) return { ok: true, challenge };
      return { ok: false };
    },

    // Parse a status-callback body into [{ providerMessageId, status }] using the
    // same shape Meta posts, so tests exercise the real parser.
    parseWebhook(body) {
      const out = [];
      for (const entry of body?.entry || []) {
        for (const change of entry.changes || []) {
          for (const st of change.value?.statuses || []) {
            const status = fromWhatsAppStatus(st.status);
            if (status && st.id) out.push({ providerMessageId: st.id, status, recipient: st.recipient_id });
          }
        }
      }
      return out;
    },

    // ---- test-only helpers (not used in production paths) ----
    _sent: sent,
    // Build a Meta-shaped status webhook body to drive delivered/read/failed.
    buildStatusWebhook(providerMessageId, waStatus, recipient = '15550000000') {
      return { entry: [{ changes: [{ value: { statuses: [{ id: providerMessageId, status: waStatus, recipient_id: recipient, timestamp: String(Math.floor(Date.now() / 1000)) }] } }] }] };
    }
  };
}
