// Password reset, email verification and address changes. See docs/EMAIL-PROVIDERS.md.
// Transport acceptance is the strongest result available here, not inbox delivery.
import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';

const {
  SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_SECURE
} = process.env;
// HTTPS email APIs (Resend / Brevo). PREFERRED on Render's free tier, which
// blocks outbound SMTP ports (25/465/587) so nodemailer SMTP cannot deliver
// there. Keys are read from env only — never in code or git.
const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
const BREVO_API_KEY = (process.env.BREVO_API_KEY || '').trim();
const EMAIL_PROVIDER = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();

let transporter = null;
let configured = false;
let devInbox = false;
const devMessages = [];
const FROM = SMTP_FROM?.trim() || '';
const address = /^[^<>\r\n]*<([^<>]+)>$/.exec(FROM)?.[1]?.trim() || FROM;
const validSender = /^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/.test(address) &&
  !/[\r\n]/.test(FROM) && !/\.(local|invalid)$/i.test(address);
const production = process.env.NODE_ENV === 'production';
function hasSecureLinkOrigin() {
  try {
    const base = appBaseUrl();
    const url = new URL(base);
    return url.protocol === 'https:' && base === url.origin;
  } catch { return false; }
}

function pickTransport() {
  // Simulation must take precedence even on a laptop with live keys.
  if (process.env.MAIL_DEV_INBOX === 'true') return production ? 'none' : 'dev-inbox';
  if (production && (!hasSecureLinkOrigin() || !validSender)) return 'none';
  const port = Number(SMTP_PORT);
  const smtp = SMTP_HOST && SMTP_USER && SMTP_PASS && Number.isInteger(port) && port>0 && port<=65535;
  const available = { resend: validSender && RESEND_API_KEY, brevo: validSender && BREVO_API_KEY, smtp };
  // Never route an explicitly selected provider's messages to a different vendor.
  if (EMAIL_PROVIDER) return Object.hasOwn(available,EMAIL_PROVIDER) && available[EMAIL_PROVIDER] ? EMAIL_PROVIDER : 'none';
  if (RESEND_API_KEY && BREVO_API_KEY) return 'none';
  if (RESEND_API_KEY) return available.resend ? 'resend' : 'none';
  if (BREVO_API_KEY) return available.brevo ? 'brevo' : 'none';
  return smtp ? 'smtp' : 'none';
}
let transport = pickTransport();

if (transport === 'smtp') {
  const port = Number(SMTP_PORT);
  try {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      requireTLS: process.env.NODE_ENV === 'production' && port !== 465,
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
      port,
      secure: SMTP_SECURE ? SMTP_SECURE === 'true' : port === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS }
    });
    configured = true;
    console.log('[Mailer] SMTP configured — transactional email is enabled.');
  } catch (err) {
    transport = 'none';
    console.warn('[Mailer] SMTP configuration failed.');
  }
} else if (transport === 'resend' || transport === 'brevo') {
  // HTTPS API transport — no socket is opened until a message is actually sent.
  configured = true;
  console.log(`[Mailer] HTTPS email API configured (${transport}) — transactional email is enabled.`);
} else if (transport === 'dev-inbox') {
  // nodemailer's jsonTransport serialises the message instead of sending it.
  transporter = nodemailer.createTransport({ jsonTransport: true });
  configured = true;
  devInbox = true;
  console.warn('[Mailer] SIMULATED dev inbox enabled (MAIL_DEV_INBOX) — NO real email is sent; links are kept in memory only (recentDevMail), never logged.');
} else {
  console.warn('[Mailer] Email disabled. Check the provider, credentials, sender and link origin.');
}

export function isMailerConfigured() {
  return configured;
}

// Which transport is active — for health reporting (never exposes secrets).
export function mailerTransport() {
  return transport;
}

// True when email is "configured" only via the simulated dev inbox (no real
// delivery). Callers/UX can use this to say verification is simulated, not real.
export function isMailerSimulated() {
  return devInbox;
}

// The most recent simulated messages (newest last), for local verification and
// tests. Empty unless the dev inbox is enabled. Never populated in production.
export function recentDevMail() {
  return devMessages.slice();
}

// Pull the link out of a plain-text email body (reset / verify / email-change).
function extractLink(text) {
  const m = String(text || '').match(/https?:\/\/\S+/);
  return m ? m[0] : '';
}

// Base URL for links in emails (no trailing slash).
export function appBaseUrl() {
  return (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:10000').replace(/\/+$/, '');
}

// A transient SMTP failure is worth retrying (temporary 4xx reply, or a
// connection-level problem). A permanent failure (5xx, bad recipient) is not —
// retrying it only delays the uniform response and wastes the connection.
const MAIL_MAX_RETRIES = Math.min(2, Math.max(0, Math.floor(Number(process.env.MAIL_MAX_RETRIES ?? 2) || 0)));
function isTransientMailError(err) {
  const rc = Number(err?.responseCode);
  if (Number.isFinite(rc) && rc > 0) return rc >= 400 && rc < 500; // 4xx transient, 5xx permanent
  const CONN = new Set(['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'ECONNRESET', 'EDNS', 'EAI_AGAIN', 'EPIPE']);
  return CONN.has(err?.code) && err?.command !== 'DATA'; // no SMTP reply ⇒ only retry known connection errors
}

// Build the provider-specific HTTPS request. Returns { url, headers, body }.
// The API key is placed in a header only — never logged, never in the URL.
function buildProviderRequest({ to, subject, text, html }) {
  if (transport === 'resend') {
    return {
      url: 'https://api.resend.com/emails',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: { from: FROM, to: [to], subject, html, text }
    };
  }
  return {
    url: 'https://api.brevo.com/v3/smtp/email',
    headers: { 'api-key': BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
    body: { sender: { email: address, name: 'SafeHer Route' }, to: [{ email: to }], subject, htmlContent: html, textContent: text }
  };
}

// A network timeout can happen after acceptance. Resend deduplicates
// retries with an idempotency key. On Brevo, retry only explicit throttling.
async function httpsSend(message) {
  const timeout = Math.min(15000, Math.max(1000, Math.floor(Number(process.env.MAIL_HTTP_TIMEOUT_MS) || 10000)));
  const { url, headers, body } = buildProviderRequest(message);
  const deduplicated = transport === 'resend';
  if (deduplicated) headers['Idempotency-Key'] = randomUUID();
  const deadline = Date.now() + timeout;
  let status = 0;
  for (let attempt = 0; attempt <= MAIL_MAX_RETRIES; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    let delay = 200 * (attempt + 1);
    try {
      const res = await fetch(url, {
        method:'POST', redirect:'error', headers, body:JSON.stringify(body),
        signal:AbortSignal.timeout(remaining)
      });
      status = res.status;
      if (res.ok) {
        const result = await res.json().catch(()=>null);
        const receipt = deduplicated ? result?.id : result?.messageId;
        if (typeof receipt !== 'string' || !receipt.trim()) break;
        return attempt ? { sent:true, retries:attempt } : { sent:true };
      }
      if (res.body) await res.body.cancel().catch(()=>{});
      if (status !== 429 && !(deduplicated && status >= 500)) break;
      const wait = res.headers.get('Retry-After');
      if (wait) {
        const ms = /^\d+$/.test(wait) ? Number(wait)*1000 : Date.parse(wait)-Date.now();
        if (!Number.isFinite(ms)) break;
        delay = Math.max(delay,ms);
      }
    } catch {
      status = 0;
      if (!deduplicated) break;
    }
    if (attempt === MAIL_MAX_RETRIES || Date.now()+delay >= deadline) break;
    await new Promise(resolve=>setTimeout(resolve,delay));
  }
  console.warn('[Mailer] HTTPS submission unconfirmed',transport,status || 'network');
  return { sent:false, error:'Delivery unavailable.' };
}

// Send an email. Returns { sent: boolean, skipped?: boolean }. Never throws for
// an unconfigured mailer (the caller's uniform response must not change); a real
// send error is logged (code only — never the recipient or body) and surfaced
// as sent:false. Transient failures are retried a bounded number of times.
export async function sendMail({ to, subject, text, html }) {
  if (!configured) {
    console.warn('[Mailer] Skipped because email is disabled.');
    return { sent: false, skipped: true };
  }
  if (transport === 'resend' || transport === 'brevo') {
    return httpsSend({ to, subject, text, html });
  }
  let lastErr;
  for (let attempt = 0; attempt <= MAIL_MAX_RETRIES; attempt++) {
    try {
      const info = await transporter.sendMail({ from: FROM || 'no-reply@safeher.local', to, subject, text, html });
      if (devInbox) {
        // Nothing left the server. Capture the link in memory ONLY so the flow can
        // be verified locally; keep just the last few so this can't grow without
        // bound. The link/token is deliberately NOT logged — the log records only
        // that a simulated message was captured.
        const link = extractLink(text);
        devMessages.push({ to, subject, link, at: new Date().toISOString() });
        if (devMessages.length > 20) devMessages.shift();
        console.log('[Mailer:dev-inbox] Captured a simulated message.');
        return { sent: true, simulated: true };
      }
      // Each transactional message has one recipient. SMTP acceptance is not proof of inbox delivery.
      if (!info?.accepted?.length) return { sent: false, error: 'Delivery unavailable.' };
      return attempt > 0 ? { sent: true, retries: attempt } : { sent: true };
    } catch (err) {
      lastErr = err;
      if (attempt < MAIL_MAX_RETRIES && isTransientMailError(err)) {
        await new Promise(r => setTimeout(r, Math.min(2000, 200 * (attempt + 1))));
        continue; // retry the transient failure
      }
      break; // permanent failure, or retries exhausted
    }
  }
  console.warn('[Mailer] Send failed:', lastErr?.code || lastErr?.responseCode || 'transport');
  return { sent: false, error: 'Delivery unavailable.' };
}

// --- Message builders (plain, link-based; no tracking, no third-party pixels) -

export function passwordResetEmail(resetUrl) {
  return {
    subject: 'Reset your SafeHer Route password',
    text: `We received a request to reset your SafeHer Route password.\n\n` +
      `Reset it here (link expires soon): ${resetUrl}\n\n` +
      `If you did not request this, you can safely ignore this email — your password will not change.`,
    html: `<p>We received a request to reset your SafeHer Route password.</p>` +
      `<p><a href="${resetUrl}">Reset your password</a> (this link expires soon).</p>` +
      `<p>If you did not request this, you can safely ignore this email — your password will not change.</p>`
  };
}

export function verifyEmailEmail(verifyUrl) {
  return {
    subject: 'Verify your SafeHer Route email',
    text: `Welcome to SafeHer Route!\n\nPlease verify your email address: ${verifyUrl}\n\n` +
      `If you did not create this account, you can ignore this email.`,
    html: `<p>Welcome to SafeHer Route!</p>` +
      `<p>Please <a href="${verifyUrl}">verify your email address</a>.</p>` +
      `<p>If you did not create this account, you can ignore this email.</p>`
  };
}

export function emailChangeEmail(confirmUrl) {
  return {
    subject: 'Confirm your new SafeHer Route email',
    text: `You requested to change the email on your SafeHer Route account.\n\n` +
      `Confirm this new address: ${confirmUrl}\n\n` +
      `If you did not request this, ignore this email and your address will stay the same.`,
    html: `<p>You requested to change the email on your SafeHer Route account.</p>` +
      `<p><a href="${confirmUrl}">Confirm this new address</a>.</p>` +
      `<p>If you did not request this, ignore this email and your address will stay the same.</p>`
  };
}
