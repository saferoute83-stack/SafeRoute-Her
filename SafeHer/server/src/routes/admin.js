import express from 'express';
import { db, memoryStore, supabase } from '../supabase.js';
import { isSuperAdminRole } from '../auth-middleware.js';

// Admin API. The whole router is mounted behind requireAdmin, so every handler
// has a verified admin in req.user. Super-admin-only actions add an inline check.
//
// IMPORTANT: routine admin actions (status changes, role changes, facility
// edits, deletions) are audit-logged but DO NOT notify users. Only publishing an
// announcement notifies users — see POST /announcements/:id/publish.
export function createAdminRouter(io) {
  const router = express.Router();

  // The real, verified identity of the acting admin (for audit attribution).
  const actorOf = (req) => ({
    id: req.user?.sub || null,
    name: req.user?.name || req.user?.email || 'Admin',
    email: req.user?.email || null,
    role: req.user?.role || 'admin'
  });

  const superOnly = (req, res) => {
    if (!isSuperAdminRole(req.user?.role)) {
      res.status(403).json({ success: false, error: 'Super administrator privileges required.' });
      return false;
    }
    return true;
  };

  // 1. Honest KPI metrics (no fabricated numbers).
  router.get('/metrics', async (req, res) => {
    try {
      const users = await db.getUsers();
      const facilities = await db.getFacilities();
      const activeSessions = Object.values(memoryStore.shareSessions).filter(s => s.active && !s.drill && s.expiresAt > Date.now()).length;
      const dayAgo = Date.now() - 24 * 3600 * 1000;
      const sos24h = memoryStore.sosEvents.filter(e => {
        const t = Date.parse(e.timestamp || '');
        return Number.isFinite(t) ? t >= dayAgo : false;
      }).length;

      res.json({
        success: true,
        metrics: {
          total_users: users.length,
          admins: users.filter(u => u.role === 'admin' || u.role === 'super_admin').length,
          active_live_trips: activeSessions,
          sos_incidents_24h: sos24h,
          sos_incidents_total: memoryStore.sosEvents.length,
          seed_facilities: facilities.length,
          published_announcements: memoryStore.announcements.filter(a => a.status === 'published').length,
          system_uptime_seconds: Math.floor(process.uptime()),
          database_engine: supabase ? 'Supabase PostgreSQL' : 'In-memory store'
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. User management
  router.get('/users', async (req, res) => {
    try {
      res.json({ success: true, users: await db.getUsers() });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.put('/users/:id/status', async (req, res) => {
    try {
      const { status } = req.body || {};
      if (!['Active', 'Suspended'].includes(status)) {
        return res.status(400).json({ success: false, error: "status must be 'Active' or 'Suspended'." });
      }
      const target = memoryStore.users.find(u => u.id === req.params.id);
      if (!target) return res.status(404).json({ success: false, error: 'User not found' });
      if (target.role === 'super_admin') {
        return res.status(403).json({ success: false, error: 'A super admin account cannot be suspended.' });
      }
      if (target.id === req.user?.sub) {
        return res.status(403).json({ success: false, error: 'You cannot change your own account status.' });
      }
      const user = await db.updateUserStatus(req.params.id, status);
      await db.addAuditLog({
        admin_id: actorOf(req).id,
        admin_name: actorOf(req).name,
        action: 'USER_STATUS_CHANGE',
        target: user.full_name,
        details: `Set account status to "${status}"`
      });
      res.json({ success: true, user });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Role management — SUPER ADMIN ONLY. Promotes/demotes between user<->admin.
  router.put('/users/:id/role', async (req, res) => {
    if (!superOnly(req, res)) return;
    try {
      const result = await db.updateUserRole(req.params.id, req.body?.role, actorOf(req));
      if (!result.ok) {
        const code = result.status === 'not_found' ? 404 : result.status === 'bad_role' ? 400 : 403;
        return res.status(code).json({ success: false, error: result.error });
      }
      await db.addAuditLog({
        admin_id: actorOf(req).id,
        admin_name: actorOf(req).name,
        action: 'USER_ROLE_CHANGE',
        target: result.user.full_name,
        details: `Set role to "${req.body.role}"`
      });
      res.json({ success: true, user: result.user });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.delete('/users/:id', async (req, res) => {
    try {
      const target = memoryStore.users.find(u => u.id === req.params.id);
      if (!target) return res.status(404).json({ success: false, error: 'User not found' });
      if (target.role === 'super_admin') {
        return res.status(403).json({ success: false, error: 'A super admin account cannot be removed here.' });
      }
      if (target.id === req.user?.sub) {
        return res.status(403).json({ success: false, error: 'You cannot delete your own account here.' });
      }
      const result = await db.deleteUser(req.params.id);
      await db.addAuditLog({
        admin_id: actorOf(req).id,
        admin_name: actorOf(req).name,
        action: 'USER_REMOVED',
        target: target.full_name,
        details: 'Permanently removed user account'
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. Facility monitoring (seed list)
  router.get('/facilities', async (req, res) => {
    try {
      res.json({ success: true, facilities: await db.getFacilities(req.query.category, req.query.search) });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/facilities', async (req, res) => {
    try {
      const facility = await db.addFacility(req.body);
      await db.addAuditLog({
        admin_id: actorOf(req).id, admin_name: actorOf(req).name,
        action: 'FACILITY_ADDED', target: facility.name,
        details: `Added facility in category: ${facility.category}`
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
        admin_id: actorOf(req).id, admin_name: actorOf(req).name,
        action: 'FACILITY_DELETED', target: req.params.id,
        details: 'De-registered facility from monitoring'
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4. Announcements ---------------------------------------------------------
  const announcementError = (res,result) => {
    const status = result.status === 'unconfirmed' ? 503 : result.status === 'not_found' ? 404 : 400;
    return res.status(status).json({success:false,error:result.error});
  };
  router.get('/announcements', async (req, res) => {
    try {
      res.json({ success: true, announcements: await db.listAnnouncements() });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.post('/announcements', async (req, res) => {
    try {
      const { title, body, severity } = req.body || {};
      const result = await db.createAnnouncement({ title, body, severity }, actorOf(req));
      if (!result.ok) return announcementError(res,result);
      await db.addAuditLog({
        admin_id: actorOf(req).id, admin_name: actorOf(req).name,
        action: 'ANNOUNCEMENT_DRAFTED', target: result.announcement.title,
        details: 'Created a draft announcement (no users notified)'
      });
      res.status(201).json({ success: true, announcement: result.announcement });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.put('/announcements/:id', async (req, res) => {
    try {
      const { title, body, severity } = req.body || {};
      const result = await db.updateAnnouncement(req.params.id, { title, body, severity });
      if (!result.ok) return announcementError(res,result);
      res.json({ success: true, announcement: result.announcement });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Publishing is the ONLY action that notifies users.
  router.post('/announcements/:id/publish', async (req, res) => {
    try {
      const result = await db.publishAnnouncement(req.params.id);
      if (!result.ok) return announcementError(res,result);
      if (result.status === 'ok') {
        await db.addAuditLog({
          admin_id: actorOf(req).id, admin_name: actorOf(req).name,
          action: 'ANNOUNCEMENT_PUBLISHED', target: result.announcement.title,
          details: result.notificationsConfirmed === false ? 'Published, inbox writes unconfirmed' : `Published and created ${result.notified} inbox entries`
        });
        if (io) io.emit('announcement_published', {
          id: result.announcement.id,
          title: result.announcement.title,
          severity: result.announcement.severity
        });
      }
      res.json({ success: true, announcement: result.announcement, notified: result.notified || 0, notificationsConfirmed:result.notificationsConfirmed, status: result.status });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.delete('/announcements/:id', async (req, res) => {
    try {
      const result = await db.deleteAnnouncement(req.params.id);
      if (!result.ok) return announcementError(res,result);
      await db.addAuditLog({
        admin_id: actorOf(req).id, admin_name: actorOf(req).name,
        action: 'ANNOUNCEMENT_DELETED', target: req.params.id,
        details: 'Deleted an announcement'
      });
      res.json({ success: result.ok });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 5. System health. Honest and REAL: the database line is an actual probe
  // (round-trip to Supabase), not a static label, so a database outage shows as
  // DEGRADED here instead of a misleading "HEALTHY".
  router.get('/health', async (req, res) => {
    try {
      const memory = process.memoryUsage();
      const dbHealth = await db.checkDatabaseHealth();
      // DEGRADED only when a database IS configured but is not reachable. An
      // in-memory-only deployment is reported as its own honest state.
      const degraded = dbHealth.configured && !dbHealth.reachable;
      res.json({
        success: true,
        health: {
          status: degraded ? 'DEGRADED' : 'HEALTHY',
          uptime_seconds: Math.floor(process.uptime()),
          timestamp: new Date().toISOString(),
          nodejs_version: process.version,
          platform: process.platform,
          memory: {
            rss_mb: (memory.rss / (1024 * 1024)).toFixed(1),
            heap_used_mb: (memory.heapUsed / (1024 * 1024)).toFixed(1),
            heap_total_mb: (memory.heapTotal / (1024 * 1024)).toFixed(1)
          },
          database: {
            configured: dbHealth.configured,
            reachable: dbHealth.reachable,
            engine: dbHealth.engine,
            latency_ms: dbHealth.latency_ms ?? null,
            detail: dbHealth.detail
          },
          services: {
            database: dbHealth.configured ? 'Supabase (PostgREST)' : 'In-memory store',
            websockets: 'Socket.IO',
            maps_engine: 'OpenStreetMap / Leaflet (OSRM + Nominatim + Overpass)'
          }
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6. Activity logs & 7. Audit trail
  router.get('/logs', async (req, res) => {
    try { res.json({ success: true, logs: await db.getActivityLogs() }); }
    catch (err) { res.status(500).json({ success: false, error: err.message }); }
  });

  router.get('/audit', async (req, res) => {
    try { res.json({ success: true, auditLogs: await db.getAuditLogs() }); }
    catch (err) { res.status(500).json({ success: false, error: err.message }); }
  });

  return router;
}

export default createAdminRouter;
