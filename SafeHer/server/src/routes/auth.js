import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from '../supabase.js';
import { createAndSendVerificationToken, verifyToken } from '../resend.js';
import { signToken, authenticate, requireAdmin } from '../auth-middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootEnvPath = path.resolve(__dirname, '../../../.env');
const serverEnvPath = path.resolve(__dirname, '../../.env');

const router = express.Router();

// Mask an email for logs: p***@domain.com (avoid logging raw PII).
function maskEmail(email) {
  const e = String(email || '');
  const [user, domain] = e.split('@');
  if (!domain) return '***';
  return `${(user || '').slice(0, 1)}***@${domain}`;
}

// Check Email Configuration Status (SMTP & Resend)
router.get(['/email-status', '/resend-status'], (req, res) => {
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpConfigured = Boolean(smtpUser && smtpPass);

  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const resendConfigured = Boolean(apiKey && apiKey !== 'YOUR_RESEND_API_KEY' && apiKey.length > 5);

  const provider = smtpConfigured ? 'smtp' : (resendConfigured ? 'resend' : 'none');
  const fromEmail = smtpConfigured
    ? (process.env.SMTP_FROM || `SafeHer Route <${smtpUser}>`)
    : (process.env.RESEND_FROM_EMAIL || 'SafeHer Route <onboarding@resend.dev>');

  res.json({
    configured: smtpConfigured || resendConfigured,
    provider,
    smtpUser: smtpConfigured ? smtpUser : null,
    fromEmail,
    supportsAnyEmail: true,
    message: smtpConfigured
      ? `Gmail SMTP Active (${smtpUser}) - Live tokens deliverable to ANY email.`
      : (resendConfigured ? 'Resend API Active' : 'Simulated Development Mode')
  });
});

// Configure SMTP Credentials dynamically (admin only)
router.post('/set-smtp-credentials', requireAdmin, (req, res) => {
  try {
    const { user, pass } = req.body;
    if (!user || !pass) {
      return res.status(400).json({ success: false, error: 'SMTP user (email) and password/app-pass are required.' });
    }
    const cleanUser = user.trim();
    const cleanPass = pass.trim();
    process.env.SMTP_USER = cleanUser;
    process.env.SMTP_PASS = cleanPass;

    [rootEnvPath, serverEnvPath].forEach(filePath => {
      try {
        let content = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
        if (content.includes('SMTP_USER=')) {
          content = content.replace(/SMTP_USER=.*(\r?\n|$)/g, `SMTP_USER=${cleanUser}\n`);
          content = content.replace(/SMTP_PASS=.*(\r?\n|$)/g, `SMTP_PASS=${cleanPass}\n`);
        } else {
          content += `\nSMTP_USER=${cleanUser}\nSMTP_PASS=${cleanPass}\n`;
        }
        fs.writeFileSync(filePath, content, 'utf8');
      } catch (err) {
        console.warn(`[Env Update Warning] Could not write to ${filePath}:`, err.message);
      }
    });

    res.json({
      success: true,
      message: 'SMTP credentials configured successfully! Live tokens will deliver from ' + cleanUser
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Configure Resend API Key dynamically (admin only)
router.post('/set-resend-key', requireAdmin, (req, res) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 5) {
      return res.status(400).json({ success: false, error: 'Valid Resend API key is required (starts with re_).' });
    }
    const cleanKey = apiKey.trim();
    process.env.RESEND_API_KEY = cleanKey;

    // Append or replace in root .env
    [rootEnvPath, serverEnvPath].forEach(filePath => {
      try {
        let content = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
        if (content.includes('RESEND_API_KEY=')) {
          content = content.replace(/RESEND_API_KEY=.*(\r?\n|$)/g, `RESEND_API_KEY=${cleanKey}\n`);
        } else {
          content += `\nRESEND_API_KEY=${cleanKey}\n`;
        }
        fs.writeFileSync(filePath, content, 'utf8');
      } catch (err) {
        console.warn(`[Env Update Warning] Could not write to ${filePath}:`, err.message);
      }
    });

    res.json({
      success: true,
      message: 'Resend API key configured successfully! Live emails are now active.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Send Token Authentication to Email (Login or Register)
router.post('/send-token', async (req, res) => {
  try {
    const { email, type = 'login', full_name, phone } = req.body;
    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'A valid email address is required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // If type is login, verify that if not admin or priya, user exists or can auto-provision
    if (type === 'register' && !full_name) {
      return res.status(400).json({ success: false, error: 'Full name is required for registration.' });
    }

    const result = await createAndSendVerificationToken({
      email: normalizedEmail,
      type,
      userData: { full_name, email: normalizedEmail, phone }
    });

    await db.addActivityLog({
      level: 'INFO',
      category: 'AUTH',
      message: `Security token generated for ${maskEmail(normalizedEmail)} (${type.toUpperCase()})`
    });

    res.json(result);
  } catch (err) {
    console.error('[Send Token Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Verify Token and Complete Login / Registration
router.post('/verify-token', async (req, res) => {
  try {
    const { email, token } = req.body;
    if (!email || !token) {
      return res.status(400).json({ success: false, error: 'Email and 6-digit token are required.' });
    }

    const verification = verifyToken(email, token);
    if (!verification.success) {
      return res.status(400).json(verification);
    }

    const { type, userData } = verification;
    let authUser = null;

    if (type === 'register') {
      try {
        authUser = await db.registerUser({
          full_name: userData.full_name || 'SafeHer User',
          email: email.trim().toLowerCase(),
          phone: userData.phone || '+91 98765 00000'
        });
      } catch (err) {
        // If already exists, log in (trusted: the OTP was already verified above)
        const authRes = await db.loginUser(email, '', { trusted: true });
        authUser = authRes.user;
      }
    } else {
      // Login — trusted because the one-time token has been verified
      const authRes = await db.loginUser(email, '', { trusted: true });
      authUser = authRes.user;
    }

    // Issue a real signed JWT (sub, email, role, exp)
    const authToken = signToken(authUser);

    await db.addActivityLog({
      level: 'INFO',
      category: 'AUTH',
      message: `User authenticated via email token: ${maskEmail(email)} (${type})`
    });

    res.json({
      success: true,
      user: authUser,
      token: authToken,
      message: `Welcome to SafeHer Route, ${authUser.full_name || authUser.name || 'User'}!`
    });
  } catch (err) {
    console.error('[Verify Token Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Direct Password/Demo Registration (kept for backward compatibility & testing)
router.post('/register', async (req, res) => {
  try {
    const { full_name, email, phone, password } = req.body;
    if (!email || !full_name) {
      return res.status(400).json({ success: false, error: 'Full name and email are required.' });
    }
    const user = await db.registerUser({ full_name, email, phone, password });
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
    res.status(400).json({ success: false, error: err.message });
  }
});

// Direct Password/Demo Login (kept for backward compatibility & testing)
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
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

// Password Recovery
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, error: 'Email is required.' });
    }
    const result = await db.forgotPassword(email);
    await db.addActivityLog({
      level: 'INFO',
      category: 'AUTH',
      message: `Password reset requested for: ${email}`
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
