import jwt from 'jsonwebtoken';
import crypto from 'crypto';

// Signing secret: from env in production; a per-boot random secret in dev so
// tokens are never signed with a weak, committed default.
let SECRET = (process.env.JWT_SECRET || '').trim();
if (!SECRET) {
  SECRET = crypto.randomBytes(48).toString('hex');
  console.warn('[SafeHer Auth] JWT_SECRET not set — using a random per-boot secret (set JWT_SECRET in production).');
}

const TTL = process.env.JWT_TTL || '2h';

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role || 'user', name: user.full_name || user.name },
    SECRET,
    { expiresIn: TTL }
  );
}

export function verifyJwt(token) {
  return jwt.verify(token, SECRET);
}

function extractToken(req) {
  const h = req.headers['authorization'] || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return null;
}

// Require a valid signed JWT. Attaches req.user on success.
export function authenticate(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }
  try {
    req.user = verifyJwt(token);
    return next();
  } catch (err) {
    return res.status(401).json({ success: false, error: 'Invalid or expired token.' });
  }
}

// Require an authenticated admin.
export function requireAdmin(req, res, next) {
  authenticate(req, res, () => {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Administrator privileges required.' });
    }
    return next();
  });
}

// Attach req.user when a valid token is present, but never reject.
export function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (token) {
    try { req.user = verifyJwt(token); } catch { /* ignore */ }
  }
  return next();
}
