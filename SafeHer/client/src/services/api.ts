import {
  RouteOption,
  RouteResult,
  Facility,
  FacilityResult,
  TrustedContact,
  UserProfile,
  LiveSession,
  SOSEvent,
  Announcement,
  AppNotification,
  TravelMode,
  Personalization,
  SavedRoute,
  FavoritePlace,
  RecentSearch,
  SavedPlace,
  PlaceInput,
  JourneyEntry,
  Preferences
} from '../types';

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
    distance_km: Number(r.distanceKm),
    duration_min: Number(r.durationMin),
    safety_score: r.score === null || r.score === undefined ? null : Number(r.score),
    coverage_pct: r.coveragePct === null || r.coveragePct === undefined ? null : Number(r.coveragePct),
    safety_available: !!r.safetyAvailable,
    facilities_available: r.facilitiesAvailable !== false, // default true for older responses
    data_complete: r.dataComplete !== false,
    facilities_count: {
      police: r.policeCount || 0,
      hospitals: r.hospitalCount || 0,
      clinics: r.clinicCount || 0,
      pharmacies: r.pharmacyCount || 0,
      metro: r.metroCount || 0,
      railway: r.railwayCount || 0,
      petrol: r.petrolCount || 0
    },
    nearest_police_m: r.nearestPoliceM ?? null,
    nearest_hospital_m: r.nearestHospitalM ?? null,
    steps: Array.isArray(r.steps) ? r.steps
      .filter((step: unknown) => typeof (step as {text?: unknown})?.text === 'string')
      .map(({text, distance, distanceM, location}) => ({
        text,
        distance: typeof distance === 'string' ? distance : undefined,
        distance_m: typeof distanceM === 'number' ? distanceM : undefined,
        location: Array.isArray(location) && location.length === 2 ? location as [number, number] : null
      })) : [],
    first_maneuver: typeof instruction === 'string' ? instruction.trim() : undefined,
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
export const TOKEN_KEY = 'safeher_token';
export const SESSION_KEY = 'safeher_user_session';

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

export const api = {
  // Routes — live road-network routing + real corridor safety scoring.
  // Returns the full result so the UI can tell "routing unavailable" apart
  // from "no routes": there is NO fabricated fallback.
  async calculateRoutes(
    start: [number, number],
    end: [number, number],
    destName?: string,
    mode?: TravelMode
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
        (destName ? `&destName=${encodeURIComponent(destName)}` : '') +
        (mode ? `&mode=${encodeURIComponent(mode)}` : '');
      const res = await fetch(url);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && Array.isArray(data.routes)) {
        return {
          routingAvailable: true,
          safetyAvailable: !!data.safetyAvailable,
          corridorMeters: data.corridorMeters || 500,
          disclaimer: data.disclaimer || '',
          mode: data.mode,
          modeExact: data.modeExact !== false,
          routes: data.routes.map(mapRoute)
        };
      }
      return { ...base, message: data.error || 'Live routing is temporarily unavailable.' };
    } catch (e) {
      console.warn('calculateRoutes failed:', e);
      return { ...base, message: 'Could not reach the routing service.' };
    }
  },

  // Forward geocode a free-text place to candidate coordinates (biased near the
  // user when a position is given). Returns [] when nothing is found.
  async searchPlaces(
    query: string,
    near?: [number, number]
  ): Promise<{ name: string; shortName: string; lat: number; lng: number }[]> {
    try {
      const params = new URLSearchParams({ q: query });
      if (near) { params.set('lat', String(near[0])); params.set('lng', String(near[1])); }
      const res = await fetch(`${API_BASE}/geo/search?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && Array.isArray(data.results)) return data.results;
    } catch (e) {
      console.warn('searchPlaces failed:', e);
    }
    return [];
  },

  // Reverse geocode coordinates to a human-readable area/address (Nominatim).
  async reverseGeocode(
    lat: number,
    lng: number
  ): Promise<{ address: string; area: string; city: string } | null> {
    try {
      const res = await fetch(`${API_BASE}/geo/reverse?lat=${lat}&lng=${lng}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.place) return data.place;
    } catch (e) {
      console.warn('reverseGeocode failed:', e);
    }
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
    radius?: number;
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
      const res = await fetch(`${API_BASE}/facilities?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && Array.isArray(data.facilities)) {
        return {
          facilities: data.facilities,
          source: data.source || 'openstreetmap',
          available: true,
          degraded: false
        };
      }
      return { facilities: [], source: 'none', available: false, degraded: !!data.degraded };
    } catch (e) {
      console.warn('getFacilities failed:', e);
      return { facilities: [], source: 'none', available: false, degraded: true };
    }
  },

  // Contacts (all require authentication)
  async getContacts(): Promise<TrustedContact[]> {
    const res = await fetch(`${API_BASE}/contacts`, { headers: authHeaders(false) });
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
    const res = await fetch(`${API_BASE}/profile`, { headers, signal, cache: 'no-store' });
    if (res.status === 401) throw new SessionExpiredError();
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
    if (res.status === 401) throw new SessionExpiredError();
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
  }): Promise<{ token: string; trackingUrl: string; expiresAt: number; drill?: boolean; notifyOnArrival?: boolean }> {
    const res = await fetch(`${API_BASE}/share`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload || {})
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not start location sharing');
    return data;
  },

  // Owner pushes a GPS fix to an active session. Returns arrival/active state.
  async updateShareLocation(
    token: string,
    fix: { lat: number; lng: number; accuracy?: number; address?: string; battery?: number }
  ): Promise<{ success: boolean; arrived?: boolean; active?: boolean; status?: string; arrivalStreak?: number; confirmationsNeeded?: number }> {
    const res = await fetch(`${API_BASE}/share/${token}/location`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(fix)
    });
    // 410 (ended) is an expected, non-throwing outcome for the caller to handle.
    const data = await res.json().catch(() => ({}));
    if (res.status === 410 || res.status === 404) return { success: false, active: false, status: 'ended' };
    if (!res.ok || !data.success) throw new Error('Location update failed.');
    return data;
  },

  async stopShare(token: string): Promise<void> {
    const res = await fetch(`${API_BASE}/share/${token}/stop`, { method: 'POST', headers: authHeaders(false) });
    if (!res.ok || !(await res.json()).success) throw new Error('Could not confirm that sharing stopped.');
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
  async getAuthConfig(): Promise<{ googleEnabled: boolean; googleClientId: string; passwordPolicy?: string }> {
    try {
      const res = await fetch(`${API_BASE}/auth/config`);
      if (res.ok) return await res.json();
    } catch (e) {}
    return { googleEnabled: false, googleClientId: '' };
  },

  // Change password (authenticated). Returns a fresh token for THIS device;
  // other sessions are signed out. The backend enforces the password policy.
  async changePassword(currentPassword: string, newPassword: string, confirmPassword?: string): Promise<{ token: string }> {
    const res = await fetch(`${API_BASE}/auth/change-password`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not update your password');
    return data;
  },

  // Sign out of all other devices (invalidates existing tokens). Returns a fresh
  // token so the current device stays signed in.
  async logoutAll(): Promise<{ token: string }> {
    const res = await fetch(`${API_BASE}/auth/logout-all`, { method: 'POST', headers: authHeaders(false) });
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
    return res.json().catch(() => ({ success: true, message: 'If an account exists, reset instructions have been sent.' }));
  },

  // Complete a password reset using the single-use token from the emailed link.
  // Returns a fresh JWT so the user is signed straight in.
  async resetPassword(token: string, newPassword: string, confirmPassword?: string): Promise<{ token: string }> {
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
  async verifyEmail(token: string): Promise<{ success: boolean; message: string }> {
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
  async confirmEmailChange(token: string): Promise<{ token: string }> {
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
    const res = await fetch(`${API_BASE}/auth/delete-account`, { method: 'POST', headers: authHeaders(false) });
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
  async login(email: string, password: string) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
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
      const res = await fetch(`${API_BASE}/notifications`, { headers: authHeaders(false) });
      const data = await res.json();
      if (res.ok && data.success) return { notifications: data.notifications, unread: data.unread };
    } catch (e) { console.warn('getNotifications failed:', e); }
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
      const res = await fetch(`${API_BASE}/personalization`, { headers: authHeaders(false) });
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
    async addRoute(payload: { label?: string; origin: PlaceInput; destination: PlaceInput; mode?: string }): Promise<SavedRoute> {
      const res = await fetch(`${API_BASE}/personalization/routes`, { method: 'POST', headers: authHeaders(), body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not save the route');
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
    async addFavorite(payload: PlaceInput): Promise<FavoritePlace> {
      const res = await fetch(`${API_BASE}/personalization/favorites`, { method: 'POST', headers: authHeaders(), body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not save the favourite');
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
      await fetch(`${API_BASE}/personalization/searches`, { method: 'DELETE', headers: authHeaders(false) });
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
      await fetch(`${API_BASE}/personalization/journeys`, { method: 'DELETE', headers: authHeaders(false) });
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
    async getMetrics(): Promise<any> {
      const res = await fetch(`${API_BASE}/admin/metrics`, { headers: authHeaders(false) });
      const data = await res.json();
      return res.ok && data.success ? data.metrics : null;
    },
    async getUsers(): Promise<any[]> {
      const res = await fetch(`${API_BASE}/admin/users`, { headers: authHeaders(false) });
      const data = await res.json();
      return res.ok && data.success ? data.users : [];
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
    async getFacilities(): Promise<Facility[]> {
      const res = await fetch(`${API_BASE}/admin/facilities`, { headers: authHeaders(false) });
      const data = await res.json();
      return res.ok && data.success ? data.facilities : [];
    },
    async deleteFacility(id: string) {
      await fetch(`${API_BASE}/admin/facilities/${id}`, { method: 'DELETE', headers: authHeaders(false) });
    },
    async getHealth(): Promise<any> {
      const res = await fetch(`${API_BASE}/admin/health`, { headers: authHeaders(false) });
      const data = await res.json();
      return res.ok && data.success ? data.health : null;
    },
    async getLogs(): Promise<any[]> {
      const res = await fetch(`${API_BASE}/admin/logs`, { headers: authHeaders(false) });
      const data = await res.json();
      return res.ok && data.success ? data.logs : [];
    },
    async getAudit(): Promise<any[]> {
      const res = await fetch(`${API_BASE}/admin/audit`, { headers: authHeaders(false) });
      const data = await res.json();
      return res.ok && data.success ? data.auditLogs : [];
    },
    // Announcements management
    async listAnnouncements(): Promise<Announcement[]> {
      const res = await fetch(`${API_BASE}/admin/announcements`, { headers: authHeaders(false) });
      const data = await res.json();
      return res.ok && data.success ? data.announcements : [];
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
    async publishAnnouncement(id: string): Promise<{ announcement: Announcement; notified: number; status: string }> {
      const res = await fetch(`${API_BASE}/admin/announcements/${id}/publish`, {
        method: 'POST', headers: authHeaders(false)
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not publish announcement');
      return { announcement: data.announcement, notified: data.notified, status: data.status };
    },
    async deleteAnnouncement(id: string) {
      await fetch(`${API_BASE}/admin/announcements/${id}`, { method: 'DELETE', headers: authHeaders(false) });
    }
  }
};
