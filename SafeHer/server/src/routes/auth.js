import express from 'express';
import { db } from '../supabase.js';
import { signToken, authenticate } from '../auth-middleware.js';
import { verifyGoogleIdToken, isGoogleConfigured, googleClientId } from '../google-auth.js';

const router = express.Router();

// Mask an email for logs: p***@domain.com (avoid logging raw PII).
function maskEmail(email) {
  const e = String(email || '');
  const [user, domain] = e.split('@');
  if (!domain) return '***';
  return `${(user || '').slice(0, 1)}***@${domain}`;
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// Public auth configuration for the browser. The Google client id is NOT a
// secret (it ships to every browser); the client uses it to render the Google
// button, and only renders it when googleEnabled is true.
router.get('/config', (req, res) => {
  res.json({
    googleEnabled: isGoogleConfigured(),
    googleClientId: googleClientId()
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
    console.warn('[AUTH] Google sign-in failed:', err.message);
    res.status(401).json({ success: false, error: err.message || 'Google sign-in failed.' });
  }
});

// Email + password registration. New accounts always receive the 'user' role
// (db.registerUser hard-codes it); a role in the request body is ignored.
router.post('/register', async (req, res) => {
  try {
    const { full_name, email, phone, password, date_of_birth, gender } = req.body || {};
    if (!full_name || !full_name.trim()) {
      return res.status(400).json({ success: false, error: 'Full name is required.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, error: 'A valid email address is required.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
    }

    const user = await db.registerUser({ full_name: full_name.trim(), email, phone, password, date_of_birth, gender });
    await db.addActivityLog({
      level: 'INFO',
      category: 'AUTH',
      message: `New user registration: ${maskEmail(email)}`
    });
    res.json({
      success: true,
      user,
      token: signToken(user),
      message: 'Registration successful! Welcome to SafeHer Route.'
    });
  } catch (err) {
    console.warn('[AUTH] Registration failed:', err.message);
    res.status(400).json({ success: false, error: err.message });
  }
});

// Email + password login.
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }
    const authResult = await db.loginUser(email, password);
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
    // Uniform 401 so valid vs invalid accounts are indistinguishable.
    res.status(401).json({ success: false, error: 'Invalid email or password.' });
  }
});

// Password recovery (uniform response; never reveals whether an account exists).
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, error: 'A valid email address is required.' });
    }
    const result = await db.forgotPassword(email);
    await db.addActivityLog({
      level: 'INFO',
      category: 'AUTH',
      message: `Password reset requested for: ${maskEmail(email)}`
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete Account — authenticated; a user can only delete their OWN account.
router.post('/delete-account', authenticate, async (req, res) => {
  try {
    const userId = req.user.sub; // derived from the token, never from the body
    await db.deleteAccount(userId);
    await db.addActivityLog({
      level: 'WARN',
      category: 'AUTH',
      message: `Account deleted: ${userId}`
    });
    res.json({ success: true, message: 'Your account and personal data have been completely deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
