import express from 'express';
import { db, memoryStore, supabase } from '../supabase.js';

const router = express.Router();

// 1. Admin KPI Metrics
router.get('/metrics', async (req, res) => {
  try {
    const users = await db.getUsers();
    const facilities = await db.getFacilities();
    const alerts = await db.getAlerts();
    const activeSessions = Object.values(memoryStore.liveSessions).filter(s => s.is_active).length;

    res.json({
      success: true,
      metrics: {
        total_users: users.length,
        active_live_trips: activeSessions,
        sos_incidents_24h: memoryStore.sosEvents.length,
        monitored_facilities: facilities.length,
        active_safety_alerts: alerts.length,
        average_route_safety_score: 92,
        system_uptime_seconds: Math.floor(process.uptime()),
        database_engine: supabase ? 'Supabase PostgreSQL' : 'Local Realtime Memory Store'
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. User Management
router.get('/users', async (req, res) => {
  try {
    const users = await db.getUsers();
    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/users/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const user = await db.updateUserStatus(req.params.id, status);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    await db.addAuditLog({
      admin_name: 'Security Admin',
      action: 'USER_STATUS_CHANGE',
      target: user.full_name,
      details: `Updated user account status to "${status}"`
    });

    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const result = await db.deleteUser(req.params.id);
    await db.addAuditLog({
      admin_name: 'Security Admin',
      action: 'USER_REMOVED',
      target: req.params.id,
      details: `Permanently removed user account`
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Facility Data Monitoring
router.get('/facilities', async (req, res) => {
  try {
    const facilities = await db.getFacilities(req.query.category, req.query.search);
    res.json({ success: true, facilities });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/facilities', async (req, res) => {
  try {
    const facility = await db.addFacility(req.body);
    await db.addAuditLog({
      admin_name: 'Security Admin',
      action: 'FACILITY_ADDED',
      target: facility.name,
      details: `Added new monitored facility in category: ${facility.category}`
    });
    res.json({ success: true, facility });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/facilities/:id', async (req, res) => {
  try {
    const result = await db.deleteFacility(req.params.id);
    await db.addAuditLog({
      admin_name: 'Security Admin',
      action: 'FACILITY_DELETED',
      target: req.params.id,
      details: `De-registered facility from active monitoring`
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Emergency Support Zones
router.get('/zones', async (req, res) => {
  try {
    const zones = await db.getSupportZones();
    res.json({ success: true, zones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. System Health Monitoring
router.get('/health', async (req, res) => {
  try {
    const memory = process.memoryUsage();
    res.json({
      success: true,
      health: {
        status: 'HEALTHY',
        uptime_seconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        nodejs_version: process.version,
        platform: process.platform,
        memory: {
          rss_mb: (memory.rss / (1024 * 1024)).toFixed(1),
          heap_used_mb: (memory.heapUsed / (1024 * 1024)).toFixed(1),
          heap_total_mb: (memory.heapTotal / (1024 * 1024)).toFixed(1)
        },
        services: {
          database: supabase ? 'ONLINE (Supabase PostgREST)' : 'ONLINE (Memory Store Fallback)',
          websockets: 'ONLINE (Socket.IO Real-Time)',
          maps_engine: 'ONLINE (OpenStreetMap / Leaflet)',
          speech_synthesis: 'READY (Turn-by-turn Navigation Voice)'
        }
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Activity & Error Logs
router.get('/logs', async (req, res) => {
  try {
    const logs = await db.getActivityLogs();
    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Admin Audit Logs
router.get('/audit', async (req, res) => {
  try {
    const auditLogs = await db.getAuditLogs();
    res.json({ success: true, auditLogs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
