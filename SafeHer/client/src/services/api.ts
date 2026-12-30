import { readRequest } from './readRequest';
import {
  RouteOption,
  TravelMode,
  RouteResult,
  Facility,
  FacilityResult,
  TrustedContact,
  UserProfile,
  LiveSession,
  SOSEvent,
  Announcement,
  AppNotification,
  Personalization,
  SavedRoute,
  FavoritePlace,
  RecentSearch,
  SavedPlace,
  PlaceInput,
  JourneyEntry,
  Preferences
} from '../types';

// Older mobile browsers may lack AbortSignal.any or timeout. Keep cancellation
// and deadlines working there too, without retaining a completed caller forever.
function deadline(ms:number, parent?:AbortSignal):AbortSignal {
  if (parent?.aborted) return parent;
  if (typeof AbortSignal.timeout === 'function' && (!parent || typeof AbortSignal.any === 'function')) {
    const limit = AbortSignal.timeout(ms);
    return parent ? AbortSignal.any([parent,limit]) : limit;
  }
  const controller = new AbortController();
  const cancel = () => {
    clearTimeout(timer);
    parent?.removeEventListener('abort',cancel);
    controller.abort();
  };
  const timer = setTimeout(cancel,ms);
  parent?.addEventListener('abort',cancel,{once:true});
  return controller.signal;
}

function percent(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

function validTrip(route: RouteOption): boolean {
  return Number.isFinite(route.duration_min) && route.duration_min >= 0 &&
    Number.isFinite(route.distance_km) && route.distance_km >= 0 &&
    route.coordinates.length >= 2 && route.coordinates.every(point =>
      Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]) &&
      Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180);
}

// OSRM uses internal terms for some maneuvers. Keep modifiers and street names intact.
function instructionText(text: string) {
  return text.trim()
    .replace(/^new name\b/i, 'Continue')
    .replace(/^end of road (left|right)\b/i, 'At the end of the road, turn $1')
    .replace(/^turn uturn\b/i, 'Make a U-turn');
}

// Map a backend /routes/calculate route object to our client RouteOption.
function mapRoute(r: any): RouteOption {
  // OSRM returns a step object. Older responses used an instruction string.
  const first = r.firstManeuver ?? r.steps?.[0];
  const instruction = typeof first === 'string' ? first : first?.text;
  return {
    id: String(r.id),
    name: r.name,
    is_recommended: !!r.isRecommended,
    tag: r.tag ?? null,
    tagline: r.tagline || '',
    distance_km: r.distanceKm,
    duration_min: r.durationMin,
    duration_sec: r.durationSec,
    fastest: r.fastest, shortest: r.shortest, asOf:r.asOf, snapMeters:r.snapMeters,
    safety_score: r.facilitiesAvailable === false ? null : percent(r.score),
    coverage_pct: r.facilitiesAvailable === false ? null : percent(r.coveragePct),
    safety_available: !!r.safetyAvailable,
    facilities_available: r.facilitiesAvailable !== false, // default true for older responses
    data_complete: r.dataComplete !== false,
    facilities_count: {
      police: r.policeCount,
      hospitals: r.hospitalCount,
      clinics: r.clinicCount,
      pharmacies: r.pharmacyCount,
      metro: r.metroCount,
      railway: r.railwayCount,
      petrol: r.petrolCount
    },
    nearest_police_m: r.nearestPoliceM ?? null,
    nearest_hospital_m: r.nearestHospitalM ?? null,
    steps: Array.isArray(r.steps) ? r.steps
      .filter(step => typeof step?.text === 'string' && step.text.trim())
      .map(({text, distance, distanceM, location}) => ({
        distance_m: Number.isFinite(distanceM) && distanceM >= 0 ? distanceM : undefined,
        location: Array.isArray(location) && location.length === 2 && location.every(Number.isFinite) ? location : null,
        text: instructionText(text), distance: typeof distance === 'string' ? distance : undefined
      })) : [],
    first_maneuver: typeof instruction === 'string' ? instructionText(instruction) : undefined,
    color: r.color || undefined,
    coordinates: Array.isArray(r.waypoints) ? r.waypoints : []
  };
}

// On the website the UI and API share an origin, so a relative '/api' works.
// The packaged Android app (Capacitor) has no server of its own, so it must call
// an absolute backend URL — set VITE_API_BASE at build time, e.g.
//   VITE_API_BASE=https://api.yourdomain.com/api npm run build
// Trailing slashes are trimmed so both '/api' and '.../api/' behave the same.
const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');

// The signed JWT is saved at login (AuthScreen) under this key. Every call to a
// protected endpoint must send it as `Authorization: Bearer <token>`, otherwise
// the server replies 401 and the feature (contacts, SOS, sharing) silently fails.
import { TOKEN_KEY, SESSION_KEY } from './sessionKeys';
export { TOKEN_KEY, SESSION_KEY };

export class SessionExpiredError extends Error {
  constructor() { super('Your session expired. Please sign in again.'); }
}

export function clearStoredSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('safeher_profile_avatar');
  } catch { /* Storage is disabled in this browser. */ }
}

export function getAuthToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

// Build request headers, attaching the bearer token when we have one. Pass
// `json: false` for GET/DELETE calls that have no JSON body.
function authHeaders(json = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  const token = getAuthToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export interface EmailResult { user: { id: string; email?: string; email_verified?: boolean }; token?: string }

type AuthConfig = {
  googleEnabled:boolean; googleClientId:string; emailEnabled?:boolean; emailSimulated?:boolean;
  verificationRequired?:boolean; passwordPolicy?:string; unavailable?:boolean;
};
let authConfigRequest: Promise<AuthConfig> | undefined;

export const api = {
  // Routes — live road-network routing + real corridor safety scoring.
  // Returns the full result so the UI can tell "routing unavailable" apart
  // from "no routes": there is NO fabricated fallback.
  async calculateRoutes(
    start: [number, number],
    end: [number, number],
    destName?: string,
    mode: TravelMode = 'car',
    signal?: AbortSignal,
    preview?: '1' | 'directions'
  ): Promise<RouteResult> {
    const base: RouteResult = {
      routingAvailable: false,
      safetyAvailable: false,
      corridorMeters: 500,
      disclaimer: '',
      routes: []
    };
    try {
      const url =
        `${API_BASE}/routes/calculate?startLat=${start[0]}&startLng=${start[1]}` +
        `&endLat=${end[0]}&endLng=${end[1]}` +
        (preview ? '&preview=' + preview : '') +
        (destName ? `&destName=${encodeURIComponent(destName)}` : '');
      // Legacy servers ignore unknown parameters and always return driving geometry.
      const res = await readRequest(mode === 'car' ? url : url + '&mode=' + mode, { signal:deadline(preview ? 14000 : 27000, signal) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.routingAvailable !== false && Array.isArray(data.routes)) {
        if (!data.routes.length) return { ...base, message: 'No routes found. Try another starting point or travel mode.' };
        const modeMismatch = (data.mode ?? 'car') !== mode || data.modeExact === false ||
          (mode === 'walk' && (data.modeExact !== true || !/^(foot|walk|walking|pedestrian)$/.test(data.modeApplied))) ||
          (mode === 'two_wheeler' && (data.modeExact !== true || data.modeApplied !== 'motorcycle')) ||
          data.routes.some(r => r.mode != null && r.mode !== mode);
        if (modeMismatch) return { ...base, modeUnavailable: true };
        const routes: RouteOption[] = data.routes.map(mapRoute);
        if (!routes.every(validTrip)) {
          return { ...base, message: 'Route details were incomplete. Please try again.' };
        }
        const comparable = routes.length > 1 && !!data.safetyAvailable &&
          routes.every(r => r.safety_available && r.safety_score != null && r.data_complete);
        // A single option or a partial result can have a score, but cannot win a comparison.
        if (!comparable) {
          for (const route of routes) {
            route.is_recommended = false;
            if (routes.length === 1 || /safest|support-facility/i.test(route.name)) {
              route.name = routes.length === 1 ? 'Route overview' : 'Alternative Route';
              route.tagline = routes.length === 1 ? 'One route found for this trip' : 'Another way to your destination';
            }
          }
        }
        return {
          routingAvailable: true,
          safetyAvailable: comparable, scoringPending:data.scoringPending === true,
          regionalRouting:data.regionalRouting,
          corridorMeters: data.corridorMeters || 500,
          disclaimer: data.disclaimer || '',
          mode, modeExact: data.modeExact !== false, routes
        };
      }
      if (mode !== 'car' && data.modeExact === false) return { ...base, modeUnavailable: true, regionalRouting:data.regionalRouting };
      return { ...base, message: data.error || 'Live routing is temporarily unavailable.' };
    } catch (e) {
      if (signal?.aborted) return base;
      console.warn('calculateRoutes failed:', e);
      return { ...base, message: 'Could not reach the routing service.' };
    }
  },

  // Forward geocode a free-text place to candidate coordinates (biased near the
  // user when a position is given). Returns [] when nothing is found.
  async searchPlaces(
    query: string,
    near?: [number, number],
    signal?: AbortSignal
  ): Promise<{ name: string; shortName: string; lat: number; lng: number }[]> {
    try {
      const params = new URLSearchParams({ q: query });
      if (near) { params.set('lat', String(near[0])); params.set('lng', String(near[1])); }
      const res = await readRequest(`${API_BASE}/geo/search?${params.toString()}`, { signal:deadline(9000,signal) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && Array.isArray(data.results)) return data.results;
    } catch (e) {
      if (!signal?.aborted) console.warn('searchPlaces failed:', e);
    }
    return [];
  },

  // Reverse geocode coordinates to a human-readable area/address (Nominatim).
  async reverseGeocode(
    lat: number,
    lng: number,
    signal?: AbortSignal
  ): Promise<{ address: string; area: string; city: string } | null> {
    try {
      const res = await readRequest(`${API_BASE}/geo/reverse?lat=${lat}&lng=${lng}`, {signal:deadline(10000,signal), cache:'no-store'});
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.place) return data.place;
    } catch { /* Labels are optional. Network errors can include location URLs. */ }
    return null;
  },

  // Real nearby facilities from OpenStreetMap. Pass the user's coordinates to
  // get live POIs; without them the backend returns its seed list. Honest
  // degradation: `available:false, degraded:true` when the live query fails —
  // never fabricated facilities.
  async getFacilities(opts: {
    lat?: number;
    lng?: number;
    category?: string;
    search?: string;
    radius?: number; signal?: AbortSignal;
  } = {}): Promise<FacilityResult> {
    const { lat, lng, category, search, radius } = opts;
    try {
      const params = new URLSearchParams();
      if (typeof lat === 'number' && typeof lng === 'number') {
        params.set('lat', String(lat));
        params.set('lng', String(lng));
      }
      if (category && category !== 'All') params.append('category', category);
      if (search) params.append('search', search);
      if (radius) params.append('radius', String(radius));
      const res = await readRequest(`${API_BASE}/facilities?${params.toString()}`, {
        signal:deadline(14500,opts.signal)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && Array.isArray(data.facilities)) {
        return {
          facilities: data.facilities,
          source: data.source || 'openstreetmap',
          available: true, asOf:data.asOf,
          degraded: data.degraded === true
        };
      }
      return { facilities: [], source: 'none', available: false, degraded: !!data.degraded };
    } catch (e) {
      if (!opts.signal?.aborted) console.warn('Nearby lookup unavailable');
      return { facilities: [], source: 'none', available: false, degraded: true };
    }
  },

  // Contacts (all require authentication)
  async getContacts(): Promise<TrustedContact[]> {
    const res = await readRequest(`${API_BASE}/contacts`, { headers: authHeaders(false), signal:deadline(15000) });
    const data = await res.json();
    if (!res.ok || !data.success || !Array.isArray(data.contacts)) throw new Error('Contacts unavailable.');
    return data.contacts;
  },

  async addContact(contact: { name: string; phone: string; relationship?: string }): Promise<TrustedContact> {
    const res = await fetch(`${API_BASE}/contacts`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(contact)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to add contact');
    return data.contact;
  },

  async updateContact(id: string, updates: { name?: string; phone?: string; relationship?: string }): Promise<TrustedContact> {
    const res = await fetch(`${API_BASE}/contacts/${id}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(updates)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to update contact');
    return data.contact;
  },

  async deleteContact(id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/contacts/${id}`, { method: 'DELETE', headers: authHeaders(false) });
    if (!res.ok || !(await res.json()).success) throw new Error('Could not remove this contact.');
  },

  async getProfile(signal: AbortSignal): Promise<UserProfile> {
    const headers = authHeaders(false);
    if (!headers.Authorization) throw new SessionExpiredError();
    const res = await readRequest(`${API_BASE}/profile`, { headers, signal, cache: 'no-store' });
    if (res.status === 401 || res.status === 403) throw new SessionExpiredError();
    if (!res.ok) throw new Error('Could not load your profile.');
    const data = await res.json();
    if (!data.success || !data.profile?.id) throw new Error('Missing profile.');
    return data.profile;
  },

  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    const res = await fetch(`${API_BASE}/profile`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(updates)
    });
    if (res.status === 401 || res.status === 403) throw new SessionExpiredError();
    const data = await res.json();
    if (!res.ok || !data.success || !data.profile?.id) throw new Error(data.error || 'Failed to update profile');
    return data.profile;
  },

  // Live Location Session
  async getLiveSession(sessionId: string): Promise<LiveSession | null> {
    try {
      const res = await fetch(`${API_BASE}/live/${sessionId}`);
      const data = await res.json();
      if (data.success) return data.session;
    } catch (e) {
      console.warn('API getLiveSession fallback:', e);
    }
    return null;
  },

  async createLiveSession(sessionData: Partial<LiveSession>): Promise<LiveSession> {
    const res = await fetch(`${API_BASE}/live`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(sessionData)
    });
    const data = await res.json();
    return data.session;
  },

  async updateLiveSession(sessionId: string, updates: Partial<LiveSession>): Promise<LiveSession> {
    const res = await fetch(`${API_BASE}/live/${sessionId}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(updates)
    });
    const data = await res.json();
    return data.session;
  },

  async stopLiveSession(sessionId: string): Promise<void> {
    await fetch(`${API_BASE}/live/${sessionId}`, { method: 'DELETE', headers: authHeaders(false) });
  },

  // ---- Secure live-location sharing (SOS → Trusted Contacts) ----
  // Create a sharing session; returns the unguessable token + standalone
  // tracking URL to put in the WhatsApp message.
  async startShare(payload: {
    destination?: { name: string; lat: number; lng: number } | null;
    contactIds?: string[];
    drill?: boolean;            // practice run — track only, do NOT message contacts
    notifyOnArrival?: boolean;  // user consent for a safe-arrival notification
  }): Promise<{ receipts?: {contactId:string; code:string}[]; token: string; trackingUrl: string; expiresAt: number; drill?: boolean; notifyOnArrival?: boolean }> {
    const res = await fetch(`${API_BASE}/share`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload || {}), signal: deadline(15000)
    });
    const data = await res.json().catch(()=>null);
    if (!res.ok || !data?.success || !data.token || !data.trackingUrl || !(data.expiresAt > Date.now()))
      throw Error('Could not confirm a tracking link. Check the connection and try again.');
    return data;
  },

  async openShares(): Promise<Array<{token:string; createdAt:number; expiresAt:number; drill:boolean}>> {
    const res = await readRequest(`${API_BASE}/share/active`, {headers:authHeaders(false), signal:deadline(12000)});
    const data = await res.json();
    if (!res.ok || !data.success || !Array.isArray(data.sessions)) throw Error('Cannot check active links.');
    return data.sessions;
  },

  async shareReceipts(token:string, signal:AbortSignal): Promise<string[]> {
    const res = await fetch(`${API_BASE}/share/${token}/receipts`, {
      headers:authHeaders(false), signal:deadline(8000,signal)
    });
    const result = await res.json();
    if (!res.ok || !result.success || !Array.isArray(result.receipts)) throw Error('Receipt status unavailable');
    return result.receipts.map((r:{contactId:string})=>r.contactId);
  },

  // Owner pushes a GPS fix to an active session. Returns arrival/active state.
  async updateShareLocation(
    token: string,
    fix: { lat: number; lng: number; timestamp?:number; accuracy?: number; address?: string; battery?: number },
    signal?: AbortSignal
  ): Promise<{ success: boolean; arrived?: boolean; drill?: boolean; notifyOnArrival?: boolean; active?: boolean; status?: string; arrivalStreak?: number; confirmationsNeeded?: number }> {
    const res = await fetch(`${API_BASE}/share/${token}/location`, {
      method: 'POST',
      headers: authHeaders(),
      signal: deadline(12000,signal),
      body: JSON.stringify(fix)
    });
    // 410 (ended) is an expected, non-throwing outcome for the caller to handle.
    const data = await res.json().catch(() => ({}));
    if (data.status === 'stop_unconfirmed') return { success: false, status: data.status };
    if (res.status === 410) return { success: false, active: false, status: 'ended' };
    if (!res.ok || !data.success || typeof data.active !== 'boolean') throw new Error('Location update failed.');
    return data;
  },

  async stopShare(token: string): Promise<void> {
    const res = await fetch(`${API_BASE}/share/${token}/stop`, { method: 'POST', headers: authHeaders(false), signal: deadline(15000) });
    const result = await res.json().catch(() => null);
    if (!res.ok || !result?.success || result.confirmed !== true) throw new Error('Could not confirm that sharing stopped.');
  },

  // SOS
  async triggerSOS(data: { lat?: number; lng?: number; location_name?: string }): Promise<SOSEvent> {
    const res = await fetch(`${API_BASE}/sos`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(data)
    });
    const result = await res.json();
    return result.event;
  },

  async cancelSOS(): Promise<void> {
    await fetch(`${API_BASE}/sos/cancel`, { method: 'POST', headers: authHeaders(false) });
  },

  // --- Authentication ---
  // Public auth config (whether Google Sign-In is enabled + its client id).
  getAuthConfig(): Promise<AuthConfig> {
    // Coalesce concurrent reads only. Never persist config or retry a login.
    authConfigRequest ??= readRequest(API_BASE + '/auth/config', {
      cache:'no-store', signal:deadline(15000)
    }).then(async res=>{
      if (!res.ok) throw Error('Unavailable');
      const cfg = await res.json();
      if (typeof cfg?.googleEnabled !== 'boolean' ||
          (cfg.googleEnabled && !cfg.googleClientId)) throw Error('Invalid configuration');
      return cfg as AuthConfig;
    }).catch(()=>({ googleEnabled:false, googleClientId:'', unavailable:true }))
      .finally(()=>{ authConfigRequest=undefined; });
    return authConfigRequest;
  },

  // Change password (authenticated). Returns a fresh token for THIS device;
  // other sessions are signed out. The backend enforces the password policy.
  async changePassword(currentPassword: string, newPassword: string, confirmPassword?: string): Promise<{ token: string }> {
    const res = await fetch(`${API_BASE}/auth/change-password`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
    });
    if (res.status === 401 || res.status === 403) throw new SessionExpiredError();
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not update your password');
    return data;
  },

  // Sign out of all other devices (invalidates existing tokens). Returns a fresh
  // token so the current device stays signed in.
  async logoutAll(): Promise<{ token: string }> {
    const res = await fetch(`${API_BASE}/auth/logout-all`, { method: 'POST', headers: authHeaders(false) });
    if (res.status === 401 || res.status === 403) throw new SessionExpiredError();
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not sign out other devices');
    return data;
  },

  // Complete the core profile (mobile, date of birth, gender) — used by Google
  // accounts, which arrive without them. Returns the updated user.
  async completeProfile(payload: { phone?: string; date_of_birth: string; gender: string }) {
    const res = await fetch(`${API_BASE}/auth/complete-profile`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });
    if (res.status === 401 || res.status === 403) throw new SessionExpiredError();
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not save your profile details');
    return data;
  },

  // Request a password reset email (always a uniform response; never reveals
  // whether an account exists).
  async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not request a reset link.');
    return data;
  },

  // Complete a password reset using the single-use token from the emailed link.
  // Returns a fresh JWT so the user is signed straight in.
  async resetPassword(token: string, newPassword: string, confirmPassword?: string): Promise<EmailResult> {
    const res = await fetch(`${API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword, confirmPassword })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not reset your password');
    return data;
  },

  // Ask the server to email a verification link to the signed-in address.
  async sendVerificationEmail(): Promise<{ success: boolean; sent: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/send-verification`, { method: 'POST', headers: authHeaders(false) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not send a verification email');
    return data;
  },

  // Confirm email verification from the emailed link (token is the proof).
  async verifyEmail(token: string): Promise<EmailResult> {
    const res = await fetch(`${API_BASE}/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not verify your email');
    return data;
  },

  // Request a change of email. The confirmation link is sent to the NEW address;
  // nothing changes until it is confirmed.
  async requestEmailChange(newEmail: string): Promise<{ success: boolean; sent: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/request-email-change`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ newEmail })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not start the email change');
    return data;
  },

  // Confirm an email change from the link sent to the new address.
  async confirmEmailChange(token: string): Promise<EmailResult> {
    const res = await fetch(`${API_BASE}/auth/confirm-email-change`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not confirm the email change');
    return data;
  },

  // Permanently delete the signed-in account and all of its data.
  async deleteAccount(): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/auth/delete-account`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({confirmation:'DELETE'}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not delete your account');
    return data;
  },

  // Google Sign-In: exchange the Google ID token (credential) for our JWT.
  async googleLogin(credential: string) {
    const res = await fetch(`${API_BASE}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Google sign-in failed');
    return data;
  },

  // Password-based sign in
  async login(email: string, password: string, resendVerification = false) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, ...(resendVerification && { resendVerification: true }) })
    });
    const data = await res.json();
    if (data.verificationRequired === true) return data;
    if (!res.ok || !data.success) throw new Error(data.error || 'Invalid email or password');
    return data;
  },

  // Account creation with a password (enables password sign in)
  async register(payload: { full_name: string; email: string; phone?: string; date_of_birth?: string; gender?: string; password: string; confirmPassword?: string }) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.verificationRequired === true) return data;
    if (!res.ok || !data.success) throw new Error(data.error || 'Registration failed');
    return data;
  },

  // --- User-facing announcements & notifications (auth required) ---
  async getAnnouncements(): Promise<Announcement[]> {
    try {
      const res = await fetch(`${API_BASE}/announcements`, { headers: authHeaders(false) });
      const data = await res.json();
      if (res.ok && data.success) return data.announcements;
    } catch (e) { console.warn('getAnnouncements failed:', e); }
    return [];
  },

  async getNotifications(): Promise<{ notifications: AppNotification[]; unread: number }> {
    try {
      const res = await readRequest(`${API_BASE}/notifications`, { headers: authHeaders(false), signal:deadline(15000) });
      if (res.status === 401 || res.status === 403) throw new SessionExpiredError();
      const data = await res.json();
      if (res.ok && data.success) return { notifications: data.notifications, unread: data.unread };
    } catch (e) {
      if (e instanceof SessionExpiredError) throw e;
      console.warn('getNotifications failed:', e);
    }
    return { notifications: [], unread: 0 };
  },

  async markNotificationRead(id: string): Promise<void> {
    await fetch(`${API_BASE}/notifications/${id}/read`, { method: 'POST', headers: authHeaders(false) });
  },

  async markAllNotificationsRead(): Promise<void> {
    await fetch(`${API_BASE}/notifications/read-all`, { method: 'POST', headers: authHeaders(false) });
  },

  // --- Personalization API (Phase 5; all owner-scoped by the JWT) ---
  personalization: {
    // One-shot snapshot of everything.
    async getAll(): Promise<Personalization> {
      const res = await readRequest(`${API_BASE}/personalization`, { headers: authHeaders(false), signal: deadline(20000) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not load your data');
      return data.personalization;
    },

    // Saved routes
    async getRoutes(): Promise<SavedRoute[]> {
      const res = await fetch(`${API_BASE}/personalization/routes`, { headers: authHeaders(false) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not load saved routes');
      return data.routes;
    },
    async addRoute(payload: { label?: string; origin: PlaceInput; destination: PlaceInput; mode?: string }, requestId?: string): Promise<SavedRoute> {
      const res = await fetch(`${API_BASE}/personalization/routes`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({...payload, requestId}), signal: deadline(20000) });
      const data = await res.json();
      if (!res.ok || !data.success || !data.route?.id) throw new Error(data.error || 'Could not save the route');
      return data.route;
    },
    async deleteRoute(id: string): Promise<void> {
      const res = await fetch(`${API_BASE}/personalization/routes/${id}`, { method: 'DELETE', headers: authHeaders(false) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not delete the route');
    },

    // Favourite destinations
    async getFavorites(): Promise<FavoritePlace[]> {
      const res = await fetch(`${API_BASE}/personalization/favorites`, { headers: authHeaders(false) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not load favourites');
      return data.favorites;
    },
    async addFavorite(payload: PlaceInput, requestId?: string): Promise<FavoritePlace> {
      const res = await fetch(`${API_BASE}/personalization/favorites`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({...payload, requestId}), signal: deadline(20000) });
      const data = await res.json();
      if (!res.ok || !data.success || !data.place?.id) throw new Error(data.error || 'Could not save the favourite');
      return data.place;
    },
    async deleteFavorite(id: string): Promise<void> {
      const res = await fetch(`${API_BASE}/personalization/favorites/${id}`, { method: 'DELETE', headers: authHeaders(false) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not delete the favourite');
    },

    // Recent searches
    async getSearches(): Promise<RecentSearch[]> {
      const res = await fetch(`${API_BASE}/personalization/searches`, { headers: authHeaders(false) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not load recent searches');
      return data.searches;
    },
    async addSearch(payload: { query: string; lat?: number; lng?: number }): Promise<RecentSearch[]> {
      const res = await fetch(`${API_BASE}/personalization/searches`, { method: 'POST', headers: authHeaders(), body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not save the search');
      return data.searches;
    },
    async clearSearches(): Promise<void> {
      const res = await fetch(`${API_BASE}/personalization/searches`, { method: 'DELETE', headers: authHeaders(false) });
      if (!res.ok || !(await res.json()).success) throw new Error('Could not clear history.');
    },

    // Home / Work addresses
    async getPlaces(): Promise<{ home: SavedPlace | null; work: SavedPlace | null }> {
      const res = await fetch(`${API_BASE}/personalization/places`, { headers: authHeaders(false) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not load your places');
      return data.places;
    },
    async setPlace(kind: 'home' | 'work', payload: PlaceInput): Promise<SavedPlace> {
      const res = await fetch(`${API_BASE}/personalization/places/${kind}`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not save the address');
      return data.place;
    },
    async deletePlace(kind: 'home' | 'work'): Promise<void> {
      const res = await fetch(`${API_BASE}/personalization/places/${kind}`, { method: 'DELETE', headers: authHeaders(false) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not delete the address');
    },

    // Journey history
    async getJourneys(): Promise<JourneyEntry[]> {
      const res = await fetch(`${API_BASE}/personalization/journeys`, { headers: authHeaders(false) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not load journey history');
      return data.journeys;
    },
    async addJourney(payload: Partial<JourneyEntry>): Promise<{ journey: JourneyEntry | null; skipped: boolean }> {
      const res = await fetch(`${API_BASE}/personalization/journeys`, { method: 'POST', headers: authHeaders(), body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not save the journey');
      return { journey: data.journey, skipped: !!data.skipped };
    },
    async deleteJourney(id: string): Promise<void> {
      const res = await fetch(`${API_BASE}/personalization/journeys/${id}`, { method: 'DELETE', headers: authHeaders(false) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not delete the journey');
    },
    async clearJourneys(): Promise<void> {
      const res = await fetch(`${API_BASE}/personalization/journeys`, { method: 'DELETE', headers: authHeaders(false) });
      if (!res.ok || !(await res.json()).success) throw new Error('Could not clear history.');
    },

    // Preferences
    async getPreferences(): Promise<Preferences> {
      const res = await fetch(`${API_BASE}/personalization/preferences`, { headers: authHeaders(false) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not load preferences');
      return data.preferences;
    },
    async updateNotifications(patch: Partial<Preferences['notifications']>): Promise<Preferences['notifications']> {
      const res = await fetch(`${API_BASE}/personalization/preferences/notifications`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify(patch) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not update preferences');
      return data.preferences;
    },
    async updateEmergencyContacts(patch: Partial<Preferences['emergencyContacts']>): Promise<Preferences['emergencyContacts']> {
      const res = await fetch(`${API_BASE}/personalization/preferences/emergency-contacts`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify(patch) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not update preferences');
      return data.preferences;
    },
    async updatePrivacy(patch: Partial<Preferences['privacy']>): Promise<Preferences['privacy']> {
      const res = await fetch(`${API_BASE}/personalization/preferences/privacy`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify(patch) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not update preferences');
      return data.preferences;
    }
  },

  // --- Admin API (requires an admin/super_admin token) ---
  admin: {
    async getMetrics(signal?: AbortSignal): Promise<any> {
      const res = await fetch(`${API_BASE}/admin/metrics`, { headers: authHeaders(false), signal, cache:"no-store" });
      const data = await res.json();
      if (!res.ok || !data.success || !data.metrics) throw new Error('Admin data unavailable');
      return data.metrics;
    },
    async getUsers(signal?: AbortSignal): Promise<any[]> {
      const res = await fetch(`${API_BASE}/admin/users`, { headers: authHeaders(false), signal, cache:"no-store" });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.users)) throw new Error('Admin data unavailable');
      return data.users;
    },
    async setUserStatus(id: string, status: string) {
      const res = await fetch(`${API_BASE}/admin/users/${id}/status`, {
        method: 'PUT', headers: authHeaders(), body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not update status');
      return data.user;
    },
    async setUserRole(id: string, role: 'user' | 'admin') {
      const res = await fetch(`${API_BASE}/admin/users/${id}/role`, {
        method: 'PUT', headers: authHeaders(), body: JSON.stringify({ role })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not update role');
      return data.user;
    },
    async deleteUser(id: string) {
      const res = await fetch(`${API_BASE}/admin/users/${id}`, { method: 'DELETE', headers: authHeaders(false) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not delete user');
      return data;
    },
    async getFacilities(signal?: AbortSignal): Promise<Facility[]> {
      const res = await fetch(`${API_BASE}/admin/facilities`, { headers: authHeaders(false), signal, cache:"no-store" });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.facilities)) throw new Error('Admin data unavailable');
      return data.facilities;
    },
    async deleteFacility(id: string) {
      const response = await fetch(`${API_BASE}/admin/facilities/${id}`, { method: 'DELETE', headers: authHeaders(false) });
      if (!response.ok || !(await response.json()).success) throw new Error('Could not remove this facility. Refresh and try again.');
    },
    async getHealth(signal?: AbortSignal): Promise<any> {
      const res = await fetch(`${API_BASE}/admin/health`, { headers: authHeaders(false), signal, cache:"no-store" });
      const data = await res.json();
      if (!res.ok || !data.success || !data.health) throw new Error('Admin data unavailable');
      return data.health;
    },
    async getLogs(signal?: AbortSignal): Promise<any[]> {
      const res = await fetch(`${API_BASE}/admin/logs`, { headers: authHeaders(false), signal, cache:"no-store" });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.logs)) throw new Error('Admin data unavailable');
      return data.logs;
    },
    async getAudit(signal?: AbortSignal): Promise<any[]> {
      const res = await fetch(`${API_BASE}/admin/audit`, { headers: authHeaders(false), signal, cache:"no-store" });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.auditLogs)) throw new Error('Admin data unavailable');
      return data.auditLogs;
    },
    // Announcements management
    async listAnnouncements(signal?: AbortSignal): Promise<Announcement[]> {
      const res = await fetch(`${API_BASE}/admin/announcements`, { headers: authHeaders(false), signal, cache:"no-store" });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.announcements)) throw new Error('Admin data unavailable');
      return data.announcements;
    },
    async createAnnouncement(payload: { title: string; body: string; severity: string }): Promise<Announcement> {
      const res = await fetch(`${API_BASE}/admin/announcements`, {
        method: 'POST', headers: authHeaders(), body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not create announcement');
      return data.announcement;
    },
    async updateAnnouncement(id: string, payload: { title?: string; body?: string; severity?: string }): Promise<Announcement> {
      const res = await fetch(`${API_BASE}/admin/announcements/${id}`, {
        method: 'PUT', headers: authHeaders(), body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not update announcement');
      return data.announcement;
    },
    async publishAnnouncement(id: string): Promise<{ announcement: Announcement; notified: number; notificationsConfirmed?: boolean; status: string }> {
      const res = await fetch(`${API_BASE}/admin/announcements/${id}/publish`, {
        method: 'POST', headers: authHeaders(false)
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not publish announcement');
      return { announcement: data.announcement, notified: data.notified, notificationsConfirmed:data.notificationsConfirmed, status: data.status };
    },
    async deleteAnnouncement(id: string) {
      const response = await fetch(`${API_BASE}/admin/announcements/${id}`, { method: 'DELETE', headers: authHeaders(false) });
      if (!response.ok || !(await response.json()).success) throw new Error('Removal was not confirmed. Refresh the list and try again.');
    }
  }
};
