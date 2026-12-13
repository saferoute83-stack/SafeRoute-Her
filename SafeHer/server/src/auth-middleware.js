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

// Role model: 'user' (default) < 'admin' < 'super_admin'. Admin-level access is
// granted to both 'admin' and 'super_admin'; only 'super_admin' may manage other
// admins (promote/demote). Roles live in the signed JWT, so the backend — not the
// UI — is the source of truth for authorization.
export const ADMIN_ROLES = ['admin', 'super_admin'];
export function isAdminRole(role) { return ADMIN_ROLES.includes(role); }
export function isSuperAdminRole(role) { return role === 'super_admin'; }

// Require an authenticated admin (admin OR super_admin).
export function requireAdmin(req, res, next) {
  authenticate(req, res, () => {
    if (!req.user || !isAdminRole(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Administrator privileges required.' });
    }
    return next();
  });
}

// Require an authenticated super admin (the only role that can manage admins).
export function requireSuperAdmin(req, res, next) {
  authenticate(req, res, () => {
    if (!req.user || !isSuperAdminRole(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Super administrator privileges required.' });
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
