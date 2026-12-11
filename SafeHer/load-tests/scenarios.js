// SafeHer Route — Load-test scenario catalog (single source of truth).
// Imported by BOTH the k6 script (baseline.js) and the report generator
// (generate-report.mjs). Pure data only — no Node/k6-specific imports.
//
// Every scenario maps to a REAL, implemented backend endpoint (verified against
// SafeHer/server/src/routes/*). `auth` selects which seeded test token is used.
// `expect` lists the acceptable HTTP status codes for the scenario (negative
// tests expect 4xx on purpose). `path` is the actual request path; `endpoint`
// is the human-readable label used in the report.
//
// Safe, non-destructive design:
//   - Deletes target a guaranteed-nonexistent id (no seeded data is removed).
//   - Profile updates only touch a benign field (battery).
//   - Runs against the in-memory mock store (no real database / user data).

const NX = 'lt-nonexistent-id'; // guaranteed no-match id for non-destructive deletes

export const SCENARIOS = [
  // ---------------- Public reads ----------------
  { id: 'LT-001', scenario: 'Health check under load', endpoint: '/api/health', path: '/api/health', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Liveness probe' },
  { id: 'LT-002', scenario: 'IP geolocation lookup', endpoint: '/api/location/current', path: '/api/location/current', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'External IP geo w/ fallback' },
  { id: 'LT-003', scenario: 'List all facilities', endpoint: '/api/facilities', path: '/api/facilities', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Default facility list' },
  { id: 'LT-004', scenario: 'Filter facilities by category', endpoint: '/api/facilities?category=Hospital', path: '/api/facilities?category=Hospital', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Category filter' },
  { id: 'LT-005', scenario: 'Search facilities by text', endpoint: '/api/facilities?search=police', path: '/api/facilities?search=police', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Text search' },
  { id: 'LT-006', scenario: 'Facilities near GPS coordinates', endpoint: '/api/facilities?lat&lng', path: '/api/facilities?lat=13.0878&lng=80.2785', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Dynamic GPS generation' },
  { id: 'LT-007', scenario: 'Nearby facilities endpoint', endpoint: '/api/facilities/nearby', path: '/api/facilities/nearby', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Dedicated nearby route' },
  { id: 'LT-008', scenario: 'Nearby facilities with GPS', endpoint: '/api/facilities/nearby?lat&lng', path: '/api/facilities/nearby?lat=13.0878&lng=80.2785', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'GPS nearby' },
  { id: 'LT-009', scenario: 'List route options', endpoint: '/api/routes', path: '/api/routes', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Static route options' },
  { id: 'LT-010', scenario: 'Route options with origin/destination', endpoint: '/api/routes?origin&destination', path: '/api/routes?origin=Anna%20Nagar&destination=Tidel%20Park', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Query params echoed' },
  { id: 'LT-011', scenario: 'Live route calculation (OSRM)', endpoint: '/api/routes/calculate', path: '/api/routes/calculate?startLat=13.0848&startLng=80.2140&endLat=13.0850&endLng=80.2240&destName=Office', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'External routing w/ fallback' },
  { id: 'LT-012', scenario: 'Get route by id', endpoint: '/api/routes/route-fastest', path: '/api/routes/route-fastest', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Existing route id' },
  { id: 'LT-013', scenario: 'Get route by invalid id', endpoint: '/api/routes/:bad', path: '/api/routes/does-not-exist', method: 'GET', auth: 'none', body: null, expect: [404], remark: 'Negative: unknown id' },
  { id: 'LT-014', scenario: 'List community alerts', endpoint: '/api/alerts', path: '/api/alerts', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Public alerts feed' },
  { id: 'LT-015', scenario: 'Filter alerts by category', endpoint: '/api/alerts?category=Harassment', path: '/api/alerts?category=Harassment', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Category filter' },
  { id: 'LT-016', scenario: 'Read live session (share link)', endpoint: '/api/live/:id', path: '/api/live/7f3a9d24', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Seeded share session' },
  { id: 'LT-017', scenario: 'Read nonexistent live session', endpoint: '/api/live/:bad', path: '/api/live/does-not-exist', method: 'GET', auth: 'none', body: null, expect: [404], remark: 'Negative: expired/unknown' },
  { id: 'LT-018', scenario: 'Email provider status', endpoint: '/api/auth/email-status', path: '/api/auth/email-status', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Config status' },
  { id: 'LT-019', scenario: 'Resend provider status', endpoint: '/api/auth/resend-status', path: '/api/auth/resend-status', method: 'GET', auth: 'none', body: null, expect: [200], remark: 'Config status alias' },

  // ---------------- Auth flows ----------------
  { id: 'LT-020', scenario: 'Valid user login', endpoint: '/api/auth/login', path: '/api/auth/login', method: 'POST', auth: 'none', body: { email: 'priya@email.com', password: 'Priya@123' }, expect: [200], remark: 'Seeded demo user' },
  { id: 'LT-021', scenario: 'Login with wrong password', endpoint: '/api/auth/login', path: '/api/auth/login', method: 'POST', auth: 'none', body: { email: 'priya@email.com', password: 'wrong-pass' }, expect: [401], remark: 'Negative: bad creds' },
  { id: 'LT-022', scenario: 'Login with missing fields', endpoint: '/api/auth/login', path: '/api/auth/login', method: 'POST', auth: 'none', body: { email: 'priya@email.com' }, expect: [400], remark: 'Negative: validation' },
  { id: 'LT-023', scenario: 'Valid admin login', endpoint: '/api/auth/login', path: '/api/auth/login', method: 'POST', auth: 'none', body: { email: 'admin@safeher.org', password: 'Admin@123' }, expect: [200], remark: 'Seeded demo admin' },
  { id: 'LT-024', scenario: 'Register new account', endpoint: '/api/auth/register', path: '/api/auth/register', method: 'POST', auth: 'none', body: { full_name: 'Load Tester', email: '__UNIQUE__', password: 'LoadT@123' }, expect: [200], remark: 'Unique email per request' },
  { id: 'LT-025', scenario: 'Register with missing name', endpoint: '/api/auth/register', path: '/api/auth/register', method: 'POST', auth: 'none', body: { email: 'noname@test.local' }, expect: [400], remark: 'Negative: validation' },
  { id: 'LT-026', scenario: 'Request email login token', endpoint: '/api/auth/send-token', path: '/api/auth/send-token', method: 'POST', auth: 'none', body: { email: 'priya@email.com', type: 'login' }, expect: [200], remark: 'OTP generation' },
  { id: 'LT-027', scenario: 'Request token with bad email', endpoint: '/api/auth/send-token', path: '/api/auth/send-token', method: 'POST', auth: 'none', body: { email: 'not-an-email' }, expect: [400], remark: 'Negative: validation' },
  { id: 'LT-028', scenario: 'Verify an incorrect token', endpoint: '/api/auth/verify-token', path: '/api/auth/verify-token', method: 'POST', auth: 'none', body: { email: 'priya@email.com', token: '000000' }, expect: [400], remark: 'Negative: wrong OTP' },
  { id: 'LT-029', scenario: 'Forgot password (valid email)', endpoint: '/api/auth/forgot-password', path: '/api/auth/forgot-password', method: 'POST', auth: 'none', body: { email: 'priya@email.com' }, expect: [200], remark: 'Generic success' },
  { id: 'LT-030', scenario: 'Forgot password (missing email)', endpoint: '/api/auth/forgot-password', path: '/api/auth/forgot-password', method: 'POST', auth: 'none', body: {}, expect: [400], remark: 'Negative: validation' },

  // ---------------- Protected (user token) ----------------
  { id: 'LT-031', scenario: 'Get own profile', endpoint: '/api/profile', path: '/api/profile', method: 'GET', auth: 'user', body: null, expect: [200], remark: 'Authenticated read' },
  { id: 'LT-032', scenario: 'Update profile (benign field)', endpoint: '/api/profile', path: '/api/profile', method: 'PUT', auth: 'user', body: { battery: 80 }, expect: [200], remark: 'Non-destructive update' },
  { id: 'LT-033', scenario: 'List trusted contacts', endpoint: '/api/contacts', path: '/api/contacts', method: 'GET', auth: 'user', body: null, expect: [200], remark: 'Authenticated read' },
  { id: 'LT-034', scenario: 'Add a trusted contact', endpoint: '/api/contacts', path: '/api/contacts', method: 'POST', auth: 'user', body: { name: 'LT Contact', phone: '+91 90000 00000', relationship: 'Friend' }, expect: [201], remark: 'Creates test contact' },
  { id: 'LT-035', scenario: 'Delete nonexistent contact', endpoint: '/api/contacts/:id', path: `/api/contacts/${NX}`, method: 'DELETE', auth: 'user', body: null, expect: [200], remark: 'Non-destructive (no match)' },
  { id: 'LT-036', scenario: 'Report a community alert', endpoint: '/api/alerts', path: '/api/alerts', method: 'POST', auth: 'user', body: { title: 'LT drill', category: 'Safety', location_name: 'Test Zone' }, expect: [201], remark: 'Creates test alert' },
  { id: 'LT-037', scenario: 'Start a live sharing session', endpoint: '/api/live', path: '/api/live', method: 'POST', auth: 'user', body: { user_name: 'LT', current_lat: 13.08, current_lng: 80.27 }, expect: [201], remark: 'Creates test session' },
  { id: 'LT-038', scenario: 'Update live session location', endpoint: '/api/live/:id', path: '/api/live/7f3a9d24', method: 'PUT', auth: 'user', body: { current_lat: 13.09, current_lng: 80.28, battery_percent: 70 }, expect: [200], remark: 'Updates seeded session' },
  { id: 'LT-039', scenario: 'Stop nonexistent live session', endpoint: '/api/live/:id', path: `/api/live/${NX}`, method: 'DELETE', auth: 'user', body: null, expect: [200], remark: 'Non-destructive (no match)' },
  { id: 'LT-040', scenario: 'Trigger emergency SOS', endpoint: '/api/sos', path: '/api/sos', method: 'POST', auth: 'user', body: { lat: 13.08, lng: 80.21, note: 'LOAD TEST — not a real emergency' }, expect: [201], remark: 'Test SOS event' },
  { id: 'LT-041', scenario: 'Cancel SOS', endpoint: '/api/sos/cancel', path: '/api/sos/cancel', method: 'POST', auth: 'user', body: {}, expect: [200], remark: 'Cancel broadcast' },

  // ---------------- Protected (admin token) ----------------
  { id: 'LT-042', scenario: 'Admin KPI metrics', endpoint: '/api/admin/metrics', path: '/api/admin/metrics', method: 'GET', auth: 'admin', body: null, expect: [200], remark: 'Dashboard metrics' },
  { id: 'LT-043', scenario: 'Admin list users', endpoint: '/api/admin/users', path: '/api/admin/users', method: 'GET', auth: 'admin', body: null, expect: [200], remark: 'Sanitized user list' },
  { id: 'LT-044', scenario: 'Admin list facilities', endpoint: '/api/admin/facilities', path: '/api/admin/facilities', method: 'GET', auth: 'admin', body: null, expect: [200], remark: 'Facility monitoring' },
  { id: 'LT-045', scenario: 'Admin support zones', endpoint: '/api/admin/zones', path: '/api/admin/zones', method: 'GET', auth: 'admin', body: null, expect: [200], remark: 'Support zones' },
  { id: 'LT-046', scenario: 'Admin system health', endpoint: '/api/admin/health', path: '/api/admin/health', method: 'GET', auth: 'admin', body: null, expect: [200], remark: 'Runtime health' },
  { id: 'LT-047', scenario: 'Admin activity logs', endpoint: '/api/admin/logs', path: '/api/admin/logs', method: 'GET', auth: 'admin', body: null, expect: [200], remark: 'Activity logs' },
  { id: 'LT-048', scenario: 'Admin audit logs', endpoint: '/api/admin/audit', path: '/api/admin/audit', method: 'GET', auth: 'admin', body: null, expect: [200], remark: 'Audit trail' },
  { id: 'LT-049', scenario: 'Admin add facility', endpoint: '/api/admin/facilities', path: '/api/admin/facilities', method: 'POST', auth: 'admin', body: { name: 'LT Facility', category: 'Police', address: 'Test' }, expect: [200], remark: 'Creates test facility' },
  { id: 'LT-050', scenario: 'Admin update nonexistent user status', endpoint: '/api/admin/users/:id/status', path: `/api/admin/users/${NX}/status`, method: 'PUT', auth: 'admin', body: { status: 'Active' }, expect: [404], remark: 'Negative: no match (non-destructive)' },
  { id: 'LT-051', scenario: 'Admin delete nonexistent facility', endpoint: '/api/admin/facilities/:id', path: `/api/admin/facilities/${NX}`, method: 'DELETE', auth: 'admin', body: null, expect: [200], remark: 'Non-destructive (no match)' },

  // ---------------- Authorization enforcement under load ----------------
  { id: 'LT-052', scenario: 'Profile without a token', endpoint: '/api/profile', path: '/api/profile', method: 'GET', auth: 'none', body: null, expect: [401], remark: 'AuthZ: 401 expected' },
  { id: 'LT-053', scenario: 'Contacts without a token', endpoint: '/api/contacts', path: '/api/contacts', method: 'GET', auth: 'none', body: null, expect: [401], remark: 'AuthZ: 401 expected' },
  { id: 'LT-054', scenario: 'Admin users without a token', endpoint: '/api/admin/users', path: '/api/admin/users', method: 'GET', auth: 'none', body: null, expect: [401], remark: 'AuthZ: 401 expected' },
  { id: 'LT-055', scenario: 'Admin users with a user token', endpoint: '/api/admin/users', path: '/api/admin/users', method: 'GET', auth: 'user', body: null, expect: [403], remark: 'AuthZ: 403 expected' },
  { id: 'LT-056', scenario: 'SOS without a token', endpoint: '/api/sos', path: '/api/sos', method: 'POST', auth: 'none', body: { lat: 13.08, lng: 80.21 }, expect: [401], remark: 'AuthZ: 401 expected' },
  { id: 'LT-057', scenario: 'Start live session without a token', endpoint: '/api/live', path: '/api/live', method: 'POST', auth: 'none', body: {}, expect: [401], remark: 'AuthZ: 401 expected' },
  { id: 'LT-058', scenario: 'Admin backdoor attempt (no password)', endpoint: '/api/auth/login', path: '/api/auth/login', method: 'POST', auth: 'none', body: { email: 'admin@safeher.org' }, expect: [400, 401], remark: 'Backdoor removed; must fail' }
];

export const BASELINE = { vus: 100, duration: '60s' };
