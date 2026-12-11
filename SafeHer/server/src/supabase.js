import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  initialProfile,
  initialContacts,
  initialAlerts,
  initialFacilities,
  generateFacilitiesForLocation,
  calculateDistanceKm,
  initialSupportZones,
  initialUsers,
  initialActivityLogs,
  initialAuditLogs,
  initialRoutes,
  initialLiveSession
} from './mockData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load from server/.env as well as root .env
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

let rawUrl = (process.env.SUPABASE_URL || '').trim();
// Normalize URL by removing any trailing /rest/v1 or trailing slashes
const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();

export let supabase = null;

if (supabaseUrl && supabaseKey && !supabaseUrl.includes('placeholder')) {
  try {
    supabase = createClient(supabaseUrl, supabaseKey);
    console.log('[SafeHer DB] Successfully connected to Supabase at:', supabaseUrl);
    console.log('[SafeHer DB] Using key prefix:', supabaseKey.substring(0, 12) + '...');
  } catch (err) {
    console.warn('[SafeHer DB] Supabase initialization failed, falling back to local memory store:', err.message);
    supabase = null;
  }
} else {
  console.log('[SafeHer DB] No Supabase credentials provided in .env - running with live in-memory reactive store.');
}

// In-Memory store as real-time backing store & Supabase fallback
export const memoryStore = {
  profile: { ...initialProfile },
  contacts: [...initialContacts],
  // SAF-018: per-user isolation. Each authenticated user's profile and
  // contacts live under their own id so no user can read or mutate another
  // user's records. Seeded lazily from the demo data on first access to keep
  // the demo/E2E experience intact. The top-level `profile`/`contacts` above
  // remain as the legacy/no-identity fallback only.
  profilesByUser: {},
  contactsByUser: {},
  alerts: [...initialAlerts],
  facilities: [...initialFacilities],
  supportZones: [...initialSupportZones],
  users: [...initialUsers],
  activityLogs: [...initialActivityLogs],
  auditLogs: [...initialAuditLogs],
  routes: [...initialRoutes],
  liveSessions: {
    '7f3a9d24': { ...initialLiveSession }
  },
  sosEvents: []
};

// ---------------------------------------------------------------------------
// Demo credentials. Passwords are hashed with bcrypt and never stored in clear.
// These seed accounts let the demo log in; real deployments create users via
// the registration / email-token flows.
// ---------------------------------------------------------------------------
export const DEMO_CREDENTIALS = {
  'priya@email.com': process.env.DEMO_USER_PASSWORD || 'Priya@123',
  'admin@safeher.org': process.env.DEMO_ADMIN_PASSWORD || 'Admin@123'
};

for (const user of memoryStore.users) {
  const pw = DEMO_CREDENTIALS[(user.email || '').toLowerCase()];
  if (pw) user.password_hash = bcrypt.hashSync(pw, 10);
}

// Strip secret fields before a user object ever leaves the server.
export function sanitizeUser(user) {
  if (!user) return user;
  const { password, password_hash, ...safe } = user;
  return safe;
}

// SAF-018: per-user data accessors. A falsy userId falls back to the shared
// legacy store (kept only for backward compatibility); an authenticated userId
// always resolves to that user's own isolated records, seeded once from the
// demo data.
function userProfileStore(userId) {
  if (!userId) return memoryStore.profile;
  if (!memoryStore.profilesByUser[userId]) {
    memoryStore.profilesByUser[userId] = { ...initialProfile, user_id: userId };
  }
  return memoryStore.profilesByUser[userId];
}

function userContactsStore(userId) {
  if (!userId) return memoryStore.contacts;
  if (!memoryStore.contactsByUser[userId]) {
    memoryStore.contactsByUser[userId] = initialContacts.map((c) => ({ ...c, user_id: userId }));
  }
  return memoryStore.contactsByUser[userId];
}

// Database Service Layer with unified interface
export const db = {
  // Profiles
  // SAF-018: profile reads/writes are scoped to the authenticated userId.
  async getProfile(userId) {
    if (supabase) {
      try {
        let q = supabase.from('profiles').select('*');
        q = userId ? q.eq('user_id', userId) : q.limit(1);
        const { data, error } = await q.single();
        if (!error && data) return data;
      } catch (e) {
        console.warn('[DB Fallback] getProfile failed on Supabase:', e.message);
      }
    }
    return userProfileStore(userId);
  },

  async updateProfile(userId, updates) {
    const current = userProfileStore(userId);
    const avatar = updates.avatar || updates.avatar_url;
    const next = {
      ...current,
      ...updates,
      ...(avatar ? { avatar, avatar_url: avatar } : {}),
      ...(userId ? { user_id: userId } : {}),
      updated_at: new Date().toISOString()
    };
    if (userId) memoryStore.profilesByUser[userId] = next;
    else memoryStore.profile = next;
    if (supabase) {
      try {
        await supabase.from('profiles').upsert(next);
      } catch (e) {
        console.warn('[DB Fallback] updateProfile failed on Supabase:', e.message);
      }
    }
    return next;
  },

  // Trusted Contacts — SAF-018: scoped to the authenticated userId.
  async getContacts(userId) {
    if (supabase) {
      try {
        let q = supabase.from('trusted_contacts').select('*');
        if (userId) q = q.eq('user_id', userId);
        const { data, error } = await q.order('created_at', { ascending: false });
        if (!error && data && data.length > 0) return data;
      } catch (e) {
        console.warn('[DB Fallback] getContacts failed on Supabase:', e.message);
      }
    }
    return userContactsStore(userId);
  },

  async addContact(userId, contact) {
    const newContact = {
      id: `contact-${Date.now()}`,
      created_at: new Date().toISOString(),
      is_active: true,
      ...(userId ? { user_id: userId } : {}),
      ...contact
    };
    userContactsStore(userId).unshift(newContact);
    if (supabase) {
      try {
        await supabase.from('trusted_contacts').insert(newContact);
      } catch (e) {
        console.warn('[DB Fallback] addContact failed on Supabase:', e.message);
      }
    }
    return newContact;
  },

  async deleteContact(userId, id) {
    const next = userContactsStore(userId).filter(c => c.id !== id);
    if (userId) memoryStore.contactsByUser[userId] = next;
    else memoryStore.contacts = next;
    if (supabase) {
      try {
        // Only delete a row that belongs to this user (ownership check).
        let q = supabase.from('trusted_contacts').delete().eq('id', id);
        if (userId) q = q.eq('user_id', userId);
        await q;
      } catch (e) {
        console.warn('[DB Fallback] deleteContact failed on Supabase:', e.message);
      }
    }
    return { success: true };
  },

  // Community Alerts
  async getAlerts(category) {
    let list = memoryStore.alerts;
    if (category && category !== 'All') {
      list = list.filter(a => a.category.toLowerCase() === category.toLowerCase());
    }
    return list;
  },

  async createAlert(alertData) {
    const newAlert = {
      id: `alert-${Date.now()}`,
      created_at: new Date().toISOString(),
      time_ago: 'Just now',
      is_verified: true,
      ...alertData
    };
    memoryStore.alerts.unshift(newAlert);
    if (supabase) {
      try {
        await supabase.from('community_alerts').insert(newAlert);
      } catch (e) {
        console.warn('[DB Fallback] createAlert failed on Supabase:', e.message);
      }
    }
    return newAlert;
  },

  // Facilities with dynamic GPS location support
  async getFacilities(category, query, lat = null, lng = null, areaHint = '') {
    let list;
    if (lat != null && lng != null && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
      list = generateFacilitiesForLocation(Number(lat), Number(lng), areaHint);
    } else {
      list = memoryStore.facilities;
    }
    if (category && category !== 'All') {
      const cleanTarget = category.replace(/[^\w\s]/g, '').trim().toLowerCase();
      const singTarget = cleanTarget.replace(/s$/, '');
      list = list.filter(f => {
        const cleanFac = (f.category || '').replace(/[^\w\s]/g, '').trim().toLowerCase();
        const singFac = cleanFac.replace(/s$/, '');
        return cleanFac === cleanTarget || singFac === singTarget || cleanFac.includes(singTarget) || cleanTarget.includes(singFac);
      });
    }
    if (query) {
      const q = query.toLowerCase();
      list = list.filter(f => f.name.toLowerCase().includes(q) || f.address.toLowerCase().includes(q));
    }
    return list;
  },

  // Live Sharing Session
  async getLiveSession(sessionId) {
    return memoryStore.liveSessions[sessionId] || null;
  },

  async createLiveSession(sessionData) {
    // Unguessable share id (replaces the previous weak Math.random id).
    const id = sessionData.id || crypto.randomBytes(16).toString('hex');
    const newSession = {
      id,
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_active: true,
      sharing_duration: 'Active now',
      expires_in_hours: 2,
      ...sessionData
    };
    memoryStore.liveSessions[id] = newSession;
    if (supabase) {
      try {
        await supabase.from('live_sessions').upsert(newSession);
      } catch (e) {
        console.warn('[DB Fallback] createLiveSession failed on Supabase:', e.message);
      }
    }
    return newSession;
  },

  async updateLiveSession(sessionId, updates) {
    if (!memoryStore.liveSessions[sessionId]) return null;
    memoryStore.liveSessions[sessionId] = {
      ...memoryStore.liveSessions[sessionId],
      ...updates,
      updated_at: new Date().toISOString()
    };
    return memoryStore.liveSessions[sessionId];
  },

  async stopLiveSession(sessionId) {
    if (memoryStore.liveSessions[sessionId]) {
      memoryStore.liveSessions[sessionId].is_active = false;
      memoryStore.liveSessions[sessionId].updated_at = new Date().toISOString();
    }
    return { success: true };
  },

  // SOS Events
  async triggerSOS(sosData, userId) {
    const prof = userProfileStore(userId);
    const conts = userContactsStore(userId);
    const event = {
      id: `sos-${Date.now()}`,
      user_name: prof.full_name,
      timestamp: new Date().toISOString(),
      status: 'ACTIVE',
      notified_contacts_count: conts.filter(c => c.is_active).length,
      ...sosData
    };
    memoryStore.sosEvents.unshift(event);
    if (supabase) {
      try {
        await supabase.from('sos_events').insert(event);
      } catch (e) {
        console.warn('[DB Fallback] triggerSOS failed on Supabase:', e.message);
      }
    }
    return event;
  },

  // Support Zones
  async getSupportZones() {
    return memoryStore.supportZones;
  },

  // Auth & User Management
  async getUsers() {
    return memoryStore.users.map(sanitizeUser);
  },

  async updateUserStatus(userId, status) {
    const user = memoryStore.users.find(u => u.id === userId);
    if (user) {
      user.status = status;
      return user;
    }
    return null;
  },

  async deleteUser(userId) {
    memoryStore.users = memoryStore.users.filter(u => u.id !== userId);
    return { success: true };
  },

  async registerUser({ full_name, email, phone, password }) {
    const normEmail = (email || '').toLowerCase().trim();
    const existing = memoryStore.users.find(u => u.email.toLowerCase() === normEmail);
    if (existing) {
      throw new Error('An account with this email already exists.');
    }
    const newUser = {
      id: `user-${Date.now()}`,
      full_name,
      email: normEmail,
      phone: phone || '+91 98765 00000',
      role: 'user',
      status: 'Active',
      // Hash a supplied password, or a random one for passwordless (email-token) signups.
      password_hash: bcrypt.hashSync(password || crypto.randomBytes(24).toString('hex'), 10),
      created_at: new Date().toISOString(),
      last_active: new Date().toISOString()
    };
    memoryStore.users.unshift(newUser);
    return sanitizeUser(newUser);
  },

  // password-based login. opts.trusted=true is used ONLY by the server after a
  // one-time email token has already been verified (passwordless flow); it skips
  // the password check and may auto-provision a first-time email-token user.
  async loginUser(email, password, opts = {}) {
    const trusted = opts.trusted === true;
    const normEmail = (email || '').toLowerCase().trim();
    let user = memoryStore.users.find(u => u.email.toLowerCase() === normEmail);

    if (!user) {
      if (!trusted) {
        throw new Error('Invalid email or password.');
      }
      // OTP-verified first login: provision the account.
      const rawName = normEmail.split('@')[0] || 'User';
      const displayName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
      user = {
        id: `user-${Date.now()}`,
        full_name: displayName,
        email: normEmail,
        phone: '+91 98765 00000',
        role: 'user',
        status: 'Active',
        password_hash: bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10),
        created_at: new Date().toISOString(),
        last_active: new Date().toISOString()
      };
      memoryStore.users.unshift(user);
      if (supabase) {
        try { await supabase.from('users').upsert(sanitizeUser(user)); }
        catch (err) { console.warn('[DB User Upsert]', err.message); }
      }
    } else if (!trusted) {
      const ok = user.password_hash && bcrypt.compareSync(password || '', user.password_hash);
      if (!ok) throw new Error('Invalid email or password.');
    }

    user.last_active = new Date().toISOString();
    return { user: sanitizeUser(user) };
  },

  async forgotPassword(email) {
    const user = memoryStore.users.find(u => u.email.toLowerCase() === email.toLowerCase());
    return {
      success: true,
      message: `Password reset instructions sent to ${email}. Check your inbox or phone SMS.`
    };
  },

  async deleteAccount(userId) {
    memoryStore.users = memoryStore.users.filter(u => u.id !== userId);
    // SAF-018: remove only this user's own isolated records, never everyone's.
    if (userId) {
      delete memoryStore.contactsByUser[userId];
      delete memoryStore.profilesByUser[userId];
    }
    return { success: true };
  },

  // Facility Management
  async addFacility(facilityData) {
    const newFacility = {
      id: `fac-${Date.now()}`,
      distance_km: 1.0,
      is_open_24_7: true,
      rating: 4.8,
      created_at: new Date().toISOString(),
      ...facilityData
    };
    memoryStore.facilities.unshift(newFacility);
    if (supabase) {
      try {
        await supabase.from('nearby_facilities').insert(newFacility);
      } catch (err) {
        console.warn('[DB Fallback] addFacility failed on Supabase:', err.message);
      }
    }
    return newFacility;
  },

  async deleteFacility(id) {
    memoryStore.facilities = memoryStore.facilities.filter(f => f.id !== id);
    if (supabase) {
      try {
        await supabase.from('nearby_facilities').delete().eq('id', id);
      } catch (err) {
        console.warn('[DB Fallback] deleteFacility failed on Supabase:', err.message);
      }
    }
    return { success: true };
  },

  // Activity Logs
  async getActivityLogs() {
    return memoryStore.activityLogs;
  },

  async addActivityLog(log) {
    const newLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      level: 'INFO',
      ...log
    };
    memoryStore.activityLogs.unshift(newLog);
    return newLog;
  },

  // Audit Logs
  async getAuditLogs() {
    return memoryStore.auditLogs;
  },

  async addAuditLog(entry) {
    const newAudit = {
      id: `audit-${Date.now()}`,
      timestamp: new Date().toISOString(),
      ...entry
    };
    memoryStore.auditLogs.unshift(newAudit);
    return newAudit;
  }
};
