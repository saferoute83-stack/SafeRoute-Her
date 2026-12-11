import nodemailer from 'nodemailer';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

// In-Memory Verification Token Store
// Key: email -> { token: string, type: 'login' | 'register', userData: object, expiresAt: number }
export const tokenStore = new Map();

/**
 * Helper to create an active Nodemailer SMTP transporter
 */
export function getSmtpTransporter() {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  if (!user || !pass) return null;

  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: user,
      pass: pass
    }
  });
}

/**
 * Dispatch an email using SMTP (Nodemailer) as primary, with Resend API fallback.
 * Allows sending authentication tokens to ANY email address entered by the user!
 */
export async function sendEmail({ to, subject, html, text }) {
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  // SAF-021: the sender identity is taken from configuration only. No personal
  // or hardcoded address is baked into the source; fall back to a neutral,
  // project-domain no-reply address when nothing is configured.
  const smtpFrom = process.env.SMTP_FROM || `"SafeHer Route" <${smtpUser || 'no-reply@safeherroute.com'}>`;

  // 1. Primary: SMTP Delivery (delivers to ANY email entered by user without restriction)
  if (smtpUser && smtpPass) {
    try {
      const transporter = getSmtpTransporter();
      if (transporter) {
        const info = await transporter.sendMail({
          from: smtpFrom,
          to: Array.isArray(to) ? to.join(', ') : to,
          subject: subject,
          text: text,
          html: html
        });
        console.log(`[SafeHer Email] Live email dispatched via SMTP to ${to} (MessageId: ${info.messageId})`);
        return { success: true, provider: 'smtp', id: info.messageId };
      }
    } catch (smtpErr) {
      console.error('[SafeHer SMTP Error]', smtpErr.message);
      // Fall through to Resend
    }
  }

  // 2. Secondary: Resend REST API
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL || 'SafeHer Route <onboarding@resend.dev>';

  if (apiKey && apiKey !== 'YOUR_RESEND_API_KEY' && apiKey.length > 5) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromEmail,
          to: Array.isArray(to) ? to : [to],
          subject: subject,
          html: html,
          text: text
        })
      });

      const data = await response.json();
      if (response.ok) {
        console.log(`[SafeHer Resend] Live email dispatched via Resend to ${to} (ID: ${data.id})`);
        return { success: true, provider: 'resend', id: data.id };
      } else {
        console.warn('[SafeHer Resend Warning]', data.message || data);
      }
    } catch (err) {
      console.warn('[SafeHer Resend Network Error]', err.message);
    }
  }

  console.warn(`[SafeHer Email] Transports unavailable. Simulating email to <${to}>: ${subject}`);
  return {
    success: false,
    simulated: true,
    error: 'Email delivery in simulated mode.'
  };
}

// Backwards compatibility alias
export const sendResendEmail = sendEmail;

/**
 * Generate a 6-digit security token and send it to ANY email entered by the user
 */
export async function createAndSendVerificationToken({ email, type = 'login', userData = {} }) {
  const normalizedEmail = email.trim().toLowerCase();
  // Cryptographically secure 6-digit numeric token
  const token = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes expiry

  // Store in memory (attempts counter supports brute-force lockout)
  tokenStore.set(normalizedEmail, {
    token,
    type,
    userData,
    expiresAt,
    attempts: 0,
    createdAt: Date.now()
  });

  const subject = `SafeHer Route: Your ${type === 'register' ? 'Registration' : 'Login'} Security Token: ${token}`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>SafeHer Route Security Token</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
        .card { max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05); }
        .header { background: linear-gradient(135deg, #064e3b 0%, #047857 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0; font-size: 13px; color: #a7f3d0; font-weight: 500; }
        .content { padding: 32px 28px; }
        .badge { display: inline-block; padding: 4px 12px; background: #ecfdf5; color: #047857; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-bottom: 16px; border: 1px solid #a7f3d0; }
        .token-box { margin: 24px 0; background: #f0fdf4; border: 2px dashed #059669; border-radius: 12px; padding: 20px; text-align: center; }
        .token { font-family: 'Courier New', Courier, monospace; font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #064e3b; margin: 0; }
        .meta { font-size: 12px; color: #64748b; margin-top: 8px; }
        .footer { padding: 20px 28px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; text-align: center; line-height: 1.5; }
        .shield-icon { font-size: 28px; margin-bottom: 8px; display: inline-block; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <span class="shield-icon">🛡️</span>
          <h1>SafeHer Route</h1>
          <p>Safer Journeys. Smarter Choices.</p>
        </div>
        <div class="content">
          <div class="badge">🔒 Identity Verification</div>
          <h2 style="font-size: 18px; margin: 0 0 10px; color: #0f172a;">Your Authentication Token</h2>
          <p style="font-size: 14px; line-height: 1.5; color: #475569; margin: 0;">
            Use the 6-digit security token below to complete your ${type === 'register' ? 'account registration' : 'sign in'} on the SafeHer Route web app.
          </p>
          <div class="token-box">
            <p class="token">${token}</p>
            <p class="meta">⏱️ Valid for 10 minutes • Do not share this code</p>
          </div>
          <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
            Sent to: <strong>${normalizedEmail}</strong>. If you did not request this code, someone may have entered your email by mistake. Your account remains completely secure.
          </p>
        </div>
        <div class="footer">
          SafeHer Route AI Navigation & Women Safety Platform<br>
          Emergency SOS &bull; GPS Corridor Guidance &bull; 24/7 Facility Protection
        </div>
      </div>
    </body>
    </html>
  `;

  const text = `SafeHer Route: Your verification token is ${token}. Valid for 10 minutes.`;

  const emailResult = await sendEmail({
    to: normalizedEmail,
    subject,
    html,
    text
  });

  // SECURITY: never return the OTP to the client in production. It is exposed
  // only in non-production (dev/demo convenience for auto-fill) and must be
  // delivered solely via email when NODE_ENV=production.
  const exposeToken = process.env.NODE_ENV !== 'production';

  return {
    success: true,
    email: normalizedEmail,
    ...(exposeToken ? { token } : {}), // dev/demo only — suppressed in production
    emailSent: emailResult.success,
    provider: emailResult.provider || (emailResult.simulated ? 'simulated' : 'none'),
    id: emailResult.id || null,
    simulated: emailResult.simulated || false,
    message: emailResult.success
      ? `Verification token has been sent to ${normalizedEmail} via ${emailResult.provider === 'smtp' ? 'Gmail SMTP' : 'Resend'}.`
      : `Verification token generated for ${normalizedEmail}.`
  };
}

/**
 * Verify a token provided by user
 */
export function verifyToken(email, inputToken) {
  const normalizedEmail = email.trim().toLowerCase();
  const record = tokenStore.get(normalizedEmail);

  if (!record) {
    return { success: false, error: 'No pending verification token found for this email. Please request a new code.' };
  }

  if (Date.now() > record.expiresAt) {
    tokenStore.delete(normalizedEmail);
    return { success: false, error: 'Verification token has expired. Please request a fresh token.' };
  }

  // Brute-force lockout: invalidate the token after too many wrong attempts.
  if ((record.attempts || 0) >= 5) {
    tokenStore.delete(normalizedEmail);
    return { success: false, error: 'Too many incorrect attempts. Please request a fresh token.' };
  }

  // Constant-time comparison to avoid timing side-channels.
  const a = Buffer.from(String(record.token));
  const b = Buffer.from(String(inputToken || '').trim());
  const matches = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!matches) {
    record.attempts = (record.attempts || 0) + 1;
    return { success: false, error: 'Incorrect verification token. Please check your email and try again.' };
  }

  // Token is valid! Clean up
  tokenStore.delete(normalizedEmail);
  return {
    success: true,
    type: record.type,
    userData: record.userData
  };
}
