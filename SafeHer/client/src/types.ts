export type ScreenType =
  | 'auth'
  | 'landing'
  | 'home'
  | 'routes'
  | 'navigation'
  | 'share'
  | 'recipient1'
  | 'recipient2'
  | 'alerts'
  | 'facilities'
  | 'sos'
  | 'profile'
  | 'admin';

export interface RouteOption {
  id: string;
  name: string;
  type: 'recommended' | 'shortest' | 'fastest';
  is_recommended: boolean;
  tag: string | null;
  tagline: string;
  distance_km: number;
  duration_min: number;
  safety_score: number;
  facilities_count: {
    police: number;
    hospitals: number;
    pharmacies: number;
    metro: number;
  };
  lighting_rating: string;
  cctv_coverage: string;
  crowd_density: string;
  coordinates: [number, number][];
}

export interface CommunityAlert {
  id: string;
  title: string;
  category: 'Harassment' | 'Suspicious Activity' | 'Poor Lighting' | 'Road Obstruction' | string;
  risk_level: 'High Risk' | 'Medium Risk' | 'Low Risk';
  location_name: string;
  lat: number;
  lng: number;
  is_verified: boolean;
  reported_by?: string;
  time_ago?: string;
  details?: string;
  created_at: string;
}

export interface Facility {
  id: string;
  name: string;
  category: 'Police' | 'Hospitals' | 'Metro' | 'Railway' | 'Pharmacies' | 'Clinics' | 'Bus Stops' | 'Petrol Stations' | string;
  address: string;
  phone?: string;
  distance_km: number;
  lat: number;
  lng: number;
  is_open_24_7: boolean;
  rating: number;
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
    community_notifications: boolean;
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
  status: 'ACTIVE' | 'DISPATCHED' | 'RESOLVED' | 'CANCELLED';
  notified_contacts_count: number;
}
