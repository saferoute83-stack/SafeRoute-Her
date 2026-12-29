import { db } from './supabase.js';
import { appBaseUrl, isMailerConfigured, sendMail, verifyEmailEmail } from './mailer.js';

// Activate only after receiving a real test link and checking the signed-out flow.
export const verificationRequired = () => process.env.REQUIRE_EMAIL_VERIFICATION === 'true';

// Lockout protection for existing accounts. Set VERIFICATION_REQUIRED_AFTER to an
// ISO timestamp (the moment enforcement is switched on); accounts created BEFORE
// it are grandfathered and never blocked, so only new sign-ups must verify.
//   - unset / unparseable cutoff  → enforce for every unverified account (back-compat)
//   - cutoff set, account older    → grandfathered (never locked out)
//   - cutoff set, age unknown      → grandfathered (fail safe: never lock a user out)
function enforcedForAccount(user) {
  const cutoff = Date.parse(process.env.VERIFICATION_REQUIRED_AFTER || '');
  if (!Number.isFinite(cutoff)) return true;
  const created = Date.parse(user?.created_at || '');
  if (!Number.isFinite(created)) return false;
  return created >= cutoff;
}

export const needsVerification = user =>
  verificationRequired() && user?.email_verified !== true && enforcedForAccount(user);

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
        message: delivery.simulated ? 'Verification link captured in simulated inbox' : delivery.sent ? 'Verification email accepted by transport' : 'Verification email submission failed'
      }).catch(() => console.warn('[AUTH] Verification audit unavailable'));
      if (delivery.simulated) return { sent:true, simulated:true, message:'Check the simulated inbox for your verification link.' };
      if (delivery.sent) return { sent: true, message: 'Check your inbox for a verification link. After verifying, sign in here.' };
    }
  } catch {
    console.warn('[AUTH] Verification request unavailable');
  } finally {
    setTimeout(() => cooldown.delete(id), delay).unref();
  }
  return { sent: false, message: 'We couldn’t send your verification link. Try again in a minute.' };
}
