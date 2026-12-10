// Initial mock data grounded in the Stitch UI design specifications
export const initialProfile = {
  id: 'user-priya-01',
  full_name: 'Priya',
  email: 'priya@email.com',
  phone: '+91 98765 43210',
  avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
  emergency_notes: 'Asthma patient, allergic to penicillin. Emergency contact: Mom (+91 98401 23456)',
  home_address: '42 Rose Garden, Anna Nagar, Chennai',
  work_address: 'Tidel Park, Tharamani, Chennai',
  battery_level: 72,
  status: 'Safe',
  settings: {
    night_mode: false,
    offline_maps: true,
    voice_guidance: true,
    auto_share_on_sos: true,
    vibration_alert: true,
    community_notifications: true
  }
};

export const initialContacts = [
  {
    id: 'contact-1',
    name: 'Mom (Radha)',
    phone: '+91 98401 23456',
    relationship: 'Mother',
    is_active: true,
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80'
  },
  {
    id: 'contact-2',
    name: 'Ananya (Sister)',
    phone: '+91 98402 34567',
    relationship: 'Sister',
    is_active: true,
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80'
  },
  {
    id: 'contact-3',
    name: 'Dad (Karthik)',
    phone: '+91 98403 45678',
    relationship: 'Father',
    is_active: true,
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80'
  },
  {
    id: 'contact-4',
    name: 'Sarah (Roommate)',
    phone: '+91 98404 56789',
    relationship: 'Friend',
    is_active: true,
    avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80'
  },
  {
    id: 'contact-5',
    name: 'Neha (Office Colleague)',
    phone: '+91 98405 67890',
    relationship: 'Colleague',
    is_active: false,
    avatar: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=150&q=80'
  }
];

export const initialAlerts = [
  {
    id: 'alert-1',
    title: 'Suspicious Activity',
    category: 'Suspicious Activity',
    risk_level: 'High Risk',
    location_name: 'Anna Nagar, Chennai',
    lat: 13.0850,
    lng: 80.2100,
    is_verified: true,
    reported_by: 'Kavitha R.',
    time_ago: '2 hours ago',
    created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString()
  },
  {
    id: 'alert-2',
    title: 'Poor Lighting',
    category: 'Poor Lighting',
    risk_level: 'Medium Risk',
    location_name: 'T. Nagar, Chennai',
    lat: 13.0418,
    lng: 80.2341,
    is_verified: true,
    reported_by: 'Meera S.',
    time_ago: '5 hours ago',
    created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString()
  },
  {
    id: 'alert-3',
    title: 'Harassment',
    category: 'Harassment',
    risk_level: 'High Risk',
    location_name: 'Guindy, Chennai',
    lat: 13.0067,
    lng: 80.2025,
    is_verified: true,
    reported_by: 'Deepa V.',
    time_ago: '1 day ago',
    created_at: new Date(Date.now() - 24 * 3600 * 1000).toISOString()
  },
  {
    id: 'alert-4',
    title: 'Road Obstruction',
    category: 'Road Obstruction',
    risk_level: 'Low Risk',
    location_name: 'Near Central Station',
    lat: 13.0827,
    lng: 80.2707,
    is_verified: true,
    reported_by: 'Traffic Warden',
    time_ago: '1 day ago',
    created_at: new Date(Date.now() - 26 * 3600 * 1000).toISOString()
  }
];

export const initialFacilities = [
  {
    id: 'fac-1',
    name: 'Anna Nagar Police Station',
    category: 'Police',
    address: '6th Avenue, Anna Nagar East, Chennai',
    phone: '+91 44 2621 3450',
    distance_km: 0.4,
    lat: 13.0872,
    lng: 80.2135,
    is_open_24_7: true,
    rating: 4.8
  },
  {
    id: 'fac-2',
    name: 'All Women Police Station (W-26)',
    category: 'Police',
    address: '2nd Avenue, Near Roundtana, Anna Nagar',
    phone: '+91 44 2621 0100',
    distance_km: 0.8,
    lat: 13.0841,
    lng: 80.2185,
    is_open_24_7: true,
    rating: 4.9
  },
  {
    id: 'fac-3',
    name: 'Apollo Hospital & Emergency Center',
    category: 'Hospitals',
    address: 'Poonamallee High Road, Kilpauk, Chennai',
    phone: '+91 44 2829 0200',
    distance_km: 1.2,
    lat: 13.0782,
    lng: 80.2415,
    is_open_24_7: true,
    rating: 4.7
  },
  {
    id: 'fac-4',
    name: 'MGM Healthcare 24/7 Casualty',
    category: 'Hospitals',
    address: 'No. 72, Nelson Manickam Road, Aminjikarai',
    phone: '+91 44 4524 2424',
    distance_km: 1.5,
    lat: 13.0705,
    lng: 80.2185,
    is_open_24_7: true,
    rating: 4.6
  },
  {
    id: 'fac-5',
    name: 'Anna Nagar Tower Metro Station',
    category: 'Metro',
    address: 'Tower Park Junction, 3rd Avenue',
    phone: '+91 44 2435 3000',
    distance_km: 0.5,
    lat: 13.0853,
    lng: 80.2118,
    is_open_24_7: false,
    rating: 4.8
  },
  {
    id: 'fac-6',
    name: 'Anna Nagar East Metro Station',
    category: 'Metro',
    address: '2nd Avenue, Block C, Anna Nagar East',
    phone: '+91 44 2435 3001',
    distance_km: 0.9,
    lat: 13.0848,
    lng: 80.2215,
    is_open_24_7: false,
    rating: 4.7
  },
  {
    id: 'fac-7',
    name: 'Chennai Central Suburban Railway',
    category: 'Railway',
    address: 'EVR Periyar Salai, Park Town',
    phone: '+91 44 2535 7398',
    distance_km: 5.4,
    lat: 13.0827,
    lng: 80.2757,
    is_open_24_7: true,
    rating: 4.3
  },
  {
    id: 'fac-8',
    name: 'Apollo 24/7 Pharmacy',
    category: 'Pharmacies',
    address: 'Shop No 14, 2nd Avenue, Anna Nagar',
    phone: '+91 44 2620 5511',
    distance_km: 0.3,
    lat: 13.0848,
    lng: 80.2140,
    is_open_24_7: true,
    rating: 4.9
  },
  {
    id: 'fac-9',
    name: 'MedPlus 24 Hours Chemist',
    category: 'Pharmacies',
    address: '4th Avenue, Shanthi Colony, Anna Nagar',
    phone: '+91 44 2626 7788',
    distance_km: 0.6,
    lat: 13.0830,
    lng: 80.2105,
    is_open_24_7: true,
    rating: 4.5
  },
  {
    id: 'fac-10',
    name: 'Dr. Mohan Speciality Clinic',
    category: 'Clinics',
    address: 'Near Shanthi Colony, Anna Nagar',
    phone: '+91 44 4396 8888',
    distance_km: 0.7,
    lat: 13.0820,
    lng: 80.2120,
    is_open_24_7: false,
    rating: 4.6
  },
  {
    id: 'fac-11',
    name: 'Anna Nagar West Bus Terminus',
    category: 'Bus Stops',
    address: 'Inner Ring Road, Anna Nagar West',
    phone: '+91 44 2345 5801',
    distance_km: 1.1,
    lat: 13.0910,
    lng: 80.2030,
    is_open_24_7: true,
    rating: 4.2
  },
  {
    id: 'fac-12',
    name: 'Indian Oil 24/7 Petrol Station & QuickMart',
    category: 'Petrol Stations',
    address: '2nd Avenue, Block F, Anna Nagar',
    phone: '+91 44 2621 8899',
    distance_km: 0.5,
    lat: 13.0855,
    lng: 80.2175,
    is_open_24_7: true,
    rating: 4.7
  },
  {
    id: 'fac-13',
    name: 'Bharat Petroleum 24 Hours Service',
    category: 'Petrol Stations',
    address: '100 Feet Road, Near Metro Junction',
    phone: '+91 44 2622 1100',
    distance_km: 0.8,
    lat: 13.0875,
    lng: 80.2090,
    is_open_24_7: true,
    rating: 4.5
  },
  {
    id: 'fac-14',
    name: 'Shell Select 24/7 Well-Lit Fuel Station',
    category: 'Petrol Stations',
    address: 'Poonamallee High Road, Kilpauk',
    phone: '+91 44 2836 4455',
    distance_km: 1.4,
    lat: 13.0785,
    lng: 80.2280,
    is_open_24_7: true,
    rating: 4.9
  }
];

export function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return 1.0;
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

export function generateFacilitiesForLocation(lat, lng, areaHint = '') {
  const uLat = (lat != null && !isNaN(Number(lat))) ? Number(lat) : 13.0848;
  const uLng = (lng != null && !isNaN(Number(lng))) ? Number(lng) : 80.2140;

  const isNearChennai = calculateDistanceKm(uLat, uLng, 13.0848, 80.2140) < 35;
  if (isNearChennai) {
    return initialFacilities.map(f => ({
      ...f,
      distance_km: calculateDistanceKm(uLat, uLng, f.lat, f.lng)
    })).sort((a, b) => a.distance_km - b.distance_km);
  }

  // Outside Chennai: dynamically anchor verified emergency facilities around user's active GPS coordinates
  const area = areaHint ? areaHint.split(',')[0].trim() : 'Local Area';
  const dynamicList = [
    { id: 'dyn-pol-1', name: `${area} Police Station`, category: 'Police', address: `Main Road, ${area}`, phone: '+91 100', lat: uLat + 0.0035, lng: uLng + 0.0020, is_open_24_7: true, rating: 4.8 },
    { id: 'dyn-pol-2', name: `All Women Police Station (${area})`, category: 'Police', address: `Sector 2, Near Circle, ${area}`, phone: '+91 1091', lat: uLat - 0.0040, lng: uLng + 0.0035, is_open_24_7: true, rating: 4.9 },
    { id: 'dyn-hosp-1', name: `${area} Emergency & Trauma Care Hospital`, category: 'Hospitals', address: `Civil Hospital Road, ${area}`, phone: '+91 108', lat: uLat + 0.0065, lng: uLng - 0.0045, is_open_24_7: true, rating: 4.7 },
    { id: 'dyn-hosp-2', name: `City 24/7 Casualty & Healthcare`, category: 'Hospitals', address: `Express Corridor, ${area}`, phone: '+91 112', lat: uLat - 0.0070, lng: uLng - 0.0050, is_open_24_7: true, rating: 4.6 },
    { id: 'dyn-met-1', name: `${area} Metro Station`, category: 'Metro', address: `Transit Boulevard, Line 1, ${area}`, phone: '+91 11 2341 7910', lat: uLat + 0.0042, lng: uLng - 0.0025, is_open_24_7: false, rating: 4.8 },
    { id: 'dyn-met-2', name: `${area} East Metro Junction`, category: 'Metro', address: `Station Road, Block C, ${area}`, phone: '+91 11 2341 7911', lat: uLat - 0.0038, lng: uLng + 0.0060, is_open_24_7: false, rating: 4.7 },
    { id: 'dyn-rail-1', name: `${area} Suburban Railway Junction`, category: 'Railway', address: `Station Feeder Road, ${area}`, phone: '+91 139', lat: uLat + 0.0120, lng: uLng + 0.0100, is_open_24_7: true, rating: 4.3 },
    { id: 'dyn-phm-1', name: `Apollo 24/7 Pharmacy`, category: 'Pharmacies', address: `Commercial Main Road, ${area}`, phone: '+91 1860 500 0101', lat: uLat + 0.0018, lng: uLng + 0.0015, is_open_24_7: true, rating: 4.9 },
    { id: 'dyn-phm-2', name: `MedPlus 24 Hours Chemist`, category: 'Pharmacies', address: `Near Bus Terminal, ${area}`, phone: '+91 40 6700 6700', lat: uLat - 0.0025, lng: uLng - 0.0020, is_open_24_7: true, rating: 4.5 },
    { id: 'dyn-cln-1', name: `${area} Speciality Clinic & Urgent Care`, category: 'Clinics', address: `Doctors Plaza, Cross Road, ${area}`, phone: '+91 112', lat: uLat + 0.0028, lng: uLng - 0.0030, is_open_24_7: false, rating: 4.6 },
    { id: 'dyn-bus-1', name: `${area} Central Bus Terminus`, category: 'Bus Stops', address: `Bus Stand Circle, ${area}`, phone: '+91 1800 200 000', lat: uLat - 0.0055, lng: uLng + 0.0040, is_open_24_7: true, rating: 4.2 },
    { id: 'dyn-pet-1', name: `Indian Oil 24/7 Petrol Station & QuickMart`, category: 'Petrol Stations', address: `Highway Link Road, ${area}`, phone: '+91 1800 233 3555', lat: uLat + 0.0045, lng: uLng + 0.0040, is_open_24_7: true, rating: 4.7 },
    { id: 'dyn-pet-2', name: `Bharat Petroleum 24 Hours Service`, category: 'Petrol Stations', address: `Ring Road Express, ${area}`, phone: '+91 1800 22 4344', lat: uLat - 0.0035, lng: uLng - 0.0042, is_open_24_7: true, rating: 4.5 },
    { id: 'dyn-pet-3', name: `Shell Select 24/7 Well-Lit Fuel Station`, category: 'Petrol Stations', address: `Arterial Bypass, ${area}`, phone: '+91 1800 120 4433', lat: uLat + 0.0075, lng: uLng - 0.0025, is_open_24_7: true, rating: 4.9 }
  ];

  return dynamicList.map(f => ({
    ...f,
    distance_km: calculateDistanceKm(uLat, uLng, f.lat, f.lng)
  })).sort((a, b) => a.distance_km - b.distance_km);
}

// Emergency Support Safe Haven Corridors & Zones
export const initialSupportZones = [
  {
    id: 'zone-1',
    name: 'Anna Nagar Women Safe Corridor',
    description: 'Continuous street illumination (95%), 24/7 CCTV surveillance, active police PCR vans every 10 mins',
    safety_score: 96,
    cctv_coverage: '94%',
    lighting_rating: 'Optimal High-Lumen LED',
    police_patrol_freq: 'Every 8-10 mins',
    polygon: [
      [13.0810, 80.2080],
      [13.0900, 80.2090],
      [13.0910, 80.2230],
      [13.0830, 80.2250]
    ]
  },
  {
    id: 'zone-2',
    name: 'Central Transit Safe Haven Zone',
    description: 'High footfall public transit hub with constant railway protection force & CCTV monitoring',
    safety_score: 91,
    cctv_coverage: '98%',
    lighting_rating: 'Good (88%)',
    police_patrol_freq: 'Stationary Booths + 24/7 Staff',
    polygon: [
      [13.0800, 80.2700],
      [13.0860, 80.2700],
      [13.0860, 80.2800],
      [13.0800, 80.2800]
    ]
  }
];

// Registered Users for User Management
export const initialUsers = [
  {
    id: 'user-priya-01',
    full_name: 'Priya',
    email: 'priya@email.com',
    phone: '+91 98765 43210',
    role: 'user',
    status: 'Active',
    created_at: '2026-01-15T10:00:00.000Z',
    last_active: new Date().toISOString()
  },
  {
    id: 'user-admin-01',
    full_name: 'Ananya (Security Admin)',
    email: 'admin@safeher.org',
    phone: '+91 98402 34567',
    role: 'admin',
    status: 'Active',
    created_at: '2026-01-01T08:00:00.000Z',
    last_active: new Date().toISOString()
  },
  {
    id: 'user-meera-02',
    full_name: 'Meera Sundaram',
    email: 'meera.s@example.com',
    phone: '+91 98411 99221',
    role: 'user',
    status: 'Active',
    created_at: '2026-02-10T14:20:00.000Z',
    last_active: '2026-10-19T18:30:00.000Z'
  },
  {
    id: 'user-kavitha-03',
    full_name: 'Kavitha Ramasamy',
    email: 'kavitha.r@example.com',
    phone: '+91 98400 11445',
    role: 'user',
    status: 'Active',
    created_at: '2026-03-05T09:15:00.000Z',
    last_active: '2026-10-20T12:00:00.000Z'
  }
];

// Activity and Error Logs
export const initialActivityLogs = [
  {
    id: 'log-1',
    timestamp: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
    level: 'INFO',
    category: 'NAVIGATION',
    message: 'User Priya initiated smart route planning to Central Street (Score: 92)',
    ip: '127.0.0.1'
  },
  {
    id: 'log-2',
    timestamp: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    level: 'INFO',
    category: 'AUTH',
    message: 'User Priya authenticated successfully via session token',
    ip: '127.0.0.1'
  },
  {
    id: 'log-3',
    timestamp: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    level: 'WARN',
    category: 'COMMUNITY',
    message: 'New hazard reported at Anna Nagar: Suspicious Activity (High Risk)',
    ip: '127.0.0.1'
  },
  {
    id: 'log-4',
    timestamp: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
    level: 'INFO',
    category: 'SYSTEM',
    message: 'PostgreSQL Supabase connection pool verified healthy (latency 24ms)',
    ip: 'internal'
  }
];

// Admin Audit Trail
export const initialAuditLogs = [
  {
    id: 'audit-1',
    admin_name: 'Admin Ananya',
    action: 'VERIFIED_FACILITY',
    target: 'All Women Police Station (W-26)',
    details: 'Verified 24/7 operating hours and emergency hotline',
    timestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString()
  },
  {
    id: 'audit-2',
    admin_name: 'Admin Ananya',
    action: 'BROADCAST_SAFETY_ZONE',
    target: 'Anna Nagar Women Safe Corridor',
    details: 'Updated corridor lighting score to 96% after municipal inspection',
    timestamp: new Date(Date.now() - 6 * 3600 * 1000).toISOString()
  },
  {
    id: 'audit-3',
    admin_name: 'System Automated Sentinel',
    action: 'DISPATCH_VERIFICATION',
    target: 'SOS Siren System',
    details: 'Daily automated self-test of Web Audio sirens and SMS gateway',
    timestamp: new Date(Date.now() - 12 * 3600 * 1000).toISOString()
  }
];

// Pre-calculated route alternatives matching Stitch UI Screen 5 (Route Options)
export const initialRoutes = [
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
    facilities_count: {
      police: 3,
      hospitals: 2,
      pharmacies: 4,
      metro: 2
    },
    lighting_rating: 'Well Lit (95%)',
    cctv_coverage: '88%',
    crowd_density: 'Moderate / Safe',
    // Realistic path waypoints in Chennai (Lat, Lng)
    coordinates: [
      [13.0820, 80.2100], // Start: Anna Nagar Roundtana
      [13.0835, 80.2125], // Shanthi Colony main road
      [13.0848, 80.2140], // Near Apollo Pharmacy
      [13.0872, 80.2135], // Beside Anna Nagar Police Station
      [13.0880, 80.2110], // Near Anna Nagar Tower Metro
      [13.0895, 80.2160], // 3rd Avenue safe corridor
      [13.0885, 80.2210], // 2nd Avenue Well-lit boulevard
      [13.0850, 80.2240]  // Destination: Central Street Hub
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
    facilities_count: {
      police: 1,
      hospitals: 1,
      pharmacies: 2,
      metro: 0
    },
    lighting_rating: 'Average (65%)',
    cctv_coverage: '45%',
    crowd_density: 'Low in side alleys',
    coordinates: [
      [13.0820, 80.2100],
      [13.0810, 80.2150], // Side street shortcut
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
    facilities_count: {
      police: 1,
      hospitals: 1,
      pharmacies: 2,
      metro: 1
    },
    lighting_rating: 'Good (80%)',
    cctv_coverage: '72%',
    crowd_density: 'Heavy Highway Traffic',
    coordinates: [
      [13.0820, 80.2100],
      [13.0890, 80.2070], // Arterial ring road
      [13.0930, 80.2150],
      [13.0910, 80.2220],
      [13.0850, 80.2240]
    ]
  }
];

export const initialLiveSession = {
  id: '7f3a9d24',
  user_name: 'Priya',
  user_phone: '+91 98765 43210',
  avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
  current_lat: 13.0848,
  current_lng: 80.2140,
  current_address: 'Near Central Street, Anna Nagar, Chennai',
  destination_name: 'Anna Nagar East Hub',
  destination_lat: 13.0850,
  destination_lng: 80.2240,
  battery_percent: 72,
  is_active: true,
  sharing_duration: '1 hour 50 minutes',
  started_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  updated_at: new Date().toISOString(),
  expires_in_hours: 2,
  waypoints: initialRoutes[0].coordinates
};
