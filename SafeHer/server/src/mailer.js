// Transactional email (password reset, email verification, email-change
// confirmation) over SMTP via nodemailer.
//
// Configuration is entirely through environment variables — NO credentials in
// code or git. When SMTP is not configured the mailer is a safe no-op that logs
// a warning, so the app runs fine in development and the auth endpoints keep
// their honest, non-enumerating responses. Set these to enable real delivery:
//
//   SMTP_HOST   e.g. smtp.gmail.com
//   SMTP_PORT   e.g. 587 (STARTTLS) or 465 (TLS)
//   SMTP_USER   SMTP username
//   SMTP_PASS   SMTP password / app password
//   SMTP_FROM   From header, e.g. "SafeHer Route <no-reply@yourdomain.com>"
//   SMTP_SECURE optional "true" to force TLS (defaults to true when port=465)
//
// APP_BASE_URL (or RENDER_EXTERNAL_URL) is used to build links in the emails.

import nodemailer from 'nodemailer';

const {
  SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_SECURE
} = process.env;

let transporter = null;
let configured = false;
let devInbox = false;

// Simulated inbox: a non-production transport that NEVER opens a connection or
// sends real email. Enable with MAIL_DEV_INBOX=true (ignored in production and
// whenever real SMTP_* are set). It lets the full register → link → verify flow
// be exercised end-to-end with the link captured ONLY in this in-memory buffer
// (retrievable via recentDevMail()); the link/token is never written to logs.
const devMessages = [];

if (SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS) {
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
    console.warn('[Mailer] SMTP configuration failed:', err.message);
  }
} else if (process.env.MAIL_DEV_INBOX === 'true' && process.env.NODE_ENV !== 'production') {
  // nodemailer's jsonTransport serialises the message instead of sending it.
  transporter = nodemailer.createTransport({ jsonTransport: true });
  configured = true;
  devInbox = true;
  console.warn('[Mailer] SIMULATED dev inbox enabled (MAIL_DEV_INBOX) — NO real email is sent; links are kept in memory only (recentDevMail), never logged.');
} else {
  console.warn('[Mailer] SMTP not configured — auth emails will not be delivered until SMTP_* env vars are set.');
}

export function isMailerConfigured() {
  return configured;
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

// Mask a recipient for logs: p***@domain.com (never log a raw address).
function maskRecipient(email) {
  const [user, domain] = String(email || '').split('@');
  return domain ? `${(user || '').slice(0, 1)}***@${domain}` : '***';
}

const FROM = SMTP_FROM || 'SafeHer Route <no-reply@safeher.local>';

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

// Send an email. Returns { sent: boolean, skipped?: boolean }. Never throws for
// an unconfigured mailer (the caller's uniform response must not change); a real
// send error is logged (code only — never the recipient or body) and surfaced
// as sent:false. Transient failures are retried a bounded number of times.
export async function sendMail({ to, subject, text, html }) {
  if (!configured || !transporter) {
    console.warn('[Mailer] Skipped (SMTP not configured):', subject);
    return { sent: false, skipped: true };
  }
  let lastErr;
  for (let attempt = 0; attempt <= MAIL_MAX_RETRIES; attempt++) {
    try {
      const info = await transporter.sendMail({ from: FROM, to, subject, text, html });
      if (devInbox) {
        // Nothing left the server. Capture the link in memory ONLY so the flow can
        // be verified locally; keep just the last few so this can't grow without
        // bound. The link/token is deliberately NOT logged — the log records only
        // that a simulated message was captured, with the recipient masked.
        const link = extractLink(text);
        devMessages.push({ to, subject, link, at: new Date().toISOString() });
        if (devMessages.length > 20) devMessages.shift();
        console.log(`[Mailer:dev-inbox] captured "${subject}" for ${maskRecipient(to)} (link withheld; use recentDevMail()).`);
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
