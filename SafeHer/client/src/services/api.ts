import {
  RouteOption,
  CommunityAlert,
  Facility,
  TrustedContact,
  UserProfile,
  LiveSession,
  SOSEvent
} from '../types';

const API_BASE = '/api';

// The signed JWT is saved at login (AuthScreen) under this key. Every call to a
// protected endpoint must send it as `Authorization: Bearer <token>`, otherwise
// the server replies 401 and the feature (contacts, SOS, sharing) silently fails.
export const TOKEN_KEY = 'safeher_token';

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
  // Routes
  async getRoutes(origin = 'Current Location', destination = 'Central Street, Anna Nagar, Chennai'): Promise<RouteOption[]> {
    try {
      const res = await fetch(`${API_BASE}/routes?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`);
      const data = await res.json();
      if (data.success) return data.routes;
    } catch (e) {
      console.warn('API getRoutes fallback:', e);
    }
    // Static fallback
    return [
      {
        id: 'route-support-facility',
        name: 'Support-Facility-Based Route',
        type: 'recommended',
        is_recommended: true,
        tag: 'Recommended',
        tagline: 'Route with better availability of nearby support facilities',
        distance_km: 5.8,
        duration_min: 18,
        safety_score: 92,
        facilities_count: { police: 3, hospitals: 2, pharmacies: 4, metro: 2 },
        lighting_rating: 'Well Lit (95%)',
        cctv_coverage: '88%',
        crowd_density: 'Moderate / Safe',
        coordinates: [
          [13.0820, 80.2100],
          [13.0835, 80.2125],
          [13.0848, 80.2140],
          [13.0872, 80.2135],
          [13.0880, 80.2110],
          [13.0895, 80.2160],
          [13.0885, 80.2210],
          [13.0850, 80.2240]
        ]
      },
      {
        id: 'route-shortest',
        name: 'Shortest Route',
        type: 'shortest',
        is_recommended: false,
        tag: null,
        tagline: 'Least distance to your destination',
        distance_km: 4.9,
        duration_min: 20,
        safety_score: 74,
        facilities_count: { police: 1, hospitals: 1, pharmacies: 2, metro: 0 },
        lighting_rating: 'Average (65%)',
        cctv_coverage: '45%',
        crowd_density: 'Low in side alleys',
        coordinates: [
          [13.0820, 80.2100],
          [13.0810, 80.2150],
          [13.0830, 80.2190],
          [13.0850, 80.2240]
        ]
      },
      {
        id: 'route-fastest',
        name: 'Fastest Route',
        type: 'fastest',
        is_recommended: false,
        tag: null,
        tagline: 'Lowest estimated travel time',
        distance_km: 6.2,
        duration_min: 15,
        safety_score: 83,
        facilities_count: { police: 1, hospitals: 1, pharmacies: 2, metro: 1 },
        lighting_rating: 'Good (80%)',
        cctv_coverage: '72%',
        crowd_density: 'Heavy Highway Traffic',
        coordinates: [
          [13.0820, 80.2100],
          [13.0890, 80.2070],
          [13.0930, 80.2150],
          [13.0910, 80.2220],
          [13.0850, 80.2240]
        ]
      }
    ];
  },

  // Alerts
  async getAlerts(category?: string): Promise<CommunityAlert[]> {
    try {
      const url = category && category !== 'All' ? `${API_BASE}/alerts?category=${encodeURIComponent(category)}` : `${API_BASE}/alerts`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) return data.alerts;
    } catch (e) {
      console.warn('API getAlerts fallback:', e);
    }
    return [];
  },

  async createAlert(alertData: Partial<CommunityAlert>): Promise<CommunityAlert> {
    const res = await fetch(`${API_BASE}/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(alertData)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to submit report');
    return data.alert;
  },

  // Facilities
  async getFacilities(category?: string, search?: string): Promise<Facility[]> {
    try {
      const params = new URLSearchParams();
      if (category && category !== 'All') params.append('category', category);
      if (search) params.append('search', search);
      const res = await fetch(`${API_BASE}/facilities?${params.toString()}`);
      const data = await res.json();
      if (data.success) return data.facilities;
    } catch (e) {
      console.warn('API getFacilities fallback:', e);
    }
    return [];
  },

  // Contacts (all require authentication)
  async getContacts(): Promise<TrustedContact[]> {
    try {
      const res = await fetch(`${API_BASE}/contacts`, { headers: authHeaders(false) });
      const data = await res.json();
      if (data.success) return data.contacts;
    } catch (e) {
      console.warn('API getContacts fallback:', e);
    }
    return [];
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
    await fetch(`${API_BASE}/contacts/${id}`, { method: 'DELETE', headers: authHeaders(false) });
  },

  // Profile
  async getProfile(): Promise<UserProfile> {
    try {
      const res = await fetch(`${API_BASE}/profile`, { headers: authHeaders(false) });
      const data = await res.json();
      if (data.success) return data.profile;
    } catch (e) {
      console.warn('API getProfile fallback:', e);
    }
    return {
      id: 'user-priya-01',
      full_name: 'Priya',
      email: 'priya@email.com',
      phone: '+91 98765 43210',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
      emergency_notes: 'Asthma patient, blood group O+',
      home_address: '42 Rose Garden, Anna Nagar, Chennai',
      work_address: 'Tidel Park, Tharamani, Chennai',
      battery_level: 72,
      status: 'Safe'
    };
  },

  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    const res = await fetch(`${API_BASE}/profile`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(updates)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to update profile');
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
  }): Promise<{ token: string; trackingUrl: string; expiresAt: number }> {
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
  ): Promise<{ success: boolean; arrived?: boolean; active?: boolean; status?: string }> {
    const res = await fetch(`${API_BASE}/share/${token}/location`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(fix)
    });
    // 410 (ended) is an expected, non-throwing outcome for the caller to handle.
    const data = await res.json().catch(() => ({}));
    return { success: res.ok, ...data };
  },

  async stopShare(token: string): Promise<void> {
    await fetch(`${API_BASE}/share/${token}/stop`, { method: 'POST', headers: authHeaders(false) });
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

  // Token-Based Authentication via Resend
  async sendAuthToken(email: string, type: 'login' | 'register' = 'login', full_name = '', phone = '') {
    const res = await fetch(`${API_BASE}/auth/send-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, type, full_name, phone })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Failed to send verification token');
    return data;
  },

  async verifyAuthToken(email: string, token: string) {
    const res = await fetch(`${API_BASE}/auth/verify-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, token })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Failed to verify token');
    return data;
  },

  async checkResendStatus() {
    try {
      const res = await fetch(`${API_BASE}/auth/resend-status`);
      if (res.ok) return await res.json();
    } catch (e) {}
    return { configured: false, fromEmail: 'onboarding@resend.dev' };
  },

  async setResendKey(apiKey: string) {
    const res = await fetch(`${API_BASE}/auth/set-resend-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey })
    });
    return await res.json();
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
  async register(payload: { full_name: string; email: string; phone?: string; password: string }) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Registration failed');
    return data;
  }
};
