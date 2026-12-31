import { PostgrestClient } from '@supabase/postgrest-js';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  initialProfile,
  initialContacts,
  initialFacilities,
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

// Maximum trusted contacts a single user may save.
export const MAX_TRUSTED_CONTACTS = 5;

// Phase 5 — personalization caps. Lists are trimmed to these lengths so a
// single per-user JSONB document can never grow without bound.
export const SAVED_ROUTES_MAX = 30;
export const FAVORITE_PLACES_MAX = 30;
export const RECENT_SEARCHES_MAX = 12;
export const JOURNEY_HISTORY_MAX = 100;

// Activity/audit logs are kept in memory for the admin dashboard; the full
// history lives in the database. Bound the in-memory copy so a long-running
// production process cannot grow it without limit.
export const LOG_MEMORY_MAX = 500;

// Trim a value to a string of at most `max` characters (default 200).
function clampStr(v, max = 200) {
  if (v === undefined || v === null) return '';
  return String(v).trim().slice(0, max);
}

// A finite latitude/longitude pair within valid earth ranges, or null.
function validCoord(lat, lng) {
  if (lat == null || lng == null || String(lat).trim() === '' || String(lng).trim() === '') return null;
  const a = Number(lat), b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a < -90 || a > 90 || b < -180 || b > 180) return null;
  return { lat: a, lng: b };
}

// Normalize a place-like payload. `requireCoord` forces valid coordinates
// (home/work/favourite); routes endpoints may store a label-only endpoint.
// Returns null when invalid.
function normalizePlace(raw, { requireCoord = true } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const coord = validCoord(raw.lat, raw.lng);
  if (requireCoord && !coord) return null;
  const label = clampStr(raw.label || raw.name, 120);
  const address = clampStr(raw.address, 300);
  if (requireCoord ? false : (!coord && !label && !address)) return null;
  return {
    label,
    address,
    ...(coord ? { lat: coord.lat, lng: coord.lng } : { lat: null, lng: null })
  };
}

// The default personalization document for a brand-new user. Privacy defaults
// are conservative where they concern storing or sharing location data.
function defaultPersonalization() {
  return {
    savedRoutes: [],
    favoritePlaces: [],
    recentSearches: [],
    places: { home: null, work: null },
    journeyHistory: [],
    preferences: {
      notifications: {
        safeArrival: true,
        checkInReminders: false,
        announcements: true,
        routeDeviation: true
      },
      emergencyContacts: {
        autoNotifyOnSos: true,      // include trusted contacts in the SOS flow
        notifyOnSafeArrival: false, // tell contacts when I arrive safely
        priorityOrder: []           // contact ids, in preferred notify order
      },
      privacy: {
        saveJourneyHistory: false,   // record completed journeys
        saveRecentSearches: false,   // remember place searches
        shareLocationHistory: true  // include fix history on the live tracker
      }
    }
  };
}

// Merge a stored (possibly older) document onto the current defaults so new
// fields always exist and removed fields are ignored. One level of nesting for
// the preference groups is enough for this shape.
function mergePersonalization(stored) {
  const base = defaultPersonalization();
  if (!stored || typeof stored !== 'object') return base;
  const prefs = stored.preferences || {};
  return {
    savedRoutes: Array.isArray(stored.savedRoutes) ? stored.savedRoutes : base.savedRoutes,
    favoritePlaces: Array.isArray(stored.favoritePlaces) ? stored.favoritePlaces : base.favoritePlaces,
    recentSearches: Array.isArray(stored.recentSearches) ? stored.recentSearches : base.recentSearches,
    places: {
      home: stored.places?.home || null,
      work: stored.places?.work || null
    },
    journeyHistory: Array.isArray(stored.journeyHistory) ? stored.journeyHistory : base.journeyHistory,
    preferences: {
      notifications: { ...base.preferences.notifications, ...(prefs.notifications || {}) },
      emergencyContacts: { ...base.preferences.emergencyContacts, ...(prefs.emergencyContacts || {}) },
      privacy: { ...base.preferences.privacy, ...(prefs.privacy || {}) }
    }
  };
}

// Keep writes ordered per owner or tracking link in this server process.
// A failed operation releases the queue for the next attempt.
const contactWrites = new Map();
const shareWrites = new Map();
const lastShareWrite = new WeakMap();
const receiptWrites = new Map();
const tripWrites = new Map();
const announcementWrites = new Map();
const missingAnnouncement = () => ({ok:false,status:'not_found',error:'Announcement not found.'});
const unconfirmedAnnouncement = () => ({ok:false,status:'unconfirmed',
  error:'The database did not confirm this change. Refresh the list before retrying.'});
async function queuedWrite(queue, owner, operation) {
  const previous = queue.get(owner) ?? Promise.resolve();
  const write = previous.then(operation, operation);
  queue.set(owner, write);
  try {
    return await write;
  } finally {
    if (queue.get(owner) === write) queue.delete(owner);
  }
}

// An interrupted response may have followed a successful insert. Reuse the
// same per-item ID on retry so the user never gets a duplicate.
function tripItemId(prefix, requestId) {
  const uuid = typeof requestId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId);
  return prefix + '-' + (uuid ? requestId : crypto.randomUUID());
}

export let supabase = null;

if (supabaseUrl && supabaseKey && !supabaseUrl.includes('placeholder')) {
  try {
    // Only REST tables and RPCs are used. Keep the same Supabase PostgREST
    // implementation without starting browser auth, storage or realtime.
    const base = new URL(supabaseUrl + '/');
    if (!['https:','http:'].includes(base.protocol) || base.username || base.password ||
        base.search || base.hash || (process.env.NODE_ENV === 'production' && base.protocol !== 'https:')) {
      throw Error('Invalid database origin');
    }
    const headers = {apikey:supabaseKey};
    // Opaque keys are for the API gateway only. Legacy role JWTs use both headers.
    if (!/^sb_(secret|publishable)_/.test(supabaseKey)) headers.Authorization = 'Bearer '+supabaseKey;
    supabase = new PostgrestClient(new URL('rest/v1', base).href, {
      headers, timeout:12000,
      fetch:(url,options)=>globalThis.fetch(url,{...options,redirect:'error'})
    });
    console.log('[SafeHer DB] Supabase client initialized');
    // A quick note on the key type so misconfiguration is obvious in the logs.
    // Writes need a service-role key: the new `sb_secret_...` secret key, or the
    // legacy `service_role` JWT (starts with `eyJ`). A publishable/anon key
    // (`sb_publishable_...` or an anon JWT) can READ but RLS will BLOCK writes.
    if (/^sb_publishable_/.test(supabaseKey)) {
      console.warn('[SafeHer DB] WARNING: SUPABASE key looks like a PUBLISHABLE key. Writes will be blocked by RLS. Use the SECRET key (sb_secret_...) or the legacy service_role key.');
    }
  } catch (err) {
    console.warn('[SafeHer DB] Supabase initialization failed');
    supabase = null;
  }
} else {
  console.log('[SafeHer DB] No Supabase credentials provided in .env - running with live in-memory reactive store.');
}

// ---------------------------------------------------------------------------
// Best-effort Supabase mirror write that SURFACES its error.
//
// supabase-js v2 resolves (it does NOT throw) when the database rejects a
// write: the promise fulfils with { data: null, error: {...} }. The original
// code only `await`ed the builder and relied on try/catch, so an RLS rejection,
// a wrong key, or a missing column failed SILENTLY — no row written, nothing in
// the logs. This helper reads `.error` and logs the real reason, while never
// throwing into (or breaking) the authoritative in-memory path.
// ---------------------------------------------------------------------------
async function mirror(label, build) {
  if (!supabase) return { ok: true, skipped: true };
  try {
    const { data, error } = await build(supabase);
    if (error) {
      console.warn(`[DB] ${label} mirror failed:`, error.code || 'unavailable');
      return { ok: false, error };
    }
    return { ok: true, data };
  } catch (e) {
    console.warn(`[DB] ${label} mirror threw:`, e.name);
    return { ok: false, error: e };
  }
}

function confirmedRow(result,id) {
  if (result.skipped) return process.env.NODE_ENV !== 'production';
  return result.ok && result.data?.id === id;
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
  facilities: process.env.NODE_ENV === 'production' ? [] : [...initialFacilities],
  supportZones: [...initialSupportZones],
  users: process.env.NODE_ENV === 'production' ? [] : [...initialUsers],
  activityLogs: process.env.NODE_ENV === 'production' ? [] : [...initialActivityLogs],
  auditLogs: process.env.NODE_ENV === 'production' ? [] : [...initialAuditLogs],
  routes: [...initialRoutes],
  liveSessions: {
    ...(process.env.NODE_ENV === 'production' ? {} : { '7f3a9d24': { ...initialLiveSession } })
  },
  sosEvents: [],
  // Admin announcements (drafts + published). Publishing one — and ONLY that —
  // fans out a notification to every user.
  announcements: [],
  // Per-user notifications, keyed by userId. Generated solely by published
  // announcements; routine admin actions never create notifications.
  notificationsByUser: {},
  // Secure live-location sharing sessions, keyed by an unguessable token.
  // Each entry belongs to exactly one owner (userId) and holds the latest GPS
  // fix plus a short history. History and ended sessions are purged after 24h.
  shareSessions: {},
  // Short-lived single-use auth tokens (password reset, email verification,
  // email change), keyed by the SHA-256 hash of the raw token — the raw token
  // only ever exists in the email link, never in storage.
  authTokens: {},
  // Phase 5 — per-user personalization, keyed by userId. One document per user:
  // saved routes, favourite places, recent searches, home/work addresses,
  // journey history, and notification / emergency-contact / privacy prefs.
  // Every access is scoped to the owning userId (see _getPersonalization).
  personalizationByUser: {}
};

// Sharing tuning constants.
export const SHARE_EXPIRY_HOURS = 2;        // a live link is valid for 2 hours
export const SHARE_ARRIVAL_KM = 0.12;       // ~120 m counts as "near the destination"
const SHARE_GPS_LIMIT_M = 45; // Same limit as web turn guidance.
export const SHARE_HISTORY_MAX = 500;       // cap stored points per session
export const SHARE_PURGE_HOURS = 24;        // delete ended/old sessions after 24h
// Arrival is only declared after this many CONSECUTIVE fixes land within the
// arrival radius. A single noisy GPS jump near the destination must not end
// live sharing while the person is still travelling.
export const SHARE_ARRIVAL_CONFIRMATIONS = Number(process.env.SHARE_ARRIVAL_CONFIRMATIONS || 3);
// A fix only counts toward (or against) the arrival streak when it is at least
// this accurate; fuzzier fixes are treated as inconclusive and leave the streak
// unchanged, so poor accuracy neither falsely confirms nor falsely resets arrival.
export const SHARE_ARRIVAL_MAX_ACCURACY_M = Number(process.env.SHARE_ARRIVAL_MAX_ACCURACY_M || 150);
// A live session is persisted to Supabase at most this often during a stream of
// GPS fixes (state changes — create/stop/arrival — always persist immediately),
// so a restart loses at most this much of the latest position, without writing
// to the database on every single fix.
export const SHARE_PERSIST_INTERVAL_MS = Number(process.env.SHARE_PERSIST_INTERVAL_MS || 15000);

// ---------------------------------------------------------------------------
// Demo credentials. Passwords are hashed with bcrypt and never stored in clear.
// These seed accounts let the demo log in; real deployments create users via
// the registration / email-token flows.
// ---------------------------------------------------------------------------
export const DEMO_CREDENTIALS = {
  'priya@email.com': process.env.DEMO_USER_PASSWORD || 'Priya@123',
  'admin@safeher.org': process.env.DEMO_ADMIN_PASSWORD || 'Admin@123',          // super_admin
  'manager@safeher.org': process.env.DEMO_MANAGER_PASSWORD || 'Manager@123'      // admin
};

for (const user of memoryStore.users) {
  const pw = process.env.NODE_ENV !== 'production' && DEMO_CREDENTIALS[(user.email || '').toLowerCase()];
  if (pw) user.password_hash = bcrypt.hashSync(pw, 10);
}

// Strip secret fields before a user object ever leaves the server.
// Whether a user has supplied the core profile details. Email+password accounts
// provide date of birth and gender at registration; Google accounts do not, so
// the client uses this flag to prompt them to complete their profile.
export function isProfileComplete(user) {
  return !!(user && user.date_of_birth && user.gender);
}

export function sanitizeUser(user) {
  if (!user) return user;
  // Never expose the password hash. token_version is a non-sensitive counter
  // kept on the object so the auth routes can sign a token at the right version.
  const { password, password_hash, ...safe } = user;
  safe.token_version = Number.isFinite(user.token_version) ? user.token_version : 0;
  safe.profile_complete = isProfileComplete(user);
  return safe;
}

// Registration collects an optional gender; accept only known values so the
// column can never hold free-text junk. Anything else (including empty) → null.
const ALLOWED_GENDERS = ['woman', 'man', 'non_binary', 'other', 'prefer_not_to_say'];
export function normalizeGender(value) {
  const g = (value == null ? '' : String(value)).trim().toLowerCase();
  return ALLOWED_GENDERS.includes(g) ? g : null;
}

// Registration collects an optional date of birth (YYYY-MM-DD from the <input
// type="date">). Store it only if it is a real calendar date that is not in the
// future and within a sane range; otherwise null. Returned as YYYY-MM-DD.
export function normalizeDob(value) {
  const s = (value == null ? '' : String(value)).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  // Guard against overflow dates like 2026-02-31 that Date silently rolls over.
  if (d.toISOString().slice(0, 10) !== s) return null;
  const year = d.getUTCFullYear();
  if (year < 1900) return null;
  if (d.getTime() > Date.now()) return null; // no future birth dates
  return s;
}

// Store offsets from the end, not copies of account records. Prepending a
// registration leaves every existing offset unchanged. A lookup always reads
// the current row, including current suspension status and token version.
const ids = new Map();
const emails = new Map();
const subjects = new Map();
const emailKey = email => typeof email === 'string' ? email.trim().toLowerCase() : '';
let indexedUsers, indexedLength;

function addUserKeys(user, offset) {
  ids.set(user.id, offset);
  const email = emailKey(user.email);
  if (email) emails.set(email, offset);
  if (user.google_sub) subjects.set(user.google_sub, offset);
}

function rebuildUserIndex() {
  ids.clear();
  emails.clear();
  subjects.clear();
  indexedUsers = memoryStore.users;
  indexedLength = indexedUsers.length;
  // Match the original array's first-match order for legacy data.
  for (let i = indexedLength - 1; i >= 0; i--) addUserKeys(indexedUsers[i], indexedLength - i);
}

function prependUser(user) {
  const users = memoryStore.users;
  const valid = users === indexedUsers && indexedLength === users.length;
  users.unshift(user);
  if (!valid) return rebuildUserIndex();
  indexedLength++;
  addUserKeys(user, indexedLength);
}

function lookupUser(index, key, field) {
  if (!key) return undefined;
  const users = memoryStore.users;
  if (indexedUsers !== users || indexedLength !== users.length) rebuildUserIndex();
  const offset = index.get(key);
  if (!offset) return undefined;
  const row = users[users.length - offset];
  if ((field === 'email' ? emailKey(row.email) : row[field]) === key) return row;
  // Defensive check for a row replaced in place. Never use an old key to
  // select a different identity, even if the total row count is unchanged.
  rebuildUserIndex();
  const actual = index.get(key);
  return actual ? users[users.length - actual] : undefined;
}

const userById = id => lookupUser(ids, id, 'id');
const userByEmail = email => lookupUser(emails, emailKey(email), 'email');
const userBySubject = sub => lookupUser(subjects, sub, 'google_sub');

// Native bcrypt runs in the worker pool. Only accept a result if the same
// identity and credentials are still current after the asynchronous check.
async function matchesCurrentPassword(user, password) {
  const hash = user.password_hash;
  const version = user.token_version;
  const email = user.email;
  return !!hash && typeof password === 'string' && await bcrypt.compare(password, hash) &&
    user.password_hash === hash && user.token_version === version && user.email === email &&
    userById(user.id) === user;
}

// Insert only. A duplicate must never overwrite another account.
async function persistUserRow(user) {
  // Repeat the identity check after asynchronous password work. Supabase
  // enforces these constraints again across processes at insert time.
  if (userByEmail(user.email) || userBySubject(user.google_sub)) {
    throw Error('An account with this email already exists.');
  }
  if (!supabase) {
    if (process.env.NODE_ENV === 'production') throw Error('Account storage unavailable.');
    return;
  }
  const r = await mirror('persistUser', (s) => s.from('users').insert({
    id: user.id,
    full_name: user.full_name,
    email: (user.email || '').toLowerCase(),
    phone: user.phone || '',
    date_of_birth: user.date_of_birth || null,
    gender: user.gender || null,
    role: user.role || 'user',
    status: user.status || 'Active',
    password_hash: user.password_hash || null,
    auth_provider: user.auth_provider || 'password',
    google_sub: user.google_sub || null,
    token_version: Number.isFinite(user.token_version) ? user.token_version : 0,
    email_verified: user.email_verified === true,
    created_at: user.created_at || new Date().toISOString(),
    last_active: user.last_active || new Date().toISOString()
  }));
  if (!r.ok) throw Error(r.error?.code === '23505'
    ? 'An account with this email already exists.' : 'Account storage unavailable. Please retry.');

}

// SAF-018: per-user data accessors. A falsy userId falls back to the shared
// legacy store (kept only for backward compatibility); an authenticated userId
// always resolves to that user's own isolated records (see the seeding rule
// below — only the Priya demo account starts with sample data).
// The demo sample data (profile + 5 contacts) belongs to the Priya demo
// account (initialProfile.id). ONLY that account is seeded with it. Every other
// account — real registrations, Google sign-ins and the other demo logins —
// starts with a clean slate: zero trusted contacts and a profile built from
// their own account details. This keeps fabricated names/numbers out of real
// users' accounts, and leaves them free to add their own 5 contacts.
const DEMO_SEED_USER_ID = initialProfile.id;

function blankProfileFor(userId, u = userById(userId)) {
  return {
    ...initialProfile,          // preserve shape + neutral settings defaults
    id: userId,
    user_id: userId,
    full_name: u?.full_name || '',
    email: u?.email || '',
    phone: u?.phone || '',
    avatar_url: '',
    emergency_notes: '',        // never inherit the demo's fabricated note/number
    home_address: '',
    work_address: '',
    status: 'Safe'
  };
}

function userProfileStore(userId) {
  if (!userId) return memoryStore.profile;
  if (!memoryStore.profilesByUser[userId]) {
    memoryStore.profilesByUser[userId] =
      userId === DEMO_SEED_USER_ID
        ? { ...initialProfile, user_id: userId }
        : blankProfileFor(userId);
  }
  return memoryStore.profilesByUser[userId];
}

function userContactsStore(userId) {
  if (!userId) return memoryStore.contacts;
  if (!memoryStore.contactsByUser[userId]) {
    memoryStore.contactsByUser[userId] =
      userId === DEMO_SEED_USER_ID
        ? initialContacts.map((c) => ({ ...c, user_id: userId }))
        : [];
  }
  return memoryStore.contactsByUser[userId];
}

// Account changes must be acknowledged before showing success in the web UI.
// Apply only changed columns. A stale request cannot overwrite a newer session.
async function saveAccountChanges(user, changes) {
  if (supabase) {
    let query = supabase.from('users').update(changes).eq('id', user.id);
    if (changes.email_verified && !changes.email) query = query.eq('email', user.email);
    if (changes.token_version != null || changes.email_verified) query = query.eq('token_version', user.token_version ?? 0);
    const { data, error } = await query.select('id').single();
    if (error || data?.id !== user.id) throw new Error('Account change was not saved.');
  } else if (process.env.NODE_ENV === 'production') {
    throw new Error('Account storage unavailable.');
  }
  // Email changes can also remove a Google subject. Never restore a
  // deleted account from a late asynchronous update.
  Object.assign(user, changes);
  if ('email' in changes || 'google_sub' in changes) rebuildUserIndex();
}

// Database Service Layer with unified interface
export const db = {
  // Profiles
  // SAF-018: profile reads/writes are scoped to the authenticated userId.
  async getProfile(userId) {
    if (!userId) return null;
    let account = userById(userId);
    if (!supabase) return account ? userProfileStore(userId) : null;

    // A valid session can arrive before startup has finished loading users.
    if (!account) {
      const { data, error } = await supabase.from('users')
        .select('id,full_name,email,phone').eq('id', userId).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      account = data;
    }

    // profiles.id is the account ID. First-time sign-ins have no profile row
    // until they save an edit. A failed query must never look like a new row.
    const { data, error } = await supabase.from('profiles')
      .select('*').eq('id', userId).maybeSingle();
    if (error) throw error;
    const profile = data || (userId === DEMO_SEED_USER_ID ? initialProfile : blankProfileFor(userId, account));
    memoryStore.profilesByUser[userId] = { ...profile, email: account.email || profile.email, user_id: userId };
    return memoryStore.profilesByUser[userId];
  },

  async updateProfile(userId, updates = {}) {
    const current = await this.getProfile(userId);
    if (!current) return null;
    // Only persist real profile columns. The owner always comes from the JWT.
    // SECURITY: `email` and `status` are deliberately NOT self-editable here —
    // an email change must go through the verified email-change flow, and a user
    // must never be able to lift their own suspension by writing `status`.
    // The database requires email on INSERT. Use the verified account
    // address, never a value submitted to the profile editor.
    const account = userById(userId);
    const row = { id: userId, email: account?.email || current.email, updated_at: new Date().toISOString() };
    for (const field of ['full_name', 'phone', 'emergency_notes',
      'home_address', 'work_address', 'battery_level', 'settings']) {
      row[field] = updates[field] ?? current[field];
    }
    row.avatar_url = updates.avatar_url ?? updates.avatar ?? current.avatar_url;
    if (supabase) {
      const { error } = await supabase.from('profiles').upsert(row, { onConflict: 'id' });
      if (error) throw error;
    }
    const next = { ...current, ...row, user_id: userId };
    memoryStore.profilesByUser[userId] = next;
    return next;
  },

  // With Supabase configured, its response is authoritative, including [].
  // A missing grant or failed write must never look like a successful save.
  async getContacts(userId) {
    if (!userId) throw new Error('Missing contact owner.');
    if (!supabase) {
      if (process.env.NODE_ENV === 'production') throw new Error('Contact storage unavailable.');
      return userContactsStore(userId);
    }
    const { data, error } = await supabase.from('trusted_contacts').select('*')
      .eq('user_id', userId).order('created_at', { ascending: false });
    if (error || !Array.isArray(data)) throw error || new Error('Invalid contact response.');
    return data;
  },

  async addContact(userId, contact) {
    return queuedWrite(contactWrites, userId, async () => {
      const existing = await this.getContacts(userId);
      if (existing.length >= MAX_TRUSTED_CONTACTS) {
        throw Object.assign(new Error('You can save a maximum of 5 trusted contacts.'), { code: 'CONTACT_LIMIT' });
      }
      const row = {
        id: 'contact-' + crypto.randomUUID(), user_id: userId,
        created_at: new Date().toISOString(), is_active: true,
        name: contact.name, phone: contact.phone, relationship: contact.relationship || 'Contact'
      };
      if (!supabase) {
        existing.unshift(row);
        return row;
      }
      const { data, error } = await supabase.from('trusted_contacts').insert(row).select().single();
      if (error || !data) throw error || new Error('Contact was not saved.');
      return data;
    });
  },

  async updateContact(userId, id, updates) {
    const patch = {};
    for (const field of ['name', 'phone', 'relationship', 'is_active']) {
      if (updates?.[field] !== undefined) patch[field] = updates[field];
    }
    if (supabase && userId) {
      const { data, error } = await supabase.from('trusted_contacts').update(patch)
        .eq('id', id).eq('user_id', userId).select().maybeSingle();
      if (error) throw error;
      if (data) return data;
    } else {
      const row = (await this.getContacts(userId)).find(c => c.id === id);
      if (row) return Object.assign(row, patch);
    }
    throw Object.assign(new Error('Contact not found.'), { code: 'NOT_FOUND' });
  },

  async deleteContact(userId, id) {
    if (supabase && userId) {
      const { data, error } = await supabase.from('trusted_contacts').delete()
        .eq('id', id).eq('user_id', userId).select('id').maybeSingle();
      if (error) throw error;
      if (!data) throw Object.assign(new Error('Contact not found.'), { code: 'NOT_FOUND' });
    } else {
      const existing = await this.getContacts(userId);
      if (!existing.some(c => c.id === id)) {
        throw Object.assign(new Error('Contact not found.'), { code: 'NOT_FOUND' });
      }
      memoryStore.contactsByUser[userId] = existing.filter(c => c.id !== id);
    }
    return { success: true };
  },

  // Facilities with dynamic GPS location support
  async getFacilities(category, query, lat = null, lng = null, areaHint = '') {
    // Seed list only (admin/fallback). The user-facing Nearby Facilities and
    // route-safety features use live OpenStreetMap data via the OSM modules,
    // not this list. When coordinates are given we annotate real distances.
    let list = memoryStore.facilities;
    if (lat != null && lng != null && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
      list = list
        .map(f => ({ ...f, distance_km: calculateDistanceKm(Number(lat), Number(lng), f.lat, f.lng) }))
        .sort((a, b) => a.distance_km - b.distance_km);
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
    await mirror('createLiveSession', (s) => s.from('live_sessions').upsert(newSession));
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

  // -------------------------------------------------------------------------
  // Secure live-location sharing (SOS → Trusted Contacts).
  //
  // A session is created by an authenticated owner and is addressed only by its
  // unguessable token. Only the owner may push location updates or stop it;
  // anyone holding the token may READ the latest location (capability model),
  // which is what lets a trusted contact open the tracking link. Tokens expire,
  // and ended/old sessions (with their history) are purged after 24h.
  // -------------------------------------------------------------------------

  createShareSession(ownerId, { ownerName, destination, contactIds, drill, notifyOnArrival } = {}) {
    const token = crypto.randomBytes(24).toString('hex'); // 48 hex chars, unguessable
    const now = Date.now();
    const recipients = drill || !Array.isArray(contactIds) ? [] :
      [...new Set(contactIds.filter(id => typeof id === 'string' && id.length > 0 && id.length <= 128))].slice(0,5);
    const session = {
      token,
      ownerId: ownerId || null,
      ownerName: ownerName || 'A SafeHer user',
      destination: destination && typeof destination.lat === 'number' && typeof destination.lng === 'number'
        ? { name: destination.name || 'Destination', lat: destination.lat, lng: destination.lng }
        : null,
      contactIds: recipients,
      receipts: recipients.map(contactId => ({contactId, code:crypto.randomBytes(24).toString('hex'), confirmedAt:null})),
      drill: drill === true,                 // practice run: tracked, but no real contact messaging
      notifyOnArrival: !drill && notifyOnArrival === true, // user consented to a safe-arrival notification
      current: null,                 // latest { lat, lng, accuracy, address, battery, at }
      history: [],                   // [{ lat, lng, at }]
      active: true,
      arrived: false,
      arrivalStreak: 0,              // consecutive accurate fixes within the arrival radius
      stoppedReason: null,           // 'manual' | 'arrival' | 'expired'
      createdAt: now,
      updatedAt: now,
      expiresAt: now + SHARE_EXPIRY_HOURS * 3600 * 1000,
      endedAt: null
    };
    memoryStore.shareSessions[token] = session;
    this._persistShareSession(session, true); // write-through so a restart keeps it
    return session;
  },

  // Serialize a session for storage, dropping transient underscore-prefixed
  // bookkeeping fields (e.g. _lastPersistedAt). The stored blob is the user's
  // own live-share data; it carries no third-party secrets.
  _serializeShareSession(session) {
    const out = {};
    for (const [k, v] of Object.entries(session)) {
      if (!k.startsWith('_')) out[k] = v;
    }
    return out;
  },

  // Rebuild an in-memory session from a persisted share_sessions row.
  _deserializeShareRow(row) {
    const data = row && row.data ? row.data : null;
    if (!data || !data.token || data.token !== row.token ||
        (row.owner_id && row.owner_id !== data.ownerId)) return null;
    return {
      token: data.token,
      ownerId: data.ownerId ?? row.owner_id ?? null,
      ownerName: data.ownerName || 'A SafeHer user',
      destination: data.destination || null,
      contactIds: Array.isArray(data.contactIds) ? data.contactIds : [],
      receipts: !data.drill && Array.isArray(data.receipts) ? data.receipts.slice(0,5) : [],
      drill: data.drill === true,
      notifyOnArrival: data.notifyOnArrival === true,
      current: data.current || null,
      history: Array.isArray(data.history) ? data.history : [],
      active: row.active !== false && data.active !== false,
      arrived: data.arrived === true,
      arrivalStreak: Number(data.arrivalStreak) || 0,
      stoppedReason: data.stoppedReason || null,
      createdAt: Number(data.createdAt) || Date.now(),
      updatedAt: Number(data.updatedAt) || Date.now(),
      expiresAt: Number(data.expiresAt) || (Date.now() + SHARE_EXPIRY_HOURS * 3600 * 1000),
      endedAt: data.endedAt ? Number(data.endedAt) : null
    };
  },

  // Write-through to Supabase. `force` persists immediately (create/stop/
  // arrival); otherwise it is throttled to SHARE_PERSIST_INTERVAL_MS so a long
  // stream of GPS fixes does not hammer the database. Best-effort: mirror()
  // no-ops without Supabase and surfaces (but does not throw on) failures.
  _persistShareSession(session, force = false) {
    if (!session) return;
    const now = Date.now();
    if (!force && session._lastPersistedAt && (now - session._lastPersistedAt) < SHARE_PERSIST_INTERVAL_MS) {
      return;
    }
    session._lastPersistedAt = now;
    const row = {
      token: session.token,
      owner_id: session.ownerId || null,
      active: session.active !== false,
      drill: session.drill === true,
      data: this._serializeShareSession(session),
      expires_at: new Date(session.expiresAt).toISOString(),
      updated_at: new Date(session.updatedAt || now).toISOString()
    };
    // Serialize fixes and stops per link. A slow earlier fix must never
    // overwrite a confirmed stop. Keep promises out of the stored session.
    const write = queuedWrite(shareWrites, row.token, async () => {
      const result = await mirror('persistShareSession', (s) => s.from('share_sessions').upsert(row));
      if (!result.ok) session._lastPersistedAt = 0;
      return result;
    });
    lastShareWrite.set(session, write);
  },

  async confirmShareWrite(session) {
    const result = await lastShareWrite.get(session);
    return result?.ok === true && (!result.skipped || process.env.NODE_ENV !== 'production');
  },

  // A recipient explicitly acknowledged the message. A tracker page view,
  // preview bot, or WhatsApp window opening is never proof of receipt.
  async acknowledgeShare(token, code) {
    const s = this._expireIfDue(this.getShareSession(token));
    if (!s?.active || s.drill || !s.current || typeof code !== 'string' || !/^[a-f0-9]{48}$/.test(code))
      return 'invalid';
    const receipt = s.receipts?.find(item => item.code === code);
    if (!receipt) return 'invalid';
    if (receiptWrites.has(code)) return receiptWrites.get(code);
    if (receipt.confirmedAt) return 'ok';
    const at = Date.now();
    // Transient promises are kept out of the serialized session.
    const request = (async () => {
      s.receipts = s.receipts.map(r => r === receipt ? {...r,confirmedAt:at} : r);
      this._persistShareSession(s,true);
      if (!await this.confirmShareWrite(s)) {
        s.receipts = s.receipts.map(r => r.code === code ? receipt : r);
        return 'retry';
      }
      return s.active ? 'ok' : 'invalid';
    })();
    receiptWrites.set(code,request);
    try { return await request; } finally { receiptWrites.delete(code); }
  },

  shareReceipts(token, ownerId) {
    const s = this._expireIfDue(this.getShareSession(token));
    if (!s?.active || s.drill || s.ownerId !== ownerId) return null;
    return (s.receipts || []).filter(r=>r.confirmedAt && !receiptWrites.has(r.code))
      .map(({contactId,confirmedAt})=>({contactId,confirmedAt}));
  },

  getShareSession(token) {
    return Object.hasOwn(memoryStore.shareSessions, token) ? memoryStore.shareSessions[token] : null;
  },

  // Expire a session in-place if its time window has passed. Returns the
  // (possibly updated) session, or null if it does not exist.
  _expireIfDue(session) {
    if (!session) return null;
    if (session.active && Date.now() >= session.expiresAt) {
      session.active = false;
      session.stoppedReason = 'expired';
      session.endedAt = Date.now();
      this._persistShareSession(session, true); // make the expiry durable
    }
    return session;
  },

  // Owner-only location update. Returns { ok, status, session, arrived }.
  // status: 'ok' | 'not_found' | 'forbidden' | 'ended'
  updateShareLocation(token, ownerId, { lat, lng, accuracy, address, battery, timestamp } = {}) {
    let session = this._expireIfDue(this.getShareSession(token));
    if (!session) return { ok: false, status: 'not_found' };
    if (session.ownerId && session.ownerId !== ownerId) return { ok: false, status: 'forbidden' };
    if (!session.active) return { ok: false, status: 'ended', session };

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !validCoord(lat,lng) ||
        (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0))) {
      return {ok:false,status:'bad_fix',session};
    }
    // A browser can repeat a cached reading after reconnecting or retrying.
    // Don't count the same measurement twice toward arrival. Older clients
    // without capture time still use server time for compatibility.
    if (accuracy > SHARE_GPS_LIMIT_M || (timestamp != null && !(accuracy > 0))) {
      return {ok:false,status:'bad_fix',session,arrivalStreak:session.arrivalStreak || 0};
    }
    const previousTime = session.current?.measuredAt;
    if (timestamp != null) {
      if (!Number.isFinite(timestamp) || timestamp > Date.now()+10000 ||
          Date.now()-timestamp >= 30000 || timestamp < (session.current?.measuredAt ?? 0)) {
        return {ok:false,status:'bad_fix',session};
      }
      if (timestamp === previousTime && (lat !== session.current.lat || lng !== session.current.lng)) {
        return {ok:false,status:'bad_fix',session};
      }
      if (timestamp === previousTime && session._lastPersistedAt) {
        return {ok:true,status:'ok',session,arrived:false,arrivalStreak:session.arrivalStreak,
          drill:session.drill,notifyOnArrival:session.notifyOnArrival};
      }
    }
    const firstFix = !session.current;
    const repeat = timestamp != null && timestamp === session.current?.measuredAt;
    const fix = {
      lat: Number(lat),
      lng: Number(lng),
      accuracy: accuracy != null ? Number(accuracy) : null,
      address: clampStr(address, 300),
      battery: battery != null ? Number(battery) : null,
      measuredAt:timestamp,
      at: Date.now()
    };
    if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) {
      return { ok: false, status: 'bad_fix', session };
    }
    session.current = fix;
    session.history.push({ lat: fix.lat, lng: fix.lng, at: fix.at });
    if (session.history.length > SHARE_HISTORY_MAX) {
      session.history = session.history.slice(-SHARE_HISTORY_MAX);
    }
    session.updatedAt = fix.at;

    // Reliable arrival detection. Instead of ending the session on a single fix
    // within SHARE_ARRIVAL_KM (which a momentary GPS jump could trigger while the
    // person is still en route), we require SHARE_ARRIVAL_CONFIRMATIONS
    // consecutive accurate fixes inside the radius. Low-accuracy fixes are
    // inconclusive and leave the streak untouched.
    let arrived = false;
    if (session.destination && !repeat) {
      const d = calculateDistanceKm(fix.lat, fix.lng, session.destination.lat, session.destination.lng);
      // Count a reading only if its entire error radius is inside the
      // destination area. A long GPS outage breaks a confirmation sequence.
      const withinRadius = d + fix.accuracy / 1000 <= SHARE_ARRIVAL_KM;
      if (timestamp != null && (previousTime == null || timestamp - previousTime >= 30000)) {
        session.arrivalStreak = 0;
      }
      const accurateEnough = fix.accuracy > 0 && fix.accuracy <= SHARE_ARRIVAL_MAX_ACCURACY_M;

      if (accurateEnough) {
        session.arrivalStreak = withinRadius ? (session.arrivalStreak || 0) + 1 : 0;
      }
      // else: fix too fuzzy to trust → streak unchanged (neither confirm nor reset).

      if ((session.arrivalStreak || 0) >= SHARE_ARRIVAL_CONFIRMATIONS) {
        arrived = true;
        session.arrived = true;
        session.active = false;
        session.stoppedReason = 'arrival';
        session.endedAt = Date.now();
      }
    }
    // Persist: immediately when the session just ended (arrival), otherwise
    // throttled so a steady GPS stream does not write on every fix.
    this._persistShareSession(session, firstFix || !session.active);
    return {
      ok: true,
      status: 'ok',
      session,
      arrived,
      // A safe-arrival notification is only appropriate when the user consented.
      notifyOnArrival: session.notifyOnArrival === true,
      drill: session.drill === true,
      arrivalStreak: session.arrivalStreak || 0,
      confirmationsNeeded: SHARE_ARRIVAL_CONFIRMATIONS
    };
  },

  // Owner-only stop. Returns { ok, status, session }.
  stopShareSession(token, ownerId, reason = 'manual') {
    const session = this.getShareSession(token);
    if (!session) return { ok: false, status: 'not_found' };
    if (session.ownerId && session.ownerId !== ownerId) return { ok: false, status: 'forbidden' };
    session.active = false;
    session.stoppedReason = session.stoppedReason || reason;
    session.endedAt = Date.now();
    session.updatedAt = Date.now();
    this._persistShareSession(session, true); // ensure "stopped" is durable
    return { ok: true, status: 'ok', session };
  },

  // An owner who reloaded the page can still revoke abandoned links.
  // Never send history, contact data, location or receipt codes here.
  openShares(ownerId) {
    return Object.values(memoryStore.shareSessions)
      .filter(s => s.ownerId === ownerId && s.active && s.expiresAt > Date.now())
      .map(({token, createdAt, expiresAt, drill}) => ({token, createdAt, expiresAt, drill}));
  },

  // Recipient-facing view: only what a trusted contact needs to see. Never
  // exposes ownerId, contact ids or full history. Returns a status so the
  // tracker page can show "live" vs "sharing ended".
  getPublicShareView(token) {
    const session = this._expireIfDue(this.getShareSession(token));
    if (!session) return { status: 'not_found' };
    return {
      status: session.active ? 'active' : 'ended',
      stoppedReason: session.stoppedReason,
      ownerName: session.ownerName,
      destination: session.destination,
      current: session.current,
      drill: session.drill === true,   // tracker page shows a clear "Practice" banner
      updatedAt: session.updatedAt,
      expiresAt: session.expiresAt
    };
  },

  // Purge sessions that ended (or last updated) more than SHARE_PURGE_HOURS ago,
  // deleting their location history. Call periodically. Returns count purged.
  purgeOldShareSessions(now = Date.now()) {
    const cutoff = now - SHARE_PURGE_HOURS * 3600 * 1000;
    let purged = 0;
    for (const [token, s] of Object.entries(memoryStore.shareSessions)) {
      this._expireIfDue(s);
      const reference = s.endedAt || s.updatedAt || s.createdAt;
      if (!s.active && reference < cutoff) {
        delete memoryStore.shareSessions[token];
        void queuedWrite(shareWrites, token, () =>
          mirror('purgeShareSession', (sb) => sb.from('share_sessions').delete().eq('token', token)));
        purged++;
      }
    }
    return purged;
  },

  // SOS Events
  async triggerSOS(sosData, userId) {
    const prof = userProfileStore(userId);
    const conts = await this.getContacts(userId);
    const event = {
      id: 'sos-' + crypto.randomUUID(), user_id: userId,
      user_name: prof.full_name || 'SafeHer user',
      timestamp: new Date().toISOString(),
      status: 'ACTIVE',
      // Number of active trusted contacts the user HAS available to share with —
      // this is independent of message delivery.
      trusted_contacts_count: conts.filter(c => c.is_active).length,
      ...sosData
    };
    if (supabase) {
      const { error } = await supabase.from('sos_events').insert(event);
      if (error) throw error;
    }
    // Dashboard counters need only the time, never a name or coordinates.
    memoryStore.sosEvents.unshift({ timestamp: event.timestamp });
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
    const user = userById(userId);
    if (user) {
      const patch = { status };
      // Suspending also invalidates the user's active tokens immediately, so a
      // suspended user is signed out of every current session, not just blocked
      // at the next status check.
      if (status === 'Suspended') {
        patch.token_version = (user.token_version ?? 0) + 1;
      }
      await saveAccountChanges(user, patch);
      // Return a sanitized copy — admins must never receive the password hash.
      return sanitizeUser(user);
    }
    return null;
  },

  async deleteUser(userId) {
    return this.deleteAccount(userId);
  },

  async registerUser({ full_name, email, phone, password, date_of_birth, gender }) {
    const normEmail = (email || '').toLowerCase().trim();
    const existing = userByEmail(normEmail);
    if (existing) {
      throw new Error('An account with this email already exists.');
    }
    // Date of birth and gender are REQUIRED at registration. Validated here so
    // the rule holds for every caller, not just the browser form.
    const dob = normalizeDob(date_of_birth);
    const gen = normalizeGender(gender);
    if (!dob) throw new Error('A valid date of birth is required.');
    if (!gen) throw new Error('Please select your gender.');
    const newUser = {
      id: `user-${crypto.randomUUID()}`,
      full_name,
      email: normEmail,
      phone: phone || '',
      date_of_birth: dob,
      gender: gen,
      role: 'user',
      status: 'Active',
      auth_provider: 'password',
      token_version: 0,
      email_verified: false,
      // Hash the supplied password.
      password_hash: await bcrypt.hash(password || crypto.randomBytes(24).toString('hex'), 10),
      created_at: new Date().toISOString(),
      last_active: new Date().toISOString()
    };
    await persistUserRow(newUser);
    prependUser(newUser);
    return sanitizeUser(newUser);
  },

  // Password sign-in never provisions accounts or accepts a trusted flag.
  async loginUser(email, password) {
    const normEmail = (email || '').toLowerCase().trim();
    const user = userByEmail(normEmail);
    if (!user || !await matchesCurrentPassword(user, password)) {
      throw new Error('Invalid email or password.');
    }

    // A suspended account cannot sign in (checked after the password so the
    // response time does not reveal whether suspension or a bad password failed).
    if ((user.status || 'Active') === 'Suspended') {
      throw Object.assign(new Error('This account has been suspended. Please contact support.'), { code: 'SUSPENDED' });
    }

    user.last_active = new Date().toISOString();
    return { user: sanitizeUser(user) };
  },

  // Only a previously bound Google subject can resume an account.
  // New accounts always get the plain 'user' role (admin is never self-granted).
  async loginWithGoogle({ email, full_name, google_sub }) {
    const normEmail = (email || '').toLowerCase().trim();
    if (!normEmail || typeof google_sub !== 'string' || !google_sub.trim()) throw Error('Incomplete Google identity.');
    let user = userBySubject(google_sub);
    const byEmail = userByEmail(normEmail);
    if (byEmail && byEmail !== user) {
      throw Error('This address already has a SafeHer account. Sign in with the original method or reset your password.');
    }
    if (user && user.email.toLowerCase() !== normEmail) {
      throw Error('The Google address has changed. Sign in with your SafeHer email or reset your password.');
    }
    if (!user) {
      const rawName = (full_name && full_name.trim()) || normEmail.split('@')[0] || 'User';
      user = {
        id: `user-${crypto.randomUUID()}`,
        full_name: rawName,
        email: normEmail,
        phone: '',
        role: 'user',
        status: 'Active',
        auth_provider: 'google',
        google_sub: google_sub || null,
        token_version: 0,
        email_verified: true, // Google has already verified the address
        // Google accounts have no local password; store a random hash so the
        // password-login path can never match.
        password_hash: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10),
        created_at: new Date().toISOString(),
        last_active: new Date().toISOString()
      };
      await persistUserRow(user);
      prependUser(user);
    }

    if ((user.status || 'Active') === 'Suspended') {
      throw Object.assign(new Error('This account has been suspended. Please contact support.'), { code: 'SUSPENDED' });
    }

    // Google's verified address and subject already matched this exact account.
    // Older Google accounts may predate the email_verified column.
    if (user.email_verified !== true) await saveAccountChanges(user, { email_verified: true });
    user.last_active = new Date().toISOString();
    return { user: sanitizeUser(user) };
  },

  // Raw account record (incl. status + token_version) for the auth middleware.
  // Returns undefined when no such user is loaded. Synchronous by design so the
  // middleware stays synchronous.
  getAuthUser(userId) {
    return userById(userId);
  },

  // Invalidate every previously-issued token for a user by advancing their
  // token version (used after a password change/reset or "sign out everywhere").
  async bumpTokenVersion(userId) {
    const user = userById(userId);
    if (!user) return { ok: false, status: 'not_found' };
    await saveAccountChanges(user, { token_version: (user.token_version ?? 0) + 1 });
    return { ok: true, token_version: user.token_version, user: sanitizeUser(user) };
  },

  // Change a password for an authenticated user. Verifies the current password,
  // sets the new hash, and bumps the token version so other sessions sign out.
  // The caller (route) enforces the password-strength policy.
  async changePassword(userId, currentPassword, newPasswordHash) {
    const user = userById(userId);
    if (!user) return { ok: false, status: 'not_found' };
    const ok = await matchesCurrentPassword(user, currentPassword);
    if (!ok) return { ok: false, status: 'bad_current' };
    await saveAccountChanges(user, {
      password_hash: newPasswordHash, token_version: (user.token_version ?? 0) + 1
    });
    return { ok: true, user: sanitizeUser(user), token_version: user.token_version };
  },

  // Complete the core profile (used especially by Google accounts, which arrive
  // without a date of birth or gender). Validates the same way as registration.
  async completeProfile(userId, { phone, date_of_birth, gender } = {}) {
    const user = userById(userId);
    if (!user) return { ok: false, status: 'not_found' };
    const dob = normalizeDob(date_of_birth);
    const gen = normalizeGender(gender);
    if (!dob) return { ok: false, status: 'bad_dob', error: 'A valid date of birth is required.' };
    if (!gen) return { ok: false, status: 'bad_gender', error: 'Please select your gender.' };
    const mobile = typeof phone === 'string' && phone.trim() ? phone.trim() : user.phone;
    if (supabase && mobile) {
      const { error } = await supabase.from('profiles').update({ phone: mobile }).eq('id', user.id);
      if (error) throw new Error('Profile could not be updated.');
    }
    await saveAccountChanges(user, {
      date_of_birth: dob, gender: gen, phone: mobile, last_active: new Date().toISOString()
    });
    // Keep the profile record in step where one exists.
    if (memoryStore.profilesByUser[userId]) {
      memoryStore.profilesByUser[userId] = {
        ...memoryStore.profilesByUser[userId],
        phone: user.phone, date_of_birth: dob, gender: gen
      };
    }
    return { ok: true, user: sanitizeUser(user) };
  },

  // --- Short-lived, single-use auth tokens (reset / verify / email-change) ---

  _hashToken(raw) {
    return crypto.createHash('sha256').update(String(raw)).digest('hex');
  },

  // Issue a token: returns the RAW token (goes only into the email link) and
  // stores only its hash with a type, subject and expiry.
  async _issueAuthToken({ type, userId, email, ttlMs }) {
    const raw = crypto.randomBytes(32).toString('hex');
    const hash = this._hashToken(raw);
    const version = this.getAuthUser(userId)?.token_version ?? 0;
    if (supabase) {
      const { error } = await supabase.from('account_links').upsert({
        user_id: userId, purpose: type, email, digest: hash, version,
        expires_at: new Date(Date.now() + ttlMs).toISOString()
      }, { onConflict: 'user_id,purpose' });
      if (error) throw Error('Account link unavailable.');
      return raw;
    }
    // Invalidate any earlier token of the same type for this user.
    for (const [h, rec] of Object.entries(memoryStore.authTokens)) {
      if (rec.type === type && rec.userId === userId) delete memoryStore.authTokens[h];
    }
    memoryStore.authTokens[hash] = { type, userId, version, email: email || null, expiresAt: Date.now() + ttlMs };
    return raw;
  },

  // Validate and CONSUME a token (single use). Returns the record or null.
  async _consumeAuthToken(raw, type) {
    if (!raw) return null;
    const hash = this._hashToken(raw);
    if (supabase) {
      // DELETE ... RETURNING is atomic even across overlapping server instances.
      const {data, error} = await supabase.from('account_links').delete()
        .eq('digest', hash).eq('purpose', type).select('user_id,email,version,expires_at').maybeSingle();
      if (error) throw Error('Account link unavailable.');
      if (!data || Date.parse(data.expires_at) <= Date.now() ||
          data.version !== (this.getAuthUser(data.user_id)?.token_version ?? 0)) return null;
      return {userId: data.user_id, type, email: data.email};
    }
    const rec = memoryStore.authTokens[hash];
    if (!rec || rec.type !== type) return null;
    delete memoryStore.authTokens[hash]; // single use — remove whether or not valid
    if (rec.version !== (this.getAuthUser(rec.userId)?.token_version ?? 0) || Date.now() >= rec.expiresAt) return null;
    return rec;
  },

  // Forgot password: issue a reset token for a REAL account (returns the raw
  // token + email so the route can send the link). Returns null when no account
  // exists — the route still responds uniformly, never revealing which.
  async createPasswordResetToken(email) {
    const normEmail = (email || '').toLowerCase().trim();
    const user = userByEmail(normEmail);
    if (!user || user.status === 'Suspended') return null;
    // A provisioned role with no login identity must be enrolled by its owner.
    if (process.env.NODE_ENV === 'production' && user.role !== 'user' &&
        !user.password_hash && !user.google_sub) return null;
    const ttlMs = Number(process.env.RESET_TOKEN_TTL_MS || 30 * 60 * 1000); // 30 min
    const token = await this._issueAuthToken({ type: 'reset', userId: user.id, email: user.email, ttlMs });
    return { token, email: user.email };
  },

  // Reset the password given a valid token. Bumps token_version so every prior
  // session is signed out. The route enforces the password policy.
  async resetPassword(rawToken, newPasswordHash) {
    const rec = await this._consumeAuthToken(rawToken, 'reset');
    if (!rec) return { ok: false, status: 'invalid' };
    const user = userById(rec.userId);
    if (!user) return { ok: false, status: 'invalid' };
    if (process.env.NODE_ENV === 'production' && user.role !== 'user' &&
        !user.password_hash && !user.google_sub) return { ok:false, status:'invalid' };
    if (rec.email !== user.email || user.status === 'Suspended') return {ok:false, status:'invalid'};
    // A single-use reset link proves access to this same mailbox.
    await saveAccountChanges(user, {
      email_verified: true, password_hash: newPasswordHash, token_version: (user.token_version ?? 0) + 1
    });
    return { ok: true, user: sanitizeUser(user) };
  },

  // Email verification: issue a token for the user's current address.
  async createEmailVerifyToken(userId) {
    const user = userById(userId);
    if (!user) return null;
    const ttlMs = Number(process.env.VERIFY_TOKEN_TTL_MS || 24 * 60 * 60 * 1000); // 24h
    const token = await this._issueAuthToken({ type: 'verify', userId: user.id, email: user.email, ttlMs });
    return { token, email: user.email };
  },

  async verifyEmailToken(rawToken) {
    const rec = await this._consumeAuthToken(rawToken, 'verify');
    if (!rec) return { ok: false, status: 'invalid' };
    const user = userById(rec.userId);
    if (!user) return { ok: false, status: 'invalid' };
    // Only verify if the address still matches the one the token was issued for.
    if (rec.email && user.email.toLowerCase() !== rec.email.toLowerCase()) {
      return { ok: false, status: 'stale' };
    }
    await saveAccountChanges(user, { email_verified: true });
    return { ok: true, user: sanitizeUser(user) };
  },

  // Email change (4.5): issue a token bound to the NEW address; the link is sent
  // there, so only someone who controls the new inbox can confirm the change.
  async createEmailChangeToken(userId, newEmail) {
    const user = userById(userId);
    if (!user) return { ok: false, status: 'not_found' };
    const normNew = (newEmail || '').toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normNew)) return { ok: false, status: 'bad_email' };
    if (normNew === user.email.toLowerCase()) return { ok: false, status: 'same_email' };
    if (memoryStore.users.some(u => u.id !== userId && u.email.toLowerCase() === normNew)) {
      return { ok: false, status: 'taken' };
    }
    const ttlMs = Number(process.env.EMAIL_CHANGE_TTL_MS || 30 * 60 * 1000);
    const token = await this._issueAuthToken({ type: 'email_change', userId, email: normNew, ttlMs });
    return { ok: true, token, email: normNew };
  },

  // Confirm an email change: apply the new address, mark it verified, and bump
  // token_version (the login identity changed, so re-authenticate elsewhere).
  async confirmEmailChange(rawToken) {
    const rec = await this._consumeAuthToken(rawToken, 'email_change');
    if (!rec) return { ok: false, status: 'invalid' };
    const user = userById(rec.userId);
    if (!user) return { ok: false, status: 'invalid' };
    const normNew = (rec.email || '').toLowerCase();
    // Guard again at confirm time in case the address was taken meanwhile.
    if (memoryStore.users.some(u => u.id !== user.id && u.email.toLowerCase() === normNew)) {
      return { ok: false, status: 'taken' };
    }
    await saveAccountChanges(user, {
      email: normNew, email_verified: true, google_sub: null, auth_provider: 'password', token_version: (user.token_version ?? 0) + 1
    });
    if (memoryStore.profilesByUser[user.id]) memoryStore.profilesByUser[user.id].email = normNew;
    return { ok: true, user: sanitizeUser(user) };
  },

  async forgotPassword(email) {
    // Retained for backward compatibility; the route now uses
    // createPasswordResetToken + the mailer. Uniform, non-enumerating response.
    return {
      success: true,
      message: 'If an account exists for that address, password reset instructions have been sent.'
    };
  },

  // --- Phase 5: saved routes & personalization ------------------------------
  // Every method is scoped to the caller's own userId (the route passes
  // req.user.sub), so one user can never read or change another's data.

  // Lazily create and return the mutable in-memory document for a user.
  _getPersonalization(userId) {
    if (!userId) throw new Error('Missing personalization owner.');
    if (!memoryStore.personalizationByUser[userId]) {
      memoryStore.personalizationByUser[userId] = defaultPersonalization();
    }
    return memoryStore.personalizationByUser[userId];
  },

  // Routes, favourites and settings share a single JSON document. Serialize
  // each owner's updates and expose a new snapshot only after the write succeeds.
  _editPersonalization(userId, edit) {
    return queuedWrite(tripWrites, userId, async () => {
      const unavailable = { ok: false, status: 'unavailable' };
      let draft;
      if (supabase) {
        // Startup hydration may still be running. Never overwrite earlier trips
        // with a new, empty document if we cannot read the current one.
        try {
          const { data, error } = await supabase.from('user_personalization')
            .select('data').eq('user_id', userId).maybeSingle();
          if (error) return unavailable;
          draft = mergePersonalization(data?.data);
        } catch { return unavailable; }
      } else {
        if (process.env.NODE_ENV === 'production') return unavailable;
        draft = structuredClone(this._getPersonalization(userId));
      }
      const result = edit(draft);
      if (!result.ok) return result;
      if (!result.skipped && supabase) {
        const saved = await mirror('personalization', (s) => s.from('user_personalization')
          .upsert({ user_id: userId, data: draft, updated_at: new Date().toISOString() },
            { onConflict: 'user_id' }));
        if (!saved.ok) return unavailable;
      }
      memoryStore.personalizationByUser[userId] = draft;
      return result;
    });
  },

  // Read the full personalization document (used by the UI to hydrate once).
  getPersonalization(userId) {
    return this._getPersonalization(userId);
  },

  // Saved routes ---------------------------------------------------------------
  getSavedRoutes(userId) {
    return this._getPersonalization(userId).savedRoutes;
  },
  addSavedRoute(userId, { label, origin, destination, mode, requestId } = {}) {
    return this._editPersonalization(userId, p => {
      const o = normalizePlace(origin, { requireCoord: true });
      const d = normalizePlace(destination, { requireCoord: true });
      if (!o || !d) return { ok: false, status: 'bad_endpoints' };
      const id = tripItemId('route', requestId);
      const existing = p.savedRoutes.find(route => route.id === id);
      if (existing) return { ok: true, skipped: true, route: existing };
      const row = {
        id,
        label: clampStr(label, 120) || `${o.label || 'Start'} → ${d.label || 'Destination'}`,
        origin: o,
        destination: d,
        mode: ['car', 'two_wheeler', 'walk'].includes(mode) ? mode : 'car',
        created_at: new Date().toISOString()
      };
      p.savedRoutes.unshift(row);
      if (p.savedRoutes.length > SAVED_ROUTES_MAX) p.savedRoutes.length = SAVED_ROUTES_MAX;
      return { ok: true, route: row };
    });
  },
  deleteSavedRoute(userId, id) {
    return this._editPersonalization(userId, p => {
      const before = p.savedRoutes.length;
      p.savedRoutes = p.savedRoutes.filter(r => r.id !== id);
      if (p.savedRoutes.length === before) return { ok: false, status: 'not_found' };
      return { ok: true };
    });
  },

  // Favourite destinations -----------------------------------------------------
  getFavoritePlaces(userId) {
    return this._getPersonalization(userId).favoritePlaces;
  },
  addFavoritePlace(userId, place = {}) {
    return this._editPersonalization(userId, p => {
      const norm = normalizePlace(place, { requireCoord: true });
      if (!norm) return { ok: false, status: 'bad_place' };
      const id = tripItemId('fav', place.requestId);
      const existing = p.favoritePlaces.find(item => item.id === id);
      if (existing) return { ok: true, skipped: true, place: existing };
      const row = { id, ...norm, created_at: new Date().toISOString() };
      p.favoritePlaces.unshift(row);
      if (p.favoritePlaces.length > FAVORITE_PLACES_MAX) p.favoritePlaces.length = FAVORITE_PLACES_MAX;
      return { ok: true, place: row };
    });
  },
  deleteFavoritePlace(userId, id) {
    return this._editPersonalization(userId, p => {
      const before = p.favoritePlaces.length;
      p.favoritePlaces = p.favoritePlaces.filter(f => f.id !== id);
      if (p.favoritePlaces.length === before) return { ok: false, status: 'not_found' };
      return { ok: true };
    });
  },

  // Recent searches ------------------------------------------------------------
  getRecentSearches(userId) {
    return this._getPersonalization(userId).recentSearches;
  },
  // Respects the saveRecentSearches privacy toggle: when off, nothing is stored.
  addRecentSearch(userId, { query, lat, lng } = {}) {
    return this._editPersonalization(userId, p => {
      if (!p.preferences.privacy.saveRecentSearches) return { ok: true, skipped: true };
      const q = clampStr(query, 200);
      if (!q) return { ok: false, status: 'empty' };
      // De-dupe (case-insensitive) so a repeated search moves to the top.
      p.recentSearches = p.recentSearches.filter(s => (s.query || '').toLowerCase() !== q.toLowerCase());
      const coord = validCoord(lat, lng);
      p.recentSearches.unshift({ query: q, ...(coord || { lat: null, lng: null }), searched_at: new Date().toISOString() });
      if (p.recentSearches.length > RECENT_SEARCHES_MAX) p.recentSearches.length = RECENT_SEARCHES_MAX;
      return { ok: true };
    });
  },
  clearRecentSearches(userId) {
    return this._editPersonalization(userId, p => {
      p.recentSearches = [];
      return { ok: true };
    });
  },

  // Home / Work addresses ------------------------------------------------------
  getPlaces(userId) {
    return this._getPersonalization(userId).places;
  },
  setPlace(userId, kind, place = {}) {
    return this._editPersonalization(userId, p => {
      if (kind !== 'home' && kind !== 'work') return { ok: false, status: 'bad_kind' };
      const norm = normalizePlace(place, { requireCoord: true });
      if (!norm) return { ok: false, status: 'bad_place' };
      p.places[kind] = { ...norm, updated_at: new Date().toISOString() };
      return { ok: true, place: p.places[kind] };
    });
  },
  deletePlace(userId, kind) {
    return this._editPersonalization(userId, p => {
      if (kind !== 'home' && kind !== 'work') return { ok: false, status: 'bad_kind' };
      p.places[kind] = null;
      return { ok: true };
    });
  },

  // Journey history ------------------------------------------------------------
  getJourneyHistory(userId) {
    return this._getPersonalization(userId).journeyHistory;
  },
  // Respects the saveJourneyHistory privacy toggle: when off, nothing is stored.
  addJourneyHistory(userId, { origin, destination, mode, distance_km, started_at, ended_at } = {}) {
    return this._editPersonalization(userId, p => {
      if (!p.preferences.privacy.saveJourneyHistory) return { ok: true, skipped: true };
      const o = normalizePlace(origin, { requireCoord: false });
      const d = normalizePlace(destination, { requireCoord: false });
      if (!o || !d) return { ok: false, status: 'bad_endpoints' };
      const dist = Number(distance_km);
      const row = {
        id: 'journey-' + crypto.randomUUID(),
        origin: o,
        destination: d,
        mode: ['car', 'two_wheeler', 'walk'].includes(mode) ? mode : 'car',
        distance_km: Number.isFinite(dist) && dist >= 0 ? dist : null,
        started_at: clampStr(started_at, 40) || null,
        ended_at: clampStr(ended_at, 40) || new Date().toISOString()
      };
      p.journeyHistory.unshift(row);
      if (p.journeyHistory.length > JOURNEY_HISTORY_MAX) p.journeyHistory.length = JOURNEY_HISTORY_MAX;
      return { ok: true, journey: row };
    });
  },
  deleteJourneyEntry(userId, id) {
    return this._editPersonalization(userId, p => {
      const before = p.journeyHistory.length;
      p.journeyHistory = p.journeyHistory.filter(j => j.id !== id);
      if (p.journeyHistory.length === before) return { ok: false, status: 'not_found' };
      return { ok: true };
    });
  },
  clearJourneyHistory(userId) {
    return this._editPersonalization(userId, p => {
      p.journeyHistory = [];
      return { ok: true };
    });
  },

  // Preferences ----------------------------------------------------------------
  getPreferences(userId) {
    return this._getPersonalization(userId).preferences;
  },
  // Shallow-merge a patch into one preference group, only accepting known keys
  // with the correct primitive type so the shape can't be polluted.
  _patchPrefGroup(group, patch, booleanKeys, extra = () => {}) {
    if (!patch || typeof patch !== 'object') return;
    for (const key of booleanKeys) {
      if (typeof patch[key] === 'boolean') group[key] = patch[key];
    }
    extra(group, patch);
  },
  updateNotificationPrefs(userId, patch) {
    return this._editPersonalization(userId, p => {
      this._patchPrefGroup(p.preferences.notifications, patch,
        ['safeArrival', 'checkInReminders', 'announcements', 'routeDeviation']);
      return { ok: true, preferences: p.preferences.notifications };
    });
  },
  updateEmergencyContactPrefs(userId, patch) {
    return this._editPersonalization(userId, p => {
      this._patchPrefGroup(p.preferences.emergencyContacts, patch,
        ['autoNotifyOnSos', 'notifyOnSafeArrival'],
        (group, pch) => {
          if (Array.isArray(pch.priorityOrder)) {
            group.priorityOrder = pch.priorityOrder.map(v => clampStr(v, 80)).filter(Boolean).slice(0, MAX_TRUSTED_CONTACTS);
          }
        });
      return { ok: true, preferences: p.preferences.emergencyContacts };
    });
  },
  updatePrivacyPrefs(userId, patch) {
    return this._editPersonalization(userId, p => {
      const privacy = p.preferences.privacy;
      const wasJourney = privacy.saveJourneyHistory;
      const wasSearches = privacy.saveRecentSearches;
      this._patchPrefGroup(privacy, patch,
        ['saveJourneyHistory', 'saveRecentSearches', 'shareLocationHistory']);
      // Turning a store OFF also clears what was already kept, so the toggle is a
      // genuine privacy control rather than a view filter.
      if (wasJourney && !privacy.saveJourneyHistory) p.journeyHistory = [];
      if (wasSearches && !privacy.saveRecentSearches) p.recentSearches = [];
      return { ok: true, preferences: privacy };
    });
  },

  async deleteAccount(userId) {
    if (!userId) throw Error('Account required.');
    if (supabase) {
      await Promise.allSettled([tripWrites.get(userId), contactWrites.get(userId),
        ...Object.values(memoryStore.shareSessions).filter(s => s.ownerId === userId)
          .map(s => shareWrites.get(s.token))]);
      const { data, error } = await supabase.rpc('safeher_delete_account', {owner_key: userId});
      if (error || data !== true) throw Error('Could not confirm account deletion.');
    } else if (process.env.NODE_ENV === 'production') throw Error('Account storage unavailable.');
    for (const [hash, r] of Object.entries(memoryStore.authTokens)) {
      if (r.userId === userId) delete memoryStore.authTokens[hash];
    }
    memoryStore.users = memoryStore.users.filter(u => u.id !== userId);
    rebuildUserIndex(); // user removed — drop its id/email entries
    if (userId) {
      delete memoryStore.contactsByUser[userId];
      delete memoryStore.profilesByUser[userId];
      if (memoryStore.notificationsByUser) delete memoryStore.notificationsByUser[userId];
      if (memoryStore.personalizationByUser) delete memoryStore.personalizationByUser[userId];
      // End and drop any live-share sessions this user owns.
      for (const [token, s] of Object.entries(memoryStore.shareSessions || {})) {
        if (s.ownerId === userId) {
          delete memoryStore.shareSessions[token];
        }
      }
    }
    // Supabase deletes dependants atomically via the account RPC. Never
    // issue extra writes to optional messaging tables after committing it.
    if (!supabase) (await import('./messaging/store.js')).purgeUser(userId);
    return { success: true };
  },

  // Facility Management
  async addFacility(facilityData) {
    const newFacility = {
      distance_km: null, is_open_24_7: null, rating: null,
      ...facilityData,
      id: 'fac-' + crypto.randomUUID(),
      created_at: new Date().toISOString()
    };
    // Commit to the admin list only after the database acknowledges this ID.
    // A rejected or unconfirmed write must never appear, even during the request.
    const result = await mirror('addFacility', s => s.from('nearby_facilities').insert(newFacility).select('id').single());
    if (!confirmedRow(result,newFacility.id)) throw Error('Facility save was not confirmed.');
    memoryStore.facilities.unshift(newFacility);
    return newFacility;
  },

  async deleteFacility(id) {
    const result = await mirror('deleteFacility', s => s.from('nearby_facilities').delete().eq('id',id).select('id').single());
    if (!confirmedRow(result,id)) throw Error('Facility removal was not confirmed.');
    memoryStore.facilities = memoryStore.facilities.filter(f => f.id !== id);
    return { success: true };
  },

  // Activity Logs
  // Real database health probe. Actually round-trips to Supabase (a cheap
  // head/count on `users`) rather than reporting a hard-coded status, so the
  // admin dashboard reflects the DATABASE'S true reachability. Returns an honest
  // shape for every case: not configured, reachable, or a real error.
  async checkDatabaseHealth() {
    if (!supabase) {
      return { configured: false, reachable: false, engine: 'In-memory store', detail: 'No Supabase configured (in-memory only).' };
    }
    const started = Date.now();
    try {
      const { error } = await supabase.from('users').select('id', { head: true, count: 'exact' });
      const latency_ms = Date.now() - started;
      if (error) {
        return { configured: true, reachable: false, engine: 'Supabase PostgreSQL', latency_ms, detail: error.message || 'Database query failed.' };
      }
      return { configured: true, reachable: true, engine: 'Supabase PostgreSQL', latency_ms, detail: 'OK' };
    } catch (e) {
      return { configured: true, reachable: false, engine: 'Supabase PostgreSQL', latency_ms: Date.now() - started, detail: e.message || 'Database unreachable.' };
    }
  },

  async getActivityLogs() {
    return adminHistory('activity_logs','activityLogs');
  },

  async addActivityLog(log) {
    const newLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      level: 'INFO',
      ...log
    };
    memoryStore.activityLogs.unshift(newLog);
    if (memoryStore.activityLogs.length > LOG_MEMORY_MAX) memoryStore.activityLogs.length = LOG_MEMORY_MAX;
    await mirror('addActivityLog', (s) => s.from('activity_logs').insert(newLog));
    return newLog;
  },

  // Audit Logs
  async getAuditLogs() {
    return adminHistory('audit_logs','auditLogs');
  },

  async addAuditLog(entry) {
    const newAudit = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry
    };
    memoryStore.auditLogs.unshift(newAudit);
    if (memoryStore.auditLogs.length > LOG_MEMORY_MAX) memoryStore.auditLogs.length = LOG_MEMORY_MAX;
    await mirror('addAuditLog', (s) => s.from('audit_logs').insert(newAudit));
    return newAudit;
  },

  // -------------------------------------------------------------------------
  // Role management (super-admin only; the route enforces the caller's role).
  // -------------------------------------------------------------------------
  // Allowed role changes are strictly {user <-> admin}. 'super_admin' can never
  // be granted or revoked through the API (seed-only), and a super_admin target
  // can never be modified, so this endpoint can't escalate to or strip the
  // highest privilege.
  async updateUserRole(targetId, newRole, actor = {}) {
    const ALLOWED = ['user', 'admin'];
    if (!ALLOWED.includes(newRole)) {
      return { ok: false, status: 'bad_role', error: "Role must be 'user' or 'admin'." };
    }
    const user = userById(targetId);
    if (!user) return { ok: false, status: 'not_found', error: 'User not found.' };
    if (user.role === 'super_admin') {
      return { ok: false, status: 'forbidden', error: 'A super admin account cannot be changed here.' };
    }
    if (actor.id && actor.id === targetId) {
      return { ok: false, status: 'forbidden', error: 'You cannot change your own role.' };
    }
    await saveAccountChanges(user, { role: newRole, token_version: (user.token_version ?? 0) + 1 });
    return { ok: true, status: 'ok', user: sanitizeUser(user) };
  },

  // -------------------------------------------------------------------------
  // Announcements. Creating/editing produces a DRAFT and notifies nobody.
  // Publishing is the ONLY action that fans out notifications to users.
  // -------------------------------------------------------------------------
  async listAnnouncements() {
    return [...memoryStore.announcements].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  },

  // Published-only, for the user-facing feed.
  async listPublishedAnnouncements() {
    return memoryStore.announcements
      .filter(a => a.status === 'published')
      .sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
  },

  async createAnnouncement({ title, body, severity }, actor = {}) {
    const t = (title || '').toString().trim();
    const b = (body || '').toString().trim();
    if (!t || !b) return { ok: false, status: 'bad_input', error: 'Title and body are required.' };
    const sev = ['info', 'warning', 'critical'].includes(severity) ? severity : 'info';
    const ann = {
      id: 'ann-' + crypto.randomUUID(),
      title: t.slice(0, 160),
      body: b.slice(0, 4000),
      severity: sev,
      status: 'draft',
      createdBy: { id: actor.id || null, name: actor.name || actor.email || 'Admin' },
      createdAt: Date.now(),
      updatedAt: Date.now(),
      publishedAt: null
    };
    const result = await mirror('createAnnouncement', s =>
      s.from('announcements').insert(serializeAnnouncement(ann)).select('id').single());
    if (!confirmedRow(result,ann.id)) return unconfirmedAnnouncement();
    memoryStore.announcements.unshift(ann);
    return { ok: true, status: 'ok', announcement: ann };
  },

  // All actions on a given draft share a queue. Keep unconfirmed changes
  // outside the live list so concurrent reads cannot see a rejected publish.
  async updateAnnouncement(id, { title, body, severity }) {
    return queuedWrite(announcementWrites,id,async () => {
      const current = memoryStore.announcements.find(a => a.id === id);
      if (!current) return missingAnnouncement();
      const next = {...current, updatedAt:Date.now()};
      if (title != null) next.title = String(title).trim().slice(0,160) || current.title;
      if (body != null) next.body = String(body).trim().slice(0,4000) || current.body;
      if (['info','warning','critical'].includes(severity)) next.severity = severity;
      const result = await mirror('updateAnnouncement', s =>
        s.from('announcements').update({title:next.title,body:next.body,severity:next.severity,
          updated_at:toIso(next.updatedAt)}).eq('id',id).select('id').single());
      if (!confirmedRow(result,id)) return unconfirmedAnnouncement();
      Object.assign(current,next);
      return { ok:true, status:'ok', announcement:current };
    });
  },

  async deleteAnnouncement(id) {
    return queuedWrite(announcementWrites,id,async () => {
      if (!memoryStore.announcements.some(a=>a.id===id)) return missingAnnouncement();
      const result = await mirror('deleteAnnouncement', s =>
        s.from('announcements').delete().eq('id',id).select('id').single());
      if (!confirmedRow(result,id)) return unconfirmedAnnouncement();
      memoryStore.announcements = memoryStore.announcements.filter(a => a.id !== id);
      return { ok:true, status:'ok' };
    });
  },

  async publishAnnouncement(id) {
    return queuedWrite(announcementWrites,id,async () => {
      const ann = memoryStore.announcements.find(a=>a.id===id);
      if (!ann) return missingAnnouncement();
      if (ann.status === 'published') {
        return { ok:true, status:'already_published', announcement:ann, notified:0 };
      }
      const now = Date.now();
      // The draft predicate also prevents a second server from publishing
      // the same row and creating duplicate inbox items.
      const result = await mirror('publishAnnouncement', s =>
        s.from('announcements').update({status:'published',published_at:toIso(now),updated_at:toIso(now)})
          .eq('id',id).eq('status','draft').select('id').single());
      if (!confirmedRow(result,id)) return unconfirmedAnnouncement();
      Object.assign(ann,{status:'published',publishedAt:now,updatedAt:now});

      const items = memoryStore.users.map(user=>({
        id:'ntf-'+crypto.randomUUID(), userId:user.id, announcementId:id, title:ann.title,
        body:ann.body, severity:ann.severity, createdAt:now, read:false
      }));
      if (items.length) {
        const saved = await mirror('publishAnnouncement:notifications', s =>
          s.from('notifications').insert(items.map(serializeNotification)).select('id'));
        const ids = new Set(Array.isArray(saved.data) ? saved.data.map(row=>row.id) : []);
        const confirmed = saved.skipped ? process.env.NODE_ENV !== 'production'
          : saved.ok && items.every(item=>ids.has(item.id));
        if (!confirmed) {
          return {ok:true,status:'ok',announcement:ann,notificationsConfirmed:false,notified:0};
        }
        for (const item of items) {
          (memoryStore.notificationsByUser[item.userId] ??= []).unshift(item);
        }
      }
      return {ok:true,status:'ok',announcement:ann,notificationsConfirmed:true,notified:items.length};
    });
  },

  // -------------------------------------------------------------------------
  // Per-user notifications (the user-facing side of published announcements).
  // -------------------------------------------------------------------------
  async getNotifications(userId) {
    const list = memoryStore.notificationsByUser[userId] || [];
    return {
      notifications: [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
      unread: list.filter(n => !n.read).length
    };
  },

  async markNotificationRead(userId, notifId) {
    const list = memoryStore.notificationsByUser[userId] || [];
    const n = list.find(x => x.id === notifId);
    if (n) n.read = true;
    if (n) await mirror('markNotificationRead', (s) => s.from('notifications').update({ read: true }).eq('id', notifId).eq('user_id', userId));
    return { ok: !!n };
  },

  async markAllNotificationsRead(userId) {
    const list = memoryStore.notificationsByUser[userId] || [];
    list.forEach(n => { n.read = true; });
    await mirror('markAllNotificationsRead', (s) => s.from('notifications').update({ read: true }).eq('user_id', userId));
    return { ok: true, count: list.length };
  }
};

// ---------------------------------------------------------------------------
// Serializers for the optional Supabase mirror. The in-memory objects use
// camelCase + epoch-millis timestamps; the SQL tables use snake_case + ISO
// timestamps. These map between the two so the mirror writes clean rows
// without changing the in-memory shape the app and tests rely on.
// ---------------------------------------------------------------------------
function toIso(ms) {
  return typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function serializeAnnouncement(a) {
  return {
    id: a.id,
    title: a.title,
    body: a.body,
    severity: a.severity,
    status: a.status,
    created_by_id: a.createdBy?.id || null,
    created_by_name: a.createdBy?.name || null,
    created_at: toIso(a.createdAt),
    updated_at: toIso(a.updatedAt),
    published_at: toIso(a.publishedAt)
  };
}

function serializeNotification(n) {
  return {
    id: n.id,
    user_id: n.userId,
    announcement_id: n.announcementId,
    title: n.title,
    body: n.body,
    severity: n.severity,
    created_at: toIso(n.createdAt),
    read: !!n.read
  };
}

// ISO string -> epoch millis (the in-memory shape). Null-safe.
function toMs(iso) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
}

function deserializeAnnouncement(row) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    severity: row.severity || 'info',
    status: row.status || 'draft',
    createdBy: { id: row.created_by_id || null, name: row.created_by_name || 'Admin' },
    createdAt: toMs(row.created_at) || Date.now(),
    updatedAt: toMs(row.updated_at) || toMs(row.created_at) || Date.now(),
    publishedAt: toMs(row.published_at)
  };
}

function deserializeNotification(row) {
  return {
    id: row.id,
    userId: row.user_id,
    announcementId: row.announcement_id || null,
    title: row.title,
    body: row.body,
    severity: row.severity || 'info',
    createdAt: toMs(row.created_at) || Date.now(),
    read: !!row.read
  };
}

// ---------------------------------------------------------------------------
// Reads are independent. Wait for a complete set of critical tables before
// publishing anything so a failed boot followed by retry cannot resurrect a
// stopped share. Each page has a deadline and a stable sort key.
async function loadPages(table, key, filter = q => q, columns = '*') {
  const rows = [];
  while (true) {
    const {data,error} = await filter(supabase.from(table).select(columns))
      .order(key).range(rows.length,rows.length + 499).abortSignal(AbortSignal.timeout(12000));
    if (error || !Array.isArray(data)) throw Error('Invalid page');
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

async function readTable(table, query) {
  try {
    const { data, error } = await query.abortSignal(AbortSignal.timeout(12000));
    if (!error && Array.isArray(data)) return data;
  } catch { /* omit database details */ }
  console.warn('[DB Hydrate] Optional table unavailable:', table);
  return null;
}

// Admin-only history should not delay public navigation or account recovery.
// Load once per table and process. Preserve writes made before or during
// the first read, including entries already present in the DB snapshot.
const historyReads = new Map();
async function adminHistory(table, field) {
  if (!supabase) return memoryStore[field];
  if (!historyReads.has(table)) {
    const pending = readTable(table, supabase.from(table).select('*')
      .order('timestamp', {ascending:false}).limit(LOG_MEMORY_MAX)).then(rows => {
        if (!rows) throw Error('History temporarily unavailable. Try again.');
        const local = memoryStore[field];
        const ids = new Set(local.map(row => row.id));
        memoryStore[field] = local.concat(rows.filter(row => !ids.has(row.id))).slice(0,LOG_MEMORY_MAX);
      }).catch(error => {
        historyReads.delete(table);
        throw error;
      });
    historyReads.set(table,pending);
  }
  await historyReads.get(table);
  return memoryStore[field];
}

export async function hydrateFromSupabase() {
  if (!supabase) return { hydrated: false, reason: 'no_supabase' };
  const summary = { hydrated: true };
  const [users, shares, preferences, notifications, announcements, facilities] =
    await Promise.all([
      loadPages('users','id'),
      loadPages('share_sessions','token', q => q.eq('active',true).gt('expires_at',new Date().toISOString())),
      loadPages('user_personalization','user_id',undefined,'user_id,data'),
      loadPages('notifications','id').catch(() => null),
      readTable('announcements',supabase.from('announcements').select('*')),
      readTable('nearby_facilities',supabase.from('nearby_facilities').select('*'))
    ]);

  const restored = {};
  for (const row of shares) {
    const session = db._deserializeShareRow(row);
    if (session?.active && Date.now() < session.expiresAt) restored[session.token] = session;
  }
  const personalized = {};
  for (const row of preferences) {
    if (row?.user_id) personalized[row.user_id] = mergePersonalization(row.data);
  }

  // Keep test fixtures out of the production snapshot.
  if (process.env.NODE_ENV === 'production') {
    memoryStore.users = users;
    rebuildUserIndex();
    memoryStore.shareSessions = restored;
    memoryStore.personalizationByUser = personalized;
  } else {
    Object.assign(memoryStore.shareSessions, restored);
    Object.assign(memoryStore.personalizationByUser, personalized);
    const byId = new Map(memoryStore.users.map(u => [u.id, u]));
    for (const row of users) {
      const old = byId.get(row.id);
      byId.set(row.id, {...old, ...row, password_hash: row.password_hash || old?.password_hash});
    }
    memoryStore.users = [...byId.values()];
    for (const user of memoryStore.users) {
      const pw = DEMO_CREDENTIALS[(user.email || '').toLowerCase()];
      if (pw && !user.password_hash) user.password_hash = bcrypt.hashSync(pw, 10);
    }
    rebuildUserIndex();
  }
  summary.users = users.length;
  summary.shareSessions = Object.keys(restored).length;
  summary.personalization = preferences.length;

  if (notifications) {
    const byUser = {};
    for (const row of notifications) {
      if (row.user_id) (byUser[row.user_id] ??= []).push(deserializeNotification(row));
    }
    memoryStore.notificationsByUser = byUser;
    summary.notifications = notifications.length;
  } else console.warn('[DB Hydrate] Notifications unavailable');
  if (announcements) {
    memoryStore.announcements = announcements.map(deserializeAnnouncement);
    summary.announcements = announcements.length;
  }
  if (facilities) {
    const byId = new Map(memoryStore.facilities.map(f => [f.id, f]));
    for (const row of facilities) byId.set(row.id, { ...byId.get(row.id), ...row });
    memoryStore.facilities = [...byId.values()];
    summary.facilities = facilities.length;
  }
  return summary;
}
