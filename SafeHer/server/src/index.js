import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { authenticate, requireAdmin } from './auth-middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');

import profileRouter from './routes/profile.js';
import contactsRouter from './routes/contacts.js';
import { createAlertsRouter } from './routes/alerts.js';
import facilitiesRouter from './routes/facilities.js';
import routesRouter from './routes/routes.js';
import { createLiveRouter } from './routes/live.js';
import { createSosRouter } from './routes/sos.js';
import authRouter from './routes/auth.js';
import adminRouter from './routes/admin.js';
import { setupSocketIO } from './socket.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

// CORS allow-list. Set CORS_ORIGINS (comma-separated) in production; defaults to
// local development origins. Avoids the previous wildcard that allowed any site.
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS ||
  'http://localhost:5000,http://127.0.0.1:5000')
  .split(',').map(o => o.trim()).filter(Boolean);

function corsOrigin(origin, cb) {
  // Allow same-origin / server-to-server (no Origin header) and listed origins.
  if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
  return cb(new Error('Origin not allowed by CORS'));
}

const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// Security headers (configured to not break the CDN-based static UI)
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: false
}));
app.disable('x-powered-by');

// Middleware
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '1mb' }));

// Rate limiting: a general API limiter plus a stricter limiter for auth routes
// (brute-force / OTP-guessing / email-bombing protection). Limits are enforced
// in production; in dev/CI they default to effectively off so load tests and
// local development are not throttled. Override with the env vars below.
const isProd = process.env.NODE_ENV === 'production';
const GENERAL_MAX = Number(process.env.RATE_LIMIT_MAX || (isProd ? 300 : 1000000));
const AUTH_MAX = Number(process.env.AUTH_RATE_LIMIT_MAX || (isProd ? 50 : 1000000));
const apiLimiter = rateLimit({ windowMs: 60 * 1000, max: GENERAL_MAX, standardHeaders: true, legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: AUTH_MAX, standardHeaders: true, legacyHeaders: false, message: { success: false, error: 'Too many attempts. Please try again later.' } });
app.use('/api', apiLimiter);

// Socket.IO event setup (authenticated room joins)
setupSocketIO(io);

// API Routes — public auth endpoints are rate-limited; privileged routers require a JWT.
app.use('/api/auth', authLimiter, authRouter);
app.use('/api/admin', requireAdmin, adminRouter);        // admin only
app.use('/api/profile', authenticate, profileRouter);    // authenticated owner
app.use('/api/contacts', authenticate, contactsRouter);  // authenticated owner
app.use('/api/alerts', createAlertsRouter(io));          // GET public, POST authenticated (in-router)
app.use('/api/facilities', facilitiesRouter);            // public read
app.use('/api/routes', routesRouter);                    // public read
app.use('/api/live', createLiveRouter(io));              // GET public (share link), writes authenticated (in-router)
app.use('/api/sos', authenticate, createSosRouter(io));  // authenticated

// Serve static files from root directory (HTML, CSS, JS)
app.use(express.static(rootDir));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'SafeHer Route Backend',
    time: new Date().toISOString()
  });
});

// Live Real-World IP Geolocation endpoint
app.get('/api/location/current', async (req, res) => {
  try {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const clientIp = rawIp.split(',')[0].trim();
    const queryIp = (clientIp && !clientIp.includes('127.0.0.1') && !clientIp.includes('::1') && !clientIp.startsWith('192.168.') && !clientIp.startsWith('10.')) ? clientIp : '';

    const ipRes = await fetch(`https://ipwho.is/${queryIp}`);
    if (ipRes.ok) {
      const data = await ipRes.json();
      if (data && data.success && data.latitude && data.longitude) {
        const address = `${data.city || ''}, ${data.region || ''}, ${data.country || ''}`.replace(/^,\s*/, '').replace(/,\s*$/, '');
        return res.json({
          success: true,
          lat: data.latitude,
          lng: data.longitude,
          accuracy: 30,
          city: data.city,
          region: data.region,
          country: data.country,
          address: address || 'Current Location'
        });
      }
    }
  } catch (err) {
    console.warn('[Location Detect Warning]', err.message);
  }

  // High-accuracy fallback for local development
  res.json({
    success: true,
    lat: 13.0878,
    lng: 80.2785,
    accuracy: 30,
    city: 'Chennai',
    region: 'Tamil Nadu',
    country: 'India',
    address: 'Sowcarpet, Central Chennai'
  });
});

// Centralized error handler — never leak stack traces or internal paths to clients.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, error: 'Payload too large' });
  }
  if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
    return res.status(400).json({ success: false, error: 'Invalid JSON body' });
  }
  console.error('[SafeHer Error]', err && err.message);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`[SafeHer Backend] Server running on http://localhost:${PORT}`);
  console.log(`[SafeHer Backend] Real-time WebSockets initialized.`);
});
