import { db } from './supabase.js';
import { appBaseUrl, isMailerConfigured, sendMail, verifyEmailEmail } from './mailer.js';

// Activate only after receiving a real test link and checking the signed-out flow.
export const verificationRequired = () => process.env.REQUIRE_EMAIL_VERIFICATION === 'true';
export const needsVerification = user => verificationRequired() && user.email_verified !== true;

const cooldown = new Map();
const delay = 60_000;

// Only call after registration or proof of the account's credentials. Share one
// cooldown between sign-in and settings to avoid sending overlapping links.
export async function sendVerification(id) {
  if (!isMailerConfigured()) return { sent: false, message: 'Email verification is temporarily unavailable.' };
  if (cooldown.has(id)) return {
    sent: false, retry: true, message: 'Wait a minute before requesting another link. Check your inbox and spam folder.'
  };
  cooldown.set(id, true);
  try {
    const issued = await db.createEmailVerifyToken(id);
    if (issued) {
      const url = `${appBaseUrl()}/verify-email?token=${encodeURIComponent(issued.token)}`;
      const delivery = await sendMail({ to: issued.email, ...verifyEmailEmail(url) });
      void db.addActivityLog({
        level: delivery.sent ? 'INFO' : 'WARN', category: 'AUTH',
        message: delivery.sent ? 'Verification email accepted by SMTP' : 'Verification email submission failed'
      }).catch(() => console.warn('[AUTH] Verification audit unavailable'));
      if (delivery.sent) return { sent: true, message: 'Check your inbox for a verification link. After verifying, sign in here.' };
    }
  } catch {
    console.warn('[AUTH] Verification request unavailable');
  } finally {
    setTimeout(() => cooldown.delete(id), delay).unref();
  }
  return { sent: false, message: 'We couldn’t send your verification link. Try again in a minute.' };
}
