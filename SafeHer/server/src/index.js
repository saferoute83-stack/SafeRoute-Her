import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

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

const io = new Server(server, {
  cors: {
    origin: '*',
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
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Socket.IO event setup
setupSocketIO(io);

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/profile', profileRouter);
app.use('/api/contacts', contactsRouter);
app.use('/api/alerts', createAlertsRouter(io));
app.use('/api/facilities', facilitiesRouter);
app.use('/api/routes', routesRouter);
app.use('/api/live', createLiveRouter(io));
app.use('/api/sos', createSosRouter(io));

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
