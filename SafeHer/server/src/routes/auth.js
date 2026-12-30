import express from 'express';
import bcrypt from 'bcrypt';
import { db } from '../supabase.js';
import { signToken, authenticate } from '../auth-middleware.js';
import { verifyGoogleIdToken, isGoogleConfigured, googleClientId } from '../google-auth.js';
import { validatePasswordStrength, passwordsMatch, PASSWORD_POLICY_TEXT } from '../password.js';
import {
  sendMail,
  isMailerConfigured,
  isMailerSimulated,
  appBaseUrl,
  passwordResetEmail,
  emailChangeEmail
} from '../mailer.js';

import { needsVerification, verificationRequired, sendVerification } from '../verification.js';

const router = express.Router();

async function pendingVerification(user, send, res) {
  const result = send ? await sendVerification(user.id)
    : { sent: false, message: 'Verify your email before signing in. Check your inbox or request another link.' };
  const status = !send ? 403 : result.sent ? 202 : result.retry ? 429 : 503;
  if (result.retry) res.set('Retry-After', '60');
  // No token or profile is returned before the inbox owner confirms the link.
  return res.status(status).json({
    success: false, verificationRequired: true, sent: result.sent,
    message: result.message, error: result.message
  });
}

// Mask an email for logs: p***@domain.com (avoid logging raw PII).
function maskEmail(email) {
  const e = String(email || '');
  const [user, domain] = e.split('@');
  if (!domain) return '***';
  return `${(user || '').slice(0, 1)}***@${domain}`;
}

function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// Public auth configuration for the browser. The Google client id is NOT a
// secret (it ships to every browser); the client uses it to render the Google
// button, and only renders it when googleEnabled is true.
router.get('/config', (req, res) => {
  res.json({
    googleEnabled: isGoogleConfigured(),
    verificationRequired: verificationRequired(),
    emailEnabled: isMailerConfigured(),
    emailSimulated: isMailerSimulated(),   // true ⇒ links captured in a dev inbox, nothing really sent
    googleClientId: googleClientId(),
    passwordPolicy: PASSWORD_POLICY_TEXT   // so the UI can mirror the backend rule
  });
});

// Google Sign-In: the browser sends the Google ID token (credential); we verify
// it with Google, then log in or provision the account and issue our own JWT.
router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body || {};
    const profile = await verifyGoogleIdToken(credential);
    const { user } = await db.loginWithGoogle(profile);

    await db.addActivityLog({
      level: 'INFO',
      category: 'AUTH',
      message: `Google sign-in: ${maskEmail(user.email)}`
    });

    res.json({
      success: true,
      user,
      token: signToken(user),
      message: `Welcome to SafeHer Route, ${user.full_name || 'User'}!`
    });
  } catch (err) {
    console.warn('[AUTH] Google sign-in failed', err.code || 'rejected');
    if (err.code === 'GOOGLE_UNAVAILABLE') {
      return res.status(503).json({success:false, error:err.message});
    }
    if (err && err.code === 'SUSPENDED') {
      return res.status(403).json({ success: false, error: err.message });
    }
    res.status(401).json({ success: false, error: err.message || 'Google sign-in failed.' });
  }
});

// Email + password registration. New accounts always receive the 'user' role
// (db.registerUser hard-codes it); a role in the request body is ignored.
router.post('/register', async (req, res) => {
  try {
    const { full_name, email, phone, password, date_of_birth, gender } = req.body || {};
    if (typeof full_name !== 'string' || !full_name.trim() || full_name.length > 120) {
      return res.status(400).json({ success: false, error: 'Full name is required.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, error: 'A valid email address is required.' });
    }
    // Enforce the password policy on the backend (min 8 + upper/lower/number/
    // special). If the client sent a confirmation, verify it matches here too.
    const strength = validatePasswordStrength(password);
    if (!strength.ok) return res.status(400).json({ success: false, error: strength.error });
    const match = passwordsMatch(password, req.body?.confirmPassword);
    if (!match.ok) return res.status(400).json({ success: false, error: match.error });

    if (typeof phone !== 'string' || !/^\+?\d{8,15}$/.test(phone.replace(/[\s().-]/g, '')))
      return res.status(400).json({success:false, error:'Enter a mobile number with 8 to 15 digits.'});
    if (verificationRequired() && !isMailerConfigured()) {
      return res.status(503).json({ success: false, error: 'Email registration is temporarily unavailable. Please try again later.' });
    }
    const user = await db.registerUser({ full_name: full_name.trim(), email, phone, password, date_of_birth, gender });
    await db.addActivityLog({
      level: 'INFO',
      category: 'AUTH',
      message: `New user registration: ${maskEmail(email)}`
    });
    if (needsVerification(user)) return pendingVerification(user, true, res);
    res.json({
      success: true,
      user,
      token: signToken(user),
      message: 'Registration successful! Welcome to SafeHer Route.'
    });
  } catch (err) {
    console.warn('[AUTH] Registration failed', err.code || 'rejected');
    res.status(400).json({ success: false, error: err.message });
  }
});

// Email + password login.
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!isValidEmail(email) || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }
    const authResult = await db.loginUser(email, password);
    const resend = req.body.resendVerification === true;
    if (needsVerification(authResult.user)) return pendingVerification(authResult.user, resend, res);
    if (resend) return res.json({ success: true, message: 'You can sign in now.' });
    await db.addActivityLog({
      level: 'INFO',
      category: 'AUTH',
      message: `User login: ${maskEmail(email)}`
    });
    res.json({
      success: true,
      user: authResult.user,
      token: signToken(authResult.user),
      message: 'Login successful'
    });
  } catch (err) {
    // A suspended account gets a clear 403; every other failure is a uniform
    // 401 so valid vs invalid accounts are indistinguishable.
    if (err && err.code === 'SUSPENDED') {
      return res.status(403).json({ success: false, error: err.message });
    }
    res.status(401).json({ success: false, error: 'Invalid email or password.' });
  }
});

// Password recovery (uniform response; never reveals whether an account exists).
// When the account is real AND email is configured, a single-use reset link is
// sent. The response is identical either way so the endpoint can't enumerate
// accounts. We never confirm delivery of an email we didn't actually send.
router.post('/forgot-password', async (req, res) => {
  const uniform = {
    success: true,
    message: isMailerSimulated() ? 'Check the simulated inbox for a reset link.' : 'If this address is registered, check your inbox for a password reset link.'
  };
  try {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, error: 'A valid email address is required.' });
    }
    const issued = isMailerConfigured() ? await db.createPasswordResetToken(email) : null;
    if (issued && isMailerConfigured()) {
      const resetUrl = `${appBaseUrl()}/reset-password?token=${encodeURIComponent(issued.token)}`;
      // sendMail never throws; it reports delivery via `sent`. Log honestly.
      const delivery = await sendMail({ to: issued.email, ...passwordResetEmail(resetUrl) });
      await db.addActivityLog({
        level: delivery.sent ? 'INFO' : 'WARN',
        category: 'AUTH',
        message: delivery.simulated ? 'Simulated password reset' : delivery.sent
          ? 'Password reset accepted by transport' : 'Password reset submission unconfirmed'
      });
    } else {
      // Either no such account, or email isn't configured. Record the attempt
      // without revealing which, and without pretending anything was delivered.
      await db.addActivityLog({
        level: 'INFO', category: 'AUTH',
        message: `Password reset requested: ${maskEmail(email)}${isMailerConfigured() ? '' : ' (email transport not configured)'}`
      });
    }
    res.json(uniform);
  } catch (err) {
    console.warn('[AUTH] Reset request unavailable');
    res.json(uniform);
  }
});

// Complete a password reset with the token from the emailed link. Enforces the
// password policy and signs every existing session out (token_version bump).
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword, confirmPassword } = req.body || {};
    if (!token) return res.status(400).json({ success: false, error: 'A reset token is required.' });
    const strength = validatePasswordStrength(newPassword);
    if (!strength.ok) return res.status(400).json({ success: false, error: strength.error });
    const match = passwordsMatch(newPassword, confirmPassword);
    if (!match.ok) return res.status(400).json({ success: false, error: match.error });

    const result = await db.resetPassword(token, await bcrypt.hash(newPassword, 10));
    if (!result.ok) {
      return res.status(400).json({ success: false, error: 'This reset link is invalid or has expired. Please request a new one.' });
    }
    await db.addActivityLog({ level: 'INFO', category: 'AUTH', message: `Password reset completed: ${result.user.id}` });
    // Hand back a fresh token so the user is signed straight in on this device.
    res.json({ success: true, message: 'Your password has been reset.', user: result.user, token: signToken(result.user) });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Could not reset your password.' });
  }
});

// Change password — authenticated. Verifies the current password, enforces the
// password policy, and signs the caller back in with a fresh token (other
// sessions are invalidated by the bumped token version).
router.post('/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, error: 'Current and new passwords are required.' });
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.ok) return res.status(400).json({ success: false, error: strength.error });
    const match = passwordsMatch(newPassword, confirmPassword);
    if (!match.ok) return res.status(400).json({ success: false, error: match.error });

    const result = await db.changePassword(req.user.sub, currentPassword, await bcrypt.hash(newPassword, 10));
    if (!result.ok) {
      if (result.status === 'not_found') return res.status(404).json({ success: false, error: 'Account not found.' });
      return res.status(400).json({ success: false, error: 'Your current password is incorrect.' });
    }
    await db.addActivityLog({ level: 'INFO', category: 'AUTH', message: `Password changed: ${req.user.sub}` });
    // Issue a fresh token at the new version so THIS session keeps working.
    res.json({ success: true, message: 'Password updated. Other devices have been signed out.', token: signToken(result.user) });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Could not update your password.' });
  }
});

// Sign out everywhere — invalidates all of this user's existing tokens.
router.post('/logout-all', authenticate, async (req, res) => {
  try {
    const result = await db.bumpTokenVersion(req.user.sub);
    if (!result.ok) return res.status(404).json({ success: false, error: 'Account not found.' });
    // Return a fresh token so the current device stays signed in if it wishes.
    res.json({ success: true, message: 'Signed out of all other devices.', token: signToken(result.user) });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Could not sign out other devices.' });
  }
});

// Complete profile — authenticated. Used by Google accounts (and anyone missing
// details) to supply mobile number, date of birth and gender.
router.post('/complete-profile', authenticate, async (req, res) => {
  try {
    const { phone, date_of_birth, gender } = req.body || {};
    if (typeof phone !== 'string' || !/^\+?\d{8,15}$/.test(phone.replace(/[\s().-]/g, '')))
      return res.status(400).json({success:false, error:'Enter a mobile number with 8 to 15 digits.'});
    const result = await db.completeProfile(req.user.sub, { phone, date_of_birth, gender });
    if (!result.ok) {
      if (result.status === 'not_found') return res.status(404).json({ success: false, error: 'Account not found.' });
      return res.status(400).json({ success: false, error: result.error || 'Invalid profile details.' });
    }
    res.json({ success: true, user: result.user, message: 'Profile completed.' });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Could not save your profile details.' });
  }
});

// Request an email-verification link for the signed-in account's CURRENT
// address. Safe no-op response when email isn't configured.
router.post('/send-verification', authenticate, async (req, res) => {
  try {
    const result = await sendVerification(req.user.sub);
    if (result.retry) res.set('Retry-After', '60');
    if (!result.sent && isMailerConfigured()) {
      return res.status(result.retry ? 429 : 502).json({ success: false, sent: false, error: result.message });
    }
    res.json({ success: true, ...result });
  } catch {
    res.status(500).json({ success: false, error: 'Could not send a verification email.' });
  }
});

// Confirm email verification from the emailed link. Public (the token itself is
// the proof); no session required.
router.post('/verify-email', async (req, res) => {
  try {
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ success: false, error: 'A verification token is required.' });
    const result = await db.verifyEmailToken(token);
    if (!result.ok) {
      return res.status(400).json({ success: false, error: 'This verification link is invalid or has expired.' });
    }
    await db.addActivityLog({ level: 'INFO', category: 'AUTH', message: `Email verified: ${result.user.id}` });
    res.json({ success: true, message: 'Your email address has been verified.', user: result.user });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Could not verify your email.' });
  }
});

// Request an email change — authenticated. The confirmation link is sent to the
// NEW address, so only someone who controls that inbox can complete the change.
// Nothing changes until the link is confirmed.
router.post('/request-email-change', authenticate, async (req, res) => {
  try {
    const { newEmail } = req.body || {};
    if (!isValidEmail(newEmail)) {
      return res.status(400).json({ success: false, error: 'A valid new email address is required.' });
    }
    const issued = await db.createEmailChangeToken(req.user.sub, newEmail);
    if (!issued.ok) {
      if (issued.status === 'not_found') return res.status(404).json({ success: false, error: 'Account not found.' });
      if (issued.status === 'same_email') return res.status(400).json({ success: false, error: 'That is already your email address.' });
      if (issued.status === 'taken') return res.status(409).json({ success: false, error: 'That email address is already in use.' });
      return res.status(400).json({ success: false, error: 'A valid new email address is required.' });
    }
    if (!isMailerConfigured()) {
      return res.json({ success: true, sent: false, message: 'Email change is not available right now.' });
    }
    const confirmUrl = `${appBaseUrl()}/confirm-email-change?token=${encodeURIComponent(issued.token)}`;
    const delivery = await sendMail({ to: issued.email, ...emailChangeEmail(confirmUrl) });
    if (!delivery.sent) {
      await db.addActivityLog({ level: 'WARN', category: 'AUTH', message: `Email change email FAILED to send: ${req.user.sub} -> ${maskEmail(issued.email)}` });
      return res.status(502).json({ success: false, error: 'We could not send the confirmation email. Please try again later.' });
    }
    await db.addActivityLog({ level: 'INFO', category: 'AUTH', message: `Email change requested: ${req.user.sub} -> ${maskEmail(issued.email)}` });
    res.json({ success: true, sent: true, message: delivery.simulated ? 'Check the simulated inbox for a confirmation link.' : 'Check the new inbox for a confirmation link.' });
  } catch (err) {
    console.warn('[AUTH] Email-change request failed.');
    res.status(500).json({ success: false, error: 'Could not start the email change.' });
  }
});

// Confirm an email change from the link sent to the new address. Public (the
// token is the proof); signs other sessions out since the login identity moved.
router.post('/confirm-email-change', async (req, res) => {
  try {
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ success: false, error: 'A confirmation token is required.' });
    const result = await db.confirmEmailChange(token);
    if (!result.ok) {
      if (result.status === 'taken') return res.status(409).json({ success: false, error: 'That email address is already in use.' });
      return res.status(400).json({ success: false, error: 'This confirmation link is invalid or has expired.' });
    }
    await db.addActivityLog({ level: 'INFO', category: 'AUTH', message: `Email change confirmed: ${result.user.id}` });
    res.json({ success: true, message: 'Your email address has been updated.', user: result.user, token: signToken(result.user) });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Could not confirm the email change.' });
  }
});

// Delete Account — authenticated; a user can only delete their OWN account.
router.post('/delete-account', authenticate, async (req, res) => {
  try {
    const userId = req.user.sub; // derived from the token, never from the body
    if (req.body?.confirmation !== 'DELETE') {
      return res.status(400).json({success:false,error:'Confirm account deletion first.'});
    }
    if (req.user.role !== 'user') return res.status(403).json({success:false,error:'Transfer administrator access before deleting this account.'});
    await db.deleteAccount(userId);
    await db.addActivityLog({
      level: 'WARN',
      category: 'AUTH',
      message: `Account deleted: ${userId}`
    });
    res.json({ success: true, message: 'Your account and personal data have been completely deleted.' });
  } catch (err) {
    res.status(503).json({ success: false, error: 'Could not confirm account deletion.' });
  }
});

export default router;
