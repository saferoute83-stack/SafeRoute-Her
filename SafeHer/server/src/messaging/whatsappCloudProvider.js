// WhatsApp Business Cloud API provider (Meta Graph API).
//
// DISABLED BY DEFAULT. It only sends when ALL of these hold:
//   MESSAGING_PROVIDER=whatsapp_cloud
//   WHATSAPP_ENABLED=true
//   WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN set
// Otherwise sendTemplate() returns a 'disabled' result and NOTHING is sent.
// This keeps real (paid) messaging off until Meta setup is complete and the
// owner approves. Credentials come only from env — never hard-coded, never
// logged. See docs/WHATSAPP-CLOUD-API.md.
import { STATUS, fromWhatsAppStatus } from './status.js';

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';

function creds() {
  return {
    phoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
    accessToken: (process.env.WHATSAPP_ACCESS_TOKEN || '').trim(),
    verifyToken: (process.env.MESSAGING_WEBHOOK_VERIFY_TOKEN || '').trim(),
    appSecret: (process.env.WHATSAPP_APP_SECRET || '').trim()
  };
}

export function whatsappConfigured() {
  const c = creds();
  return !!(c.phoneNumberId && c.accessToken && c.appSecret && c.verifyToken);
}

// The single gate that allows a real send. False unless explicitly enabled.
export function whatsappEnabled() {
  return process.env.WHATSAPP_ENABLED === 'true' && whatsappConfigured();
}

export function createWhatsAppCloudProvider() {
  return {
    name: 'whatsapp_cloud',
    real: true,

    async sendTemplate({ to, template, params = [], idempotencyKey }) {
      if (!whatsappEnabled()) {
        // Hard stop: never fall through to a real send when disabled.
        return { ok: false, status: STATUS.NOT_SENT, disabled: true, error: 'WhatsApp provider is disabled.' };
      }
      const c = creds();
      const components = params.length
        ? [{ type: 'body', parameters: params.map(t => ({ type: 'text', text: String(t) })) }]
        : undefined;
      const payload = {
        messaging_product: 'whatsapp',
        to: String(to).replace(/\D/g, ''),
        type: 'template',
        template: { name: template, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' }, ...(components && { components }) }
      };
      try {
        const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${c.phoneNumberId}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${c.accessToken}`,
            'Content-Type': 'application/json',
            // Meta honours an idempotency key to de-duplicate retries.
            ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey })
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(Number(process.env.WHATSAPP_TIMEOUT_MS || 10000))
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // Never log tokens or recipient numbers; surface only the Meta code.
          const code = data?.error?.code || res.status;
          return { ok: false, status: STATUS.FAILED, retriable: res.status >= 500 || res.status === 429, error: `wa_api_${code}` };
        }
        const providerMessageId = data?.messages?.[0]?.id || null;
        if (!providerMessageId) return { ok:false, retriable:false, error:'unconfirmed' };
        return { ok: true, providerMessageId, status: STATUS.PROVIDER_ACCEPTED };
      } catch (err) {
        return { ok: false, status: STATUS.FAILED, retriable: false, error: err.name === 'TimeoutError' ? 'timeout' : 'network' };
      }
    },

    // GET webhook verification (Meta hub.* handshake).
    verifyWebhook({ mode, token, challenge }) {
      const expected = creds().verifyToken;
      if (mode === 'subscribe' && expected && token === expected) return { ok: true, challenge };
      return { ok: false };
    },

    // Parse Meta's status-callback body into canonical status updates.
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
    }
  };
}
