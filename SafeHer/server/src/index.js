import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveMode, TRAVEL_MODES } from './osm/osrm.js';
import { authenticate, requireAdmin } from './auth-middleware.js';
import { verifyProductionConfig, logConfigReport } from './config-check.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');
// The React build is the single canonical web app (same bundle Android ships).
const clientDist = path.resolve(rootDir, 'client/dist');
const appShell = path.join(clientDist, 'index.html');

import profileRouter from './routes/profile.js';
import contactsRouter from './routes/contacts.js';
import personalizationRouter from './routes/personalization.js';
import facilitiesRouter from './routes/facilities.js';
import routesRouter from './routes/routes.js';
import geoRouter from './routes/geo.js';
import { createLiveRouter } from './routes/live.js';
import { createSosRouter } from './routes/sos.js';
import { createShareRouter } from './routes/share.js';
import authRouter from './routes/auth.js';
import { createAdminRouter } from './routes/admin.js';
import { announcementsRouter, notificationsRouter } from './routes/feed.js';
import messagingRouter from './routes/messaging.js';
import { setupSocketIO } from './socket.js';
import { loadCityRouter, cityCoverage } from './osm/city-router.js';
import { streetFiles } from './osm/regions.js';
import { loadSupportIndex, supportCoverage } from './osm/regional.js';
import { db, hydrateFromSupabase, supabase } from './supabase.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

// Behind a hosting platform's HTTPS proxy/load balancer (Render, Railway, Fly,
// Nginx, …) the real client runs over HTTPS while this process is reached over
// HTTP. Trusting the first proxy hop makes req.ip / req.protocol reflect the
// real client, so express-rate-limit keys on the true IP and secure redirects
// work. '1' = trust exactly one hop (the platform's proxy), not arbitrary ones.
app.set('trust proxy', 1);

// CORS allow-list. Set CORS_ORIGINS (comma-separated) in production; defaults to
// local development origins. Avoids the previous wildcard that allowed any site.
// The Vite dev server runs on :5173, so it is included by default — otherwise a
// same-origin POST from the dev client is rejected (GETs send no Origin header).
const IS_PROD = process.env.NODE_ENV === 'production';
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS ||
  'http://localhost:5000,http://127.0.0.1:5000,http://localhost:5173,http://127.0.0.1:5173')
  .split(',').map(o => o.trim()).filter(Boolean);

// The app is served same-origin, so its own public URL must be allowed. Render
// injects RENDER_EXTERNAL_URL (e.g. https://safeher-route.onrender.com); add it
// automatically so production CORS works without hand-setting CORS_ORIGINS.
if (process.env.RENDER_EXTERNAL_URL) {
  const self = process.env.RENDER_EXTERNAL_URL.trim().replace(/\/+$/, '');
  if (self && !ALLOWED_ORIGINS.includes(self)) ALLOWED_ORIGINS.push(self);
}

// A local dev origin is any http://localhost:<port> / http://127.0.0.1:<port>.
// Vite may pick 5173, 5174, 5175… (whichever is free), so in development we
// accept any localhost port instead of a fixed list. Production stays strict
// and uses only CORS_ORIGINS / the defaults above.
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

// Origins the packaged mobile app sends from. The Capacitor Android build is
// served from https://localhost (androidScheme: "https"); iOS uses
// capacitor://localhost. These are fixed, app-only origins (not browsable
// websites), so allowing them in production is safe and is required for the
// native app's API/socket calls to work.
const NATIVE_APP_ORIGINS = new Set(['https://localhost', 'capacitor://localhost']);

function isAllowedOrigin(origin) {
  if (!origin) return true;                      // same-origin / server-to-server
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  if (NATIVE_APP_ORIGINS.has(origin)) return true;
  if (!IS_PROD && LOCAL_ORIGIN_RE.test(origin)) return true;
  return false;
}

function corsOrigin(origin, cb) {
  // Never throw: a disallowed origin resolves to `false` (the browser blocks the
  // response) instead of bubbling up as a 500 Internal Server Error.
  cb(null, isAllowedOrigin(origin));
}

const io = new Server(server, {
  cors: {
    origin: (origin, cb) => cb(null, isAllowedOrigin(origin)),
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// Security headers. SAF-019: an explicit Content-Security-Policy is enabled
// with an allow-list that matches exactly the external origins the static UI
// loads from (Tailwind/jsDelivr/unpkg scripts, Google Fonts, Unsplash/Maps
// images), rather than being switched off. COEP/CORP stay relaxed so those
// cross-origin CDN assets still load; every other helmet default is kept.
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
      scriptSrc: [
        "'self'",
        'https://unpkg.com',
        'https://maps.googleapis.com',
        // Google Identity Services (Sign in with Google button + client library).
        'https://accounts.google.com/gsi/client',
        'https://accounts.google.com'
      ],
      // GSI renders its button/prompt inside an iframe on accounts.google.com.
      frameSrc: ["'self'", 'https://accounts.google.com'],
      styleSrc: [
        "'self'", "'unsafe-inline'",
        'https://accounts.google.com/gsi/style',
        'https://fonts.googleapis.com',
        'https://cdn.jsdelivr.net',
        'https://unpkg.com'
      ],
      fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
      imgSrc: [
        "'self'", 'data:', 'blob:',
        'https://images.unsplash.com',
        'https://*.googleapis.com',
        'https://*.gstatic.com',
        'https://tile.openstreetmap.org',
        // Esri World Imagery for the optional satellite base layer.
        'https://server.arcgisonline.com'
      ],
      connectSrc: [
        "'self'", 'ws:', 'wss:',
        'https://ipwho.is',
        'https://photon.komoot.io/api/',
        'https://*.googleapis.com',
        'https://accounts.google.com'
      ],
      upgradeInsecureRequests: null
    }
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: false,
  // Helmet defaults to "no-referrer", which strips the Referer on tile
  // requests; some map-tile CDNs rate-limit or block referrer-less traffic.
  // Send only the origin cross-origin (no path/query — no PII leaks).
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));
app.disable('x-powered-by');

// Middleware
// gzip responses (JSON API payloads and the static bundle) to cut transfer
// size and API latency on real networks. First in the chain so it wraps every
// later response.
app.use(compression());
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '1mb' }));

// Rate limiting: a general API limiter plus a stricter limiter for auth routes
// (brute-force and email-bombing protection). Limits are enforced
// in production; in dev/CI they default to effectively off so load tests and
// local development are not throttled. Override with the env vars below.
const isProd = process.env.NODE_ENV === 'production';
const GENERAL_MAX = Number(process.env.RATE_LIMIT_MAX || (isProd ? 300 : 1000000));
const AUTH_MAX = Number(process.env.AUTH_RATE_LIMIT_MAX || (isProd ? 50 : 1000000));
const apiLimiter = rateLimit({ windowMs: 60 * 1000, max: GENERAL_MAX, standardHeaders: true, legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: AUTH_MAX, standardHeaders: true, legacyHeaders: false, message: { success: false, error: 'Too many attempts. Please try again later.' } });

// Dedicated limiters for individually abuse-prone endpoints (Phase 10). These
// sit ON TOP of apiLimiter/authLimiter. In dev/CI the cap is effectively off so
// tests and load checks are not throttled. EMERGENCY limits are deliberately
// generous so genuine distress use is never blocked — and the client's "call
// 112/emergency services" action is a device dial, not a backend call, so it is
// never rate limited here.
const mkLimiter = (windowMs, prodMax, error) => rateLimit({
  windowMs, max: isProd ? prodMax : 1000000, standardHeaders: true, legacyHeaders: false,
  message: { success: false, error: error || 'Too many requests. Please slow down and try again shortly.' }
});
const registerLimiter = mkLimiter(15 * 60 * 1000, 10, 'Too many sign-up attempts. Please try again later.');
const loginLimiter    = mkLimiter(15 * 60 * 1000, 20, 'Too many login attempts. Please try again later.');
const recoveryLimiter = mkLimiter(15 * 60 * 1000, 10, 'Too many recovery attempts. Please try again later.');
const resendLimiter   = mkLimiter(15 * 60 * 1000, 6,  'Too many verification emails requested. Please wait before trying again.');
const sosLimiter      = mkLimiter(60 * 1000, 60);        // generous: never impede a real emergency
const shareWriteLimiter = mkLimiter(5 * 60 * 1000, 40);  // creating/stopping live-sharing sessions
const trackingLimiter = mkLimiter(60 * 1000, 120);       // public recipients poll the tracking link

app.use('/api', apiLimiter);

// Socket.IO event setup (authenticated room joins)
setupSocketIO(io);

// API Routes — public auth endpoints are rate-limited; privileged routers require a JWT.
// Keep signed-in responses and tracking links out of shared browser/proxy caches.
app.use(['/api', '/t', '/verify-email', '/confirm-email-change', '/reset-password'], (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

let ready = !isProd;
app.use('/api', (req,res,next) => {
  const start = performance.now();
  // Capture the group before Express strips the mounted route prefix.
  const area = req.path.split('/')[1];
  const startupCheck = !ready && ['health','ready'].includes(area);
  res.on('finish', () => {
    const ms = Math.round(performance.now() - start);
    if ((res.statusCode >= 500 && !startupCheck) || ms > 8000) {
      // No URLs, tokens, user IDs, addresses or query strings in metrics.
      const group = ['auth','share','contacts','sos','routes','facilities','geo','personalization'].includes(area) ? area : 'other';
      console.warn('[API]',group,res.statusCode,ms,'ms');
    }
  });
  if (!ready && !['/health','/auth/config','/ready'].includes(req.path)) {
    return res.status(503).set('Retry-After','5').json({success:false,error:'Restoring saved data. Try again shortly.'});
  }
  next();
});
// /health stays cheap for Render. A release check additionally verifies
// read access to private storage. Coalesce concurrent probes and bound load.
let lastCheck = 0, storageReady = false, checking;
async function checkStorage() {
  if (!isProd) return true;
  if (Date.now() - lastCheck < (storageReady ? 30000 : 3000)) return storageReady;
  if (checking) return checking;
  checking = (async () => {
    try {
      const result = await supabase.from('share_sessions').select('active',{head:true})
        .limit(1).abortSignal(AbortSignal.timeout(3500));
      storageReady = !result.error;
    } catch { storageReady = false; }
    finally { lastCheck = Date.now(); }
    return storageReady;
  })();
  try { return await checking; } finally { checking = undefined; }
}
app.get('/api/ready', async (_req,res) => {
  const healthy = ready && await checkStorage();
  if (!healthy) res.set('Retry-After','5');
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ready' : ready ? 'degraded' : 'starting',
    commit: /^[a-f0-9]{40}$/.test(process.env.RENDER_GIT_COMMIT || '') ? process.env.RENDER_GIT_COMMIT : undefined,
    revision: process.env.RENDER_GIT_COMMIT?.slice(0,12) || null,
    modes: TRAVEL_MODES.filter(m => resolveMode(m).exact || cityCoverage()),
    regionalRouting: cityCoverage(), regionalSupport: supportCoverage()
  });
});
// Dedicated per-endpoint throttles run before the shared auth limiter.
app.use('/api/auth/register', registerLimiter);
app.use('/api/auth/login', loginLimiter);
app.use(['/api/auth/forgot-password', '/api/auth/reset-password', '/api/auth/request-email-change', '/api/auth/confirm-email-change'], recoveryLimiter);
app.use('/api/auth/send-verification', resendLimiter);
app.use('/api/auth', authLimiter, authRouter);
app.use('/api/admin', requireAdmin, createAdminRouter(io));        // admin only
app.use('/api/announcements', announcementsRouter);      // published feed (authenticated)
app.use('/api/notifications', notificationsRouter);      // per-user (authenticated)
app.use('/api/profile', authenticate, profileRouter);    // authenticated owner
app.use('/api/contacts', authenticate, contactsRouter);  // authenticated owner
app.use('/api/personalization', authenticate, personalizationRouter); // authenticated owner
app.use('/api/facilities', facilitiesRouter);            // public read (live OSM)
app.use('/api/routes', routesRouter);                    // public read (live OSRM)
app.use('/api/geo', geoRouter);                          // public read (Nominatim)
// Public tracking reads (GET) get the generous tracking limiter; owner writes
// get the stricter create/stop limiter. SOS is throttled generously.
app.use('/api/live', (req, res, next) => (req.method === 'GET' ? trackingLimiter : shareWriteLimiter)(req, res, next));
app.use('/api/share', (req, res, next) => (req.method === 'GET' ? trackingLimiter : shareWriteLimiter)(req, res, next));
app.use('/api/sos', sosLimiter);
app.use('/api/live', createLiveRouter(io));              // GET public (share link), writes authenticated (in-router)
app.use('/api/sos', authenticate, createSosRouter());    // authenticated
app.use('/api/share', createShareRouter(io));            // GET public (token), writes authenticated+owner (in-router)
app.use('/api/messaging', messagingRouter);              // capabilities only, no automated sends

// Make the derived OSM databases available under the ODbL. No user data.
app.get('/map-data', (_req, res) => res.sendFile(path.resolve(__dirname, '../public/map-data.html')));
for (const file of [...streetFiles,'places.json.gz','south-india.json.gz']) {
  app.get('/map-data/' + file, (_req, res) => {
    res.set('Cache-Control', 'public, max-age=86400');
    res.download(path.resolve(__dirname, 'osm/data', file), file);
  });
}

// Standalone live-tracker page for recipients of a share link. Served from its
// own route (NOT the SafeHer dashboard / main site) so a trusted contact who
// opens /t/<token> sees only the minimal live map.
app.get('/tracker.js', (_req,res) => {
  res.set('Cache-Control','no-cache').sendFile(path.resolve(__dirname, '../public/tracker.js'));
});
app.get('/t/:token', (req, res) => {
  res.set('Referrer-Policy','strict-origin');
  res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self' wss:; frame-ancestors 'none'; base-uri 'none'");
  res.sendFile(path.resolve(__dirname, '../public/tracker.html'));
});

// Google Sign-In needs the popup to retain window.opener in browsers without
// FedCM. Only the React document opens it. Keep Helmet's default elsewhere.
const appShellHeaders = { 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups' };
// Vite emits content-hashed asset filenames (e.g. index-E5d5KRb7.js), so an
// asset's URL changes whenever its bytes change. Those files can be cached
// immutably for a year, which removes a round-trip on every repeat visit. The
// app shell (index.html) must never be cached, or clients would keep booting an
// old bundle after a deploy.
app.use(express.static(clientDist, {
  setHeaders(res, file) {
    if (file === appShell) {
      res.set(appShellHeaders);
      res.set('Cache-Control', 'no-cache');
    } else if (file.includes(`${path.sep}assets${path.sep}`)) {
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }
}));

// Health check endpoint
app.get('/api/health', (req, res) => {
  if (!ready) return res.status(503).json({status:'starting'});
  res.json({
    status: 'ok',
    app: 'SafeHer Route Backend',
    time: new Date().toISOString()
  });
});

// SAF-022: validate that a string is a syntactically valid, public, routable
// IPv4 address before it is ever placed in an outbound request URL. Rejects
// private, loopback, link-local, CGNAT, multicast and reserved ranges, and any
// value that is not four dotted octets in 0-255.
function isPublicIpv4(ip) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip || '');
  if (!m) return false;
  const o = m.slice(1).map(Number);
  if (o.some((n) => n > 255)) return false;
  const [a, b] = o;
  if (a === 0 || a === 10 || a === 127) return false;        // "this host", private, loopback
  if (a === 169 && b === 254) return false;                   // link-local
  if (a === 172 && b >= 16 && b <= 31) return false;          // private
  if (a === 192 && b === 168) return false;                   // private
  if (a === 100 && b >= 64 && b <= 127) return false;         // carrier-grade NAT
  if (a >= 224) return false;                                 // multicast / reserved / broadcast
  return true;
}

// Live Real-World IP Geolocation endpoint
app.get('/api/location/current', async (req, res) => {
  try {
    const clientIp = req.ip || '';
    // SAF-022: the client IP comes from an attacker-controllable header and is
    // interpolated into an outbound URL, so it must be a strictly well-formed
    // *public* IPv4 address or nothing at all (prevents SSRF / path injection
    // against the geolocation provider). Never resolve the server's IP.
    if (!isPublicIpv4(clientIp)) throw Error('No client IP');
    const ipRes = await fetch(`https://ipwho.is/${clientIp}`, {signal:AbortSignal.timeout(3500)});
    if (ipRes.ok) {
      const data = await ipRes.json();
      if (data && data.success && data.latitude && data.longitude) {
        const address = `${data.city || ''}, ${data.region || ''}, ${data.country || ''}`.replace(/^,\s*/, '').replace(/,\s*$/, '');
        return res.json({
          success: true,
          lat: data.latitude,
          lng: data.longitude,
          accuracy: null, source:'ip', approximate:true,
          city: data.city,
          region: data.region,
          country: data.country,
          address: address || 'Current Location'
        });
      }
    }
  } catch (err) {
    // Device GPS or a manual pin is required if the IP provider is unavailable.
  }
  res.status(503).json({success:false,error:'Choose a location on the map or use device GPS.'});
});

// SPA fallback: any non-API, non-tracker GET returns the React app shell so the
// single-page app can render. Unknown /api/* paths get a JSON 404 instead of HTML.
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path === '/api' || req.path.split('/').some(segment => segment.includes('.'))) {
    return res.status(404).json({ success: false, error: 'Not found' });
  }
  res.sendFile(appShell, { headers: appShellHeaders });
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
  console.error('[SafeHer Error]', err?.name || 'error');
  res.status(500).json({ success: false, error: 'Internal server error' });
});

// Privacy: delete ended/expired share sessions and their location history
// after 24h. Runs hourly; unref() so it never keeps the process alive on its own.
const purgeTimer = setInterval(() => {
  try {
    const n = db.purgeOldShareSessions();
    if (n > 0) console.log(`[SafeHer Privacy] Purged ${n} old location-sharing session(s).`);
  } catch (e) {
    console.warn('[SafeHer Privacy] purge failed:', e.message);
  }
}, 60 * 60 * 1000);
if (purgeTimer.unref) purgeTimer.unref();

const PORT = process.env.PORT || 5000;

// Expose liveness while warming up, but do not authenticate against partial data.
let mapsReady;
let retries = 0;
async function restore() {
  try {
    const [summary, probe] = await Promise.all([
      hydrateFromSupabase(),
      isProd && supabase ? supabase.from('account_links').select('user_id',{head:true}).limit(1)
        .abortSignal(AbortSignal.timeout(12000)) : null,
      mapsReady
    ]);
    if (summary.hydrated && ['users','shareSessions','personalization'].every(k => Number.isInteger(summary[k]))) {
      if (isProd) {
        if (!probe || probe.error || !process.env.JWT_SECRET?.trim() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) throw Error('Configuration incomplete');
      }
      // This restore just read share_sessions, so a second probe can wait.
      lastCheck = Date.now();
      storageReady = true;
      ready = true;
      console.log('[SafeHer DB] Hydrated from Supabase. Startup', Math.round(process.uptime()*1000), 'ms');
    }
  } catch { console.warn('[SafeHer DB] Restore unavailable'); }
  if (!ready) {
    console.warn('[SafeHer DB] Waiting for required data');
    setTimeout(restore, Math.min(30000, 1500 * 2 ** retries++)).unref();
  }
}

function start() {
  logConfigReport(verifyProductionConfig());
  server.listen(PORT, () => {
    console.log(`[SafeHer Backend] Server running on http://localhost:${PORT}`);
    console.log(`[SafeHer Backend] Real-time WebSockets initialized.`);
  });

  // Start I/O and bind the port before indexing the local map extract.
  mapsReady = new Promise(resolve => setImmediate(() => {
    loadSupportIndex();
    const timer = setTimeout(() => {
      console.warn('[routes] Regional graph startup delayed');
      resolve();
    },10000);
    try { Promise.resolve(loadCityRouter()).catch(() => console.warn('[routes] Regional catalog unavailable')).then(() => { clearTimeout(timer); resolve(); }); }
    catch { clearTimeout(timer); console.warn('[routes] Regional graph unavailable'); resolve(); }
  }));
  void restore();
}

start();
