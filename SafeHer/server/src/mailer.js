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
} else {
  console.warn('[Mailer] SMTP not configured — auth emails will not be delivered until SMTP_* env vars are set.');
}

export function isMailerConfigured() {
  return configured;
}

const FROM = SMTP_FROM || 'SafeHer Route <no-reply@safeher.local>';

// Base URL for links in emails (no trailing slash).
export function appBaseUrl() {
  return (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:10000').replace(/\/+$/, '');
}

// Send an email. Returns { sent: boolean, skipped?: boolean }. Never throws for
// an unconfigured mailer (the caller's uniform response must not change); a real
// send error is logged and surfaced as sent:false.
export async function sendMail({ to, subject, text, html }) {
  if (!configured || !transporter) {
    console.warn('[Mailer] Skipped (SMTP not configured):', subject);
    return { sent: false, skipped: true };
  }
  try {
    const info = await transporter.sendMail({ from: FROM, to, subject, text, html });
    // Each transactional message has one recipient. SMTP acceptance is not proof of inbox delivery.
    if (!info?.accepted?.length) return { sent: false, error: 'Delivery unavailable.' };
    return { sent: true };
  } catch (err) {
    console.warn('[Mailer] Send failed:', err.code || 'transport');
    return { sent: false, error: 'Delivery unavailable.' };
  }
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
