export type ScreenType =
  | 'auth'
  | 'home'
  | 'routes'
  | 'navigation'
  | 'recipient1'
  | 'recipient2'
  | 'facilities'
  | 'sos'
  | 'contacts'
  | 'profile'
  | 'admin';

// A route returned by the backend's live OSRM routing + real corridor safety
// scoring. Every field here comes from real data — there are no fabricated
// lighting/CCTV/crowd metrics. `safety_score` is null when the facility data
// needed to score the route could not be fetched (honest "unavailable").
export type RoutePriority = 'support' | 'fastest' | 'shortest';

export interface RouteOption {
  priority?: RoutePriority; // The user's choice, even when multiple cards use this path.
  id: string;
  name: string;
  is_recommended: boolean;
  tag: string | null;
  tagline: string;
  distance_km: number;
  duration_min: number;
  duration_sec?: number;
  fastest?: boolean;
  shortest?: boolean;
  snapMeters?: number;
  asOf?: string;
  safety_score: number | null;       // null = safety data unavailable for this route
  coverage_pct: number | null;       // % of route with a support facility nearby (null = unknown)
  safety_available: boolean;         // true only when every route could be scored
  facilities_available?: boolean;
  data_complete?: boolean;
  facilities_count: Partial<{
    police: number;
    hospitals: number;
    clinics: number;
    pharmacies: number;
    metro: number;
    railway: number;
    petrol: number;
  }>;
  nearest_police_m: number | null;
  nearest_hospital_m: number | null;
  first_maneuver?: string;
  // Maneuver steps. distance_m / location are used by the turn-by-turn engine.
  steps?: { text: string; distance?: string; distance_m?: number; location?: [number, number] | null }[];
  color?: string;
  coordinates: [number, number][];
}

// Each travel mode needs an explicit, compatible routing profile.
export type TravelMode = 'car' | 'two_wheeler' | 'walk';

// The full response of a routing request, so the UI can honestly distinguish
// "routing unavailable" from "no destination yet" from "routes ready".
export interface RouteResult {
  modeUnavailable?: boolean;
  scoringPending?: boolean;
  regionalRouting?: {region:string; asOf:string; regions?:string[]} | null;
  routingAvailable: boolean;
  safetyAvailable: boolean;
  corridorMeters: number;
  disclaimer: string;
  routes: RouteOption[];
  message?: string;
  mode?: TravelMode;          // the travel mode interpreted from the request
  modeExact?: boolean;        // false when the router fell back to driving (e.g. walk unsupported)
}

// A real point-of-interest from OpenStreetMap (or the seed list when no
// coordinates are supplied). phone/is_open_24_7 are null when OSM has no such
// tag — they are never invented. There is no fabricated rating.
export interface Facility {
  id: string;
  name: string;
  category: 'Police' | 'Hospitals' | 'Metro' | 'Railway' | 'Pharmacies' | 'Clinics' | 'Bus Stops' | 'Petrol Stations' | string;
  address: string | null;
  phone?: string | null;
  distance_km: number;
  lat: number;
  lng: number;
  opening_hours?: string | null;
  is_open_24_7: boolean | null;
  source?: string;
}

export interface FacilityResult {
  asOf?: string;
  facilities: Facility[];
  source: string;        // 'openstreetmap' | 'seed'
  available: boolean;    // false when live data could not be fetched
  degraded: boolean;     // true when a live query failed (show honest notice)
}

export type UserRole = 'user' | 'admin' | 'super_admin';

export interface Announcement {
  id: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'critical';
  status: 'draft' | 'published';
  createdBy?: { id: string | null; name: string };
  createdAt: number;
  updatedAt?: number;
  publishedAt?: number | null;
}

export interface AppNotification {
  id: string;
  announcementId: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: number;
  read: boolean;
}

export interface TrustedContact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  is_active: boolean;
  avatar?: string;
  created_at?: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  avatar_url: string;
  emergency_notes: string;
  home_address: string;
  work_address: string;
  battery_level: number;
  status: string;
  settings?: {
    night_mode: boolean;
    offline_maps: boolean;
    voice_guidance: boolean;
    auto_share_on_sos: boolean;
    vibration_alert: boolean;
  };
}

export interface LiveSession {
  id: string;
  user_name: string;
  user_phone?: string;
  avatar_url: string;
  current_lat: number;
  current_lng: number;
  current_address: string;
  destination_name: string;
  destination_lat: number;
  destination_lng: number;
  battery_percent: number;
  is_active: boolean;
  sharing_duration: string;
  started_at: string;
  updated_at: string;
  expires_in_hours: number;
  waypoints?: [number, number][];
}

export interface SOSEvent {
  id: string;
  user_name: string;
  timestamp: string;
  lat: number;
  lng: number;
  location_name: string;
  status: 'ACTIVE' | 'RESOLVED' | 'CANCELLED';
  // Count of active trusted contacts the user has (not a claim any were messaged).
  trusted_contacts_count: number;
}

// --- Phase 5: saved routes & personalization --------------------------------

// A place as the client sends it when creating/updating saved data.
export interface PlaceInput {
  label?: string;
  name?: string;
  address?: string;
  lat?: number;
  lng?: number;
}

// A stored place (favourite, home, work) as the backend returns it.
export interface SavedPlace {
  label: string;
  address: string;
  lat: number | null;
  lng: number | null;
  updated_at?: string;
}

export interface FavoritePlace extends SavedPlace {
  id: string;
  created_at: string;
}

export interface SavedRoute {
  id: string;
  label: string;
  origin: SavedPlace;
  destination: SavedPlace;
  mode: TravelMode | string;
  created_at: string;
}

export interface RecentSearch {
  query: string;
  lat: number | null;
  lng: number | null;
  searched_at: string;
}

export interface JourneyEntry {
  id: string;
  origin: SavedPlace;
  destination: SavedPlace;
  mode: TravelMode | string;
  distance_km: number | null;
  started_at: string | null;
  ended_at: string | null;
}

export interface Preferences {
  notifications: {
    safeArrival: boolean;
    checkInReminders: boolean;
    announcements: boolean;
    routeDeviation: boolean;
  };
  emergencyContacts: {
    autoNotifyOnSos: boolean;
    notifyOnSafeArrival: boolean;
    priorityOrder: string[];
  };
  privacy: {
    saveJourneyHistory: boolean;
    saveRecentSearches: boolean;
    shareLocationHistory: boolean;
  };
}

export interface Personalization {
  savedRoutes: SavedRoute[];
  favoritePlaces: FavoritePlace[];
  recentSearches: RecentSearch[];
  places: { home: SavedPlace | null; work: SavedPlace | null };
  journeyHistory: JourneyEntry[];
  preferences: Preferences;
}
