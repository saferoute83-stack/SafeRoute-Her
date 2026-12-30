// WhatsApp Business Cloud API provider (Meta Graph API).
//
// DISABLED BY DEFAULT. It only sends when ALL of these hold:
//   MESSAGING_PROVIDER=whatsapp_cloud
//   WHATSAPP_ENABLED=true
//   Phone ID, access token, app secret and webhook verification token set
// Otherwise sendTemplate() returns a 'disabled' result and NOTHING is sent.
// This keeps real (paid) messaging off until Meta setup is complete and the
// owner approves. Credentials come only from env — never hard-coded, never
// logged. See docs/WHATSAPP-CLOUD-API.md.
import crypto from 'node:crypto';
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
  return process.env.MESSAGING_PROVIDER === 'whatsapp_cloud' &&
    process.env.WHATSAPP_ENABLED === 'true' && whatsappConfigured();
}

// A connection can fail after the recipient was queued. Never replay such a POST.
function uncertain(error) {
  return { ok: false, status: STATUS.DELIVERY_UNKNOWN, retriable: false, error };
}

export function createWhatsAppCloudProvider() {
  return {
    name: 'whatsapp_cloud',
    real: true,

    async sendTemplate({ to, template, params = [] }) {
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
          method: 'POST', redirect: 'error',
          headers: {
            Authorization: `Bearer ${c.accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(Number(process.env.WHATSAPP_TIMEOUT_MS || 10000))
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (res.status >= 500 || res.status === 408 || res.status < 400) return uncertain('unconfirmed');
          const code = Number.isSafeInteger(data?.error?.code) ? data.error.code : res.status;
          return { ok: false, status: STATUS.FAILED, retriable: false, error: `wa_api_${code}` };
        }
        const id = data?.messages?.[0]?.id;
        if (typeof id !== 'string' || !id.trim()) return uncertain('unconfirmed');
        return { ok: true, providerMessageId: id.trim(), status: STATUS.PROVIDER_ACCEPTED };
      } catch (err) {
        return uncertain(err?.name === 'TimeoutError' ? 'timeout' : 'network');
      }
    },

    // GET webhook verification (Meta hub.* handshake).
    verifyWebhook({ mode, token, challenge }) {
      const expected = creds().verifyToken;
      if (mode === 'subscribe' && expected && token === expected) return { ok: true, challenge };
      return { ok: false };
    },

    // POST webhook authenticity: Meta signs the delivery with
    //   X-Hub-Signature-256: sha256=<hex HMAC-SHA256(app secret, raw body)>
    // Verify over the EXACT bytes received, before the body is trusted or
    // parsed. Without a valid signature a forged POST must never advance a
    // status, so "delivered"/"read" always rest on provider evidence.
    // Returns a boolean only; the secret is never logged or returned.
    verifySignature(rawBody, signatureHeader) {
      const secret = creds().appSecret;
      if (!secret || typeof signatureHeader !== 'string' ||
          !(typeof rawBody === 'string' || Buffer.isBuffer(rawBody))) return false;
      const m = /^sha256=([0-9a-fA-F]{64})$/.exec(String(signatureHeader || '').trim());
      if (!m) return false;
      const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody ?? ''), 'utf8');
      const expected = crypto.createHmac('sha256', secret).update(body).digest();
      let given;
      try { given = Buffer.from(m[1], 'hex'); } catch { return false; }
      if (given.length !== expected.length) return false;
      return crypto.timingSafeEqual(given, expected);
    },

    // Parse Meta's status-callback body into canonical status updates.
    parseWebhook(body) {
      const out = [];
      if (!Array.isArray(body?.entry)) return out;
      for (const entry of body.entry) {
        if (!Array.isArray(entry?.changes)) continue;
        for (const change of entry.changes) {
          if (!Array.isArray(change?.value?.statuses)) continue;
          for (const st of change.value.statuses) {
            if (typeof st?.id !== 'string' || typeof st.status !== 'string') continue;
            const status = fromWhatsAppStatus(st.status);
            if (status && st.id) out.push({ providerMessageId: st.id, status, recipient: st.recipient_id });
          }
        }
      }
      return out;
    }
  };
}
