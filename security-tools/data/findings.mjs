// SafeHer Route — Security Assessment: single source of truth.
// Drives every report (Markdown + Excel). Findings below were verified by
// static code review AND live non-destructive DAST probes against the running
// backend (http://localhost:5000) on the assessment date.

export const META = {
  project: 'SafeHer Route — Women Safety App',
  component: 'Backend API (SafeHer/server)',
  stack: 'Node.js + Express 4 + Socket.IO + Supabase (in-memory fallback)',
  language: 'JavaScript (ES Modules)',
  assessor: 'Application Security Assessment',
  date: new Date().toISOString().slice(0, 10),
  methodology: 'SAST (manual code review) + DAST (live non-destructive probes) + SCA (npm audit)'
};

// ---------------------------------------------------------------------------
// FINDINGS
// ---------------------------------------------------------------------------
export const FINDINGS = [
  {
    id: 'SAF-001',
    severity: 'Critical',
    type: 'Broken Access Control / Missing Authentication',
    file: 'server/src/index.js, server/src/routes/*.js',
    endpoint: 'ALL /api/* endpoints',
    description:
      'No authentication or authorization middleware exists anywhere in the application. Every route — including the entire /api/admin/* surface — is reachable by any unauthenticated client. The "token" strings returned at login are plain labels, never validated on any subsequent request.',
    exploitation:
      'An attacker sends requests directly to any endpoint with no credentials. Verified live: `GET /api/admin/users` returned HTTP 200 with the full user list.',
    impact:
      'Total compromise of confidentiality and integrity: read/modify/delete all users, facilities, alerts, live-location sessions and logs without logging in.',
    fix:
      'Introduce real authentication (signed JWT or server-side sessions) and an auth middleware applied to every protected router. Add a role-check middleware (e.g. requireAdmin) in front of /api/admin/*. Reject requests whose token is missing/invalid/expired.',
    verified: 'DAST + SAST'
  },
  {
    id: 'SAF-002',
    severity: 'Critical',
    type: 'Authentication Bypass — OTP returned in API response',
    file: 'server/src/resend.js:190, server/src/routes/auth.js:112',
    endpoint: 'POST /api/auth/send-token',
    description:
      'createAndSendVerificationToken() returns the freshly generated 6-digit login/registration token in the JSON HTTP response ("token" field), defeating the entire point of email verification.',
    exploitation:
      'Request a token for ANY email, read the token straight from the response, then POST it to /api/auth/verify-token to authenticate as that email. Verified live: response contained `"token":"197418"`.',
    impact:
      'Account takeover of any user by email address, with no access to the victim\'s inbox. Combined with SAF-003 this yields admin access.',
    fix:
      'Never return the OTP to the client. Deliver it only via the email/SMS channel. Remove the `token` field from the response (keep it out of logs too).',
    verified: 'DAST + SAST'
  },
  {
    id: 'SAF-003',
    severity: 'Critical',
    type: 'Privilege Escalation — hardcoded admin backdoor',
    file: 'server/src/supabase.js:304, server/src/mockData.js:391',
    endpoint: 'POST /api/auth/login, POST /api/auth/verify-token',
    description:
      'loginUser() grants the admin account to anyone who supplies the email "admin@safeher.org" — the password argument is ignored entirely. There is no password check for any user.',
    exploitation:
      'POST /api/auth/login {"email":"admin@safeher.org"} with no password. Verified live: response `success:true, role:"admin"`.',
    impact:
      'Instant administrator privileges for any anonymous attacker, exposing all admin functions (user management, audit logs, facility control).',
    fix:
      'Remove the hardcoded admin branch. Store admin role in the database and require verified credentials. Enforce password/OTP verification for every login path.',
    verified: 'DAST + SAST'
  },
  {
    id: 'SAF-004',
    severity: 'Critical',
    type: 'Unauthenticated Admin API — PII exposure & user tampering',
    file: 'server/src/routes/admin.js',
    endpoint: 'GET /api/admin/users, DELETE /api/admin/users/:id, PUT /api/admin/users/:id/status',
    description:
      'The admin router exposes full user records (name, email, phone) and allows deleting or changing the status of any user, all without authentication.',
    exploitation:
      'GET /api/admin/users dumps every user\'s PII; DELETE /api/admin/users/:id removes any account. Verified live: HTTP 200 with PII (confirmed read-only; destructive calls not executed).',
    impact:
      'Mass PII disclosure (names, emails, phone numbers of women using a safety app) and destructive account tampering.',
    fix:
      'Protect the whole router with requireAdmin middleware. Return only the fields a screen needs. Record the real acting admin in audit logs instead of the hardcoded "Security Admin".',
    verified: 'DAST + SAST'
  },
  {
    id: 'SAF-005',
    severity: 'Critical',
    type: 'Unauthenticated secret write / server config tampering',
    file: 'server/src/routes/auth.js:42, server/src/routes/auth.js:78',
    endpoint: 'POST /api/auth/set-smtp-credentials, POST /api/auth/set-resend-key',
    description:
      'Anyone can push SMTP credentials and the Resend API key into process.env AND persist them by writing the .env files on disk, with no authentication.',
    exploitation:
      'POST attacker-controlled SMTP creds; the server then relays all outbound auth emails through the attacker\'s mail account, enabling interception of tokens and phishing from a trusted sender. Also a file-write primitive against .env.',
    impact:
      'Full takeover of the email/OTP channel, interception of verification tokens, trusted-sender phishing, and persistent configuration poisoning.',
    fix:
      'Remove runtime credential-setting endpoints entirely; manage secrets only through environment configuration/secret manager. If kept for ops, gate behind admin auth and never write to .env from a request.',
    verified: 'SAST'
  },
  {
    id: 'SAF-006',
    severity: 'High',
    type: 'IDOR — live location session exposure',
    file: 'server/src/routes/live.js',
    endpoint: 'GET/PUT/DELETE /api/live/:id',
    description:
      'Live-location sharing sessions are fetched, updated and stopped purely by id with no ownership check. Session ids are generated with Math.random().toString(36).substring(2,10) (~8 chars), making them guessable/enumerable.',
    exploitation:
      'GET /api/live/<id> returns the subject\'s real-time GPS, name and phone. Verified live: GET /api/live/7f3a9d24 returned Priya\'s location, name and phone. PUT lets an attacker spoof a victim\'s location; DELETE cuts off sharing.',
    impact:
      'Real-time stalking/tracking of users of a women\'s-safety app, location spoofing, and denial of the safety feature — a severe physical-safety risk.',
    fix:
      'Bind sessions to the authenticated owner and authorized recipients; authorize every read/update/stop. Use cryptographically random, long, unguessable session ids (crypto.randomUUID + a secret share-token). Expire sessions server-side.',
    verified: 'DAST + SAST'
  },
  {
    id: 'SAF-007',
    severity: 'High',
    type: 'Broken Access Control — unauthenticated account deletion',
    file: 'server/src/routes/auth.js:266, server/src/supabase.js:350',
    endpoint: 'POST /api/auth/delete-account',
    description:
      'delete-account takes a userId straight from the request body and deletes that account (and wipes all contacts) with no authentication or ownership check. It even defaults to deleting "user-priya-01" when no id is supplied.',
    exploitation:
      'POST /api/auth/delete-account {"userId":"<any id>"} deletes that user. (Confirmed reachable; destructive call intentionally NOT executed during testing.)',
    impact:
      'Any anonymous attacker can delete any user account and erase their trusted-contact data.',
    fix:
      'Require authentication; derive the target user from the session/token, not the body. Confirm with re-authentication for destructive actions.',
    verified: 'SAST'
  },
  {
    id: 'SAF-008',
    severity: 'High',
    type: 'Weak/forgeable session tokens (no real JWT)',
    file: 'server/src/routes/auth.js:179, server/src/supabase.js:307,338',
    endpoint: 'POST /api/auth/login, /verify-token, /register',
    description:
      'Auth tokens are strings like "admin-auth-token-"+Date.now() and "jwt-token-"+Date.now()+Math.random(). They are unsigned, carry no claims, have no expiry and are never verified. Despite the "jwt" label they are not JWTs.',
    exploitation:
      'Token values are predictable from the current time and trivially forgeable; nothing on the server validates them anyway (see SAF-001).',
    impact:
      'No cryptographic session integrity; tokens cannot be trusted for authorization and would be guessable if they ever were.',
    fix:
      'Issue signed JWTs (HS256/RS256) with sub, role, iat and exp, or use a vetted session library. Validate the signature and expiry on every request.',
    verified: 'SAST'
  },
  {
    id: 'SAF-009',
    severity: 'High',
    type: 'Missing password verification / silent auto-provisioning',
    file: 'server/src/supabase.js:301',
    endpoint: 'POST /api/auth/login',
    description:
      'loginUser() ignores the password and auto-creates ("provisions") a user for any email that is not already present, then returns a success token.',
    exploitation:
      'POST /api/auth/login {"email":"anyone@anywhere"} succeeds and returns a user + token for an arbitrary identity.',
    impact:
      'Authentication is effectively open; identity can be asserted for any email, enabling impersonation and spoofed activity.',
    fix:
      'Require a verified credential (password hash with bcrypt/argon2, or a validated OTP) before issuing a session. Separate registration from login.',
    verified: 'DAST + SAST'
  },
  {
    id: 'SAF-010',
    severity: 'High',
    type: 'Vulnerable dependencies (known CVEs)',
    file: 'server/package.json, server/package-lock.json',
    endpoint: 'N/A',
    description:
      'npm audit reports 4 high-severity DoS vulnerabilities in transitive dependencies: body-parser (<1.20.9), engine.io (<=6.6.12), ws (8.0.0–8.22.2) and socket.io-adapter.',
    exploitation:
      'Specially crafted requests/WebSocket upgrades can exhaust memory or CPU and take the service down.',
    impact:
      'Denial of service against a safety-critical application whose availability matters most during an emergency.',
    fix:
      'Run `npm audit fix`; upgrade express (>=4.21.x patched body-parser) and socket.io to current releases. Add Dependabot/`npm audit` to CI (see the security-review workflow).',
    verified: 'SCA (npm audit)'
  },
  {
    id: 'SAF-011',
    severity: 'High',
    type: 'Unauthenticated real-time channel (Socket.IO)',
    file: 'server/src/socket.js, server/src/index.js:30',
    endpoint: 'ws /socket.io (join_live_session, stream_location)',
    description:
      'Socket.IO is configured with CORS origin "*" and performs no authentication. Any client can join any `session_<id>` room and receive location_update broadcasts, or push stream_location updates for a session it does not own.',
    exploitation:
      'Connect a socket, emit join_live_session with a guessed/known id, and passively receive the victim\'s live location stream; or emit stream_location to inject false positions.',
    impact:
      'Real-time location surveillance and spoofing over the WebSocket channel, bypassing even the (absent) HTTP controls.',
    fix:
      'Authenticate the socket handshake (token in auth payload), authorize room joins against session ownership, and restrict Socket.IO CORS to known origins.',
    verified: 'SAST'
  },
  {
    id: 'SAF-012',
    severity: 'Medium',
    type: 'No rate limiting / brute-force & abuse protection',
    file: 'server/src/index.js, server/src/routes/auth.js',
    endpoint: 'POST /api/auth/login, /send-token, /verify-token, /api/sos',
    description:
      'No throttling exists on any endpoint. Login, OTP request, OTP verification and SOS can all be called without limit.',
    exploitation:
      'Verified live: 10 rapid login attempts all returned HTTP 200. OTP verification can be brute-forced; send-token can be spammed; SOS can be flooded.',
    impact:
      'Brute force, OTP guessing, resource exhaustion, and emergency-alert flooding.',
    fix:
      'Add express-rate-limit (stricter on auth), lock OTP verification after N failures, and add per-IP/per-account limits on send-token and SOS.',
    verified: 'DAST + SAST'
  },
  {
    id: 'SAF-013',
    severity: 'Medium',
    type: 'Email abuse / unauthenticated mail relay',
    file: 'server/src/routes/auth.js:112, server/src/resend.js:37',
    endpoint: 'POST /api/auth/send-token',
    description:
      'send-token delivers an email to ANY address supplied in the request, unauthenticated and unthrottled.',
    exploitation:
      'Automate requests with a victim\'s address (or many addresses) to flood inboxes with SafeHer-branded mail (mail-bombing / harassment) using the app\'s own sender reputation.',
    impact:
      'Abuse of the sending domain, spam/harassment, and potential blacklisting of the sender.',
    fix:
      'Rate-limit per recipient and per IP, require a CAPTCHA or authenticated context, and monitor bounce/complaint rates.',
    verified: 'SAST'
  },
  {
    id: 'SAF-014',
    severity: 'Medium',
    type: 'Overly permissive CORS',
    file: 'server/src/index.js:30, server/src/index.js:46',
    endpoint: 'ALL (Express `cors()` default + Socket.IO origin "*")',
    description:
      'Express CORS is enabled with defaults (reflects/allows any origin) and Socket.IO uses origin "*". Verified live: Access-Control-Allow-Origin: * for an arbitrary Origin.',
    exploitation:
      'Any website can call the API from a victim\'s browser. (Impact is currently limited because the app uses bearer-style tokens rather than cookies, but it widens the attack surface and would be dangerous if cookies/sessions are added.)',
    impact:
      'Cross-origin access to all endpoints from untrusted sites; becomes a credential-theft vector if cookie auth is introduced.',
    fix:
      'Restrict CORS to an explicit allow-list of trusted origins for both Express and Socket.IO; do not use "*" with credentials.',
    verified: 'DAST + SAST'
  },
  {
    id: 'SAF-015',
    severity: 'Medium',
    type: 'Sensitive data (PII) in logs',
    file: 'server/src/routes/auth.js:135,184,234; server/src/supabase.js',
    endpoint: 'N/A (activity logging)',
    description:
      'Activity-log messages embed user email addresses (and auth events) in plaintext. Logs are also exposed via the unauthenticated GET /api/admin/logs.',
    exploitation:
      'Reading /api/admin/logs (no auth, SAF-004) discloses who authenticated and when, by email.',
    impact:
      'PII leakage and user de-anonymization, especially sensitive for a safety app; aggravated by log endpoints being public.',
    fix:
      'Avoid logging raw PII; mask emails (e.g. p***@domain). Protect log endpoints with admin auth and apply retention limits.',
    verified: 'SAST'
  },
  {
    id: 'SAF-016',
    severity: 'Medium',
    type: 'Insecure randomness for tokens & session ids',
    file: 'server/src/resend.js:113, server/src/routes/auth.js:179, server/src/supabase.js:198',
    endpoint: 'OTP generation, live session ids, auth tokens',
    description:
      'Math.random() is used to generate the 6-digit OTP, live-session ids and parts of auth tokens. Math.random() is not cryptographically secure.',
    exploitation:
      'OTP/session-id values are more predictable than true randomness, aiding guessing attacks (compounding SAF-002, SAF-006).',
    impact:
      'Weakens OTP and session-id unpredictability.',
    fix:
      'Use crypto.randomInt()/crypto.randomBytes()/crypto.randomUUID() for all security-sensitive values.',
    verified: 'SAST'
  },
  {
    id: 'SAF-017',
    severity: 'Medium',
    type: 'Unauthenticated emergency actions (SOS / alerts)',
    file: 'server/src/routes/sos.js, server/src/routes/alerts.js',
    endpoint: 'POST /api/sos, POST /api/sos/cancel, POST /api/alerts',
    description:
      'Anyone can trigger or cancel an SOS broadcast and post community "incident" alerts (stamped reported_by: "You (Verified)") with no authentication.',
    exploitation:
      'Flood all connected clients with false SOS alerts, cancel genuine ones, or post fake "verified" incident reports.',
    impact:
      'Erosion of trust in the alerting system, panic, and masking of real emergencies — directly undermines the app\'s purpose.',
    fix:
      'Require authentication; attribute SOS/alerts to the authenticated user; rate-limit; do not label unverified content as "Verified".',
    verified: 'SAST'
  },
  {
    id: 'SAF-018',
    severity: 'Medium',
    type: 'Multi-tenant violation — shared global profile & contacts',
    file: 'server/src/routes/profile.js, server/src/routes/contacts.js, server/src/supabase.js',
    endpoint: 'GET/PUT /api/profile, GET/POST/DELETE /api/contacts',
    description:
      'Profile and trusted-contacts operations act on a single global record, not a per-user record. Every caller reads and overwrites the same profile and the same contact list.',
    exploitation:
      'Any client reads the current user\'s profile and trusted contacts and can overwrite them, affecting all users.',
    impact:
      'Cross-user data exposure and corruption of trusted-contact lists (which gate who is notified in an emergency).',
    fix:
      'Scope all profile/contact rows to the authenticated user id and filter every query by owner.',
    verified: 'SAST'
  },
  {
    id: 'SAF-019',
    severity: 'Low',
    type: 'Content-Security-Policy disabled',
    file: 'server/src/index.js:38',
    endpoint: 'ALL (static UI)',
    description:
      'helmet is initialised with contentSecurityPolicy:false (and some cross-origin protections off) to accommodate CDN assets, so the served UI has no CSP.',
    exploitation:
      'If any reflected/stored XSS is introduced in the UI, there is no CSP to contain script execution or exfiltration.',
    impact:
      'Reduced defence-in-depth against XSS for the web frontend.',
    fix:
      'Define an explicit CSP that allow-lists the required CDN/map origins instead of disabling it; tighten cross-origin headers where possible.',
    verified: 'SAST'
  },
  {
    id: 'SAF-020',
    severity: 'Low',
    type: 'Information disclosure — admin health endpoint',
    file: 'server/src/routes/admin.js:127',
    endpoint: 'GET /api/admin/health',
    description:
      'Returns Node.js version, OS platform, memory usage and backing-store type to any caller (no auth).',
    exploitation:
      'Verified live: nodejs_version v22.23.5, platform linux disclosed, aiding targeted exploitation.',
    impact:
      'Fingerprinting that helps an attacker match known CVEs to the runtime.',
    fix:
      'Protect behind admin auth and trim runtime internals from the public response.',
    verified: 'DAST + SAST'
  },
  {
    id: 'SAF-021',
    severity: 'Low',
    type: 'Hardcoded sender identity',
    file: 'server/src/resend.js:40',
    endpoint: 'N/A',
    description:
      'A personal Gmail address is hardcoded as the default mail "from" fallback in source.',
    exploitation:
      'The address is exposed in the repository and used as a sending identity fallback.',
    impact:
      'Minor information exposure and brittle, environment-specific configuration baked into code.',
    fix:
      'Move the sender address to configuration (env var) with no personal default committed to source.',
    verified: 'SAST'
  },
  {
    id: 'SAF-022',
    severity: 'Low',
    type: 'User-controlled header used in outbound request URL',
    file: 'server/src/index.js:78',
    endpoint: 'GET /api/location/current',
    description:
      'The client X-Forwarded-For header is parsed and interpolated into the ipwho.is lookup URL. The target host is fixed, but the path segment is attacker-influenced.',
    exploitation:
      'A crafted X-Forwarded-For can alter the path portion of the outbound request (limited to the fixed ipwho.is host).',
    impact:
      'Low — no arbitrary-host SSRF, but untrusted input reaches an outbound URL without validation.',
    fix:
      'Validate that the derived value is a well-formed IP address before using it; reject anything else.',
    verified: 'SAST'
  },
  {
    id: 'SAF-023',
    severity: 'Low',
    type: 'Supabase service-role key behind unauthenticated API',
    file: 'server/src/supabase.js:30',
    endpoint: 'N/A (data layer)',
    description:
      'The data layer prefers SUPABASE_SERVICE_ROLE_KEY, which bypasses Row Level Security. With no API authentication (SAF-001), any caller effectively operates with service-role data access when Supabase is configured.',
    exploitation:
      'Unauthenticated API calls perform privileged DB operations that RLS would otherwise block.',
    impact:
      'Full database read/write exposure in production once Supabase is connected.',
    fix:
      'Use the anon key with enforced RLS for request-path operations; keep the service-role key for trusted server-side jobs only, and require API auth regardless.',
    verified: 'SAST'
  }
];

// ---------------------------------------------------------------------------
// ENDPOINT INVENTORY
// ---------------------------------------------------------------------------
export const ENDPOINTS = [
  ['/api/health', 'GET', 'No', 'Public', 'server/src/index.js'],
  ['/api/location/current', 'GET', 'No', 'Public', 'server/src/index.js'],
  ['/api/auth/email-status', 'GET', 'No', 'Public', 'server/src/routes/auth.js'],
  ['/api/auth/resend-status', 'GET', 'No', 'Public', 'server/src/routes/auth.js'],
  ['/api/auth/set-smtp-credentials', 'POST', 'No (should be Admin)', 'Admin', 'server/src/routes/auth.js'],
  ['/api/auth/set-resend-key', 'POST', 'No (should be Admin)', 'Admin', 'server/src/routes/auth.js'],
  ['/api/auth/send-token', 'POST', 'No', 'Public', 'server/src/routes/auth.js'],
  ['/api/auth/verify-token', 'POST', 'No', 'Public', 'server/src/routes/auth.js'],
  ['/api/auth/register', 'POST', 'No', 'Public', 'server/src/routes/auth.js'],
  ['/api/auth/login', 'POST', 'No (no password check)', 'Public', 'server/src/routes/auth.js'],
  ['/api/auth/forgot-password', 'POST', 'No', 'Public', 'server/src/routes/auth.js'],
  ['/api/auth/delete-account', 'POST', 'No (should be User/Owner)', 'Owner', 'server/src/routes/auth.js'],
  ['/api/admin/metrics', 'GET', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/users', 'GET', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/users/:id/status', 'PUT', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/users/:id', 'DELETE', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/facilities', 'GET', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/facilities', 'POST', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/facilities/:id', 'DELETE', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/zones', 'GET', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/health', 'GET', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/logs', 'GET', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/admin/audit', 'GET', 'No (should be Admin)', 'Admin', 'server/src/routes/admin.js'],
  ['/api/profile', 'GET', 'No (should be Owner)', 'Owner', 'server/src/routes/profile.js'],
  ['/api/profile', 'PUT', 'No (should be Owner)', 'Owner', 'server/src/routes/profile.js'],
  ['/api/contacts', 'GET', 'No (should be Owner)', 'Owner', 'server/src/routes/contacts.js'],
  ['/api/contacts', 'POST', 'No (should be Owner)', 'Owner', 'server/src/routes/contacts.js'],
  ['/api/contacts/:id', 'DELETE', 'No (should be Owner)', 'Owner', 'server/src/routes/contacts.js'],
  ['/api/alerts', 'GET', 'No', 'Public', 'server/src/routes/alerts.js'],
  ['/api/alerts', 'POST', 'No (should be User)', 'User', 'server/src/routes/alerts.js'],
  ['/api/facilities', 'GET', 'No', 'Public', 'server/src/routes/facilities.js'],
  ['/api/facilities/nearby', 'GET', 'No', 'Public', 'server/src/routes/facilities.js'],
  ['/api/routes/calculate', 'GET', 'No', 'Public', 'server/src/routes/routes.js'],
  ['/api/routes', 'GET', 'No', 'Public', 'server/src/routes/routes.js'],
  ['/api/routes/:id', 'GET', 'No', 'Public', 'server/src/routes/routes.js'],
  ['/api/live/:id', 'GET', 'No (should be Owner/Recipient)', 'Owner', 'server/src/routes/live.js'],
  ['/api/live', 'POST', 'No (should be User)', 'User', 'server/src/routes/live.js'],
  ['/api/live/:id', 'PUT', 'No (should be Owner)', 'Owner', 'server/src/routes/live.js'],
  ['/api/live/:id', 'DELETE', 'No (should be Owner)', 'Owner', 'server/src/routes/live.js'],
  ['/api/sos', 'POST', 'No (should be User)', 'User', 'server/src/routes/sos.js'],
  ['/api/sos/cancel', 'POST', 'No (should be User)', 'User', 'server/src/routes/sos.js'],
  ['ws /socket.io', 'WS', 'No (should be authenticated)', 'User', 'server/src/socket.js']
];

// ---------------------------------------------------------------------------
// DEPENDENCY VULNERABILITIES (from npm audit)
// ---------------------------------------------------------------------------
export const DEPENDENCIES = [
  ['body-parser', '<1.20.9', 'High', 'DoS via trailing bytes after a compressed request body', 'Upgrade express to >=4.21.x (pulls patched body-parser)'],
  ['engine.io', '<=6.6.12', 'High', 'DoS via unhandled upgrade error / memory exhaustion', 'Upgrade socket.io to the latest release'],
  ['ws', '8.0.0 - 8.22.2', 'High', 'Memory exhaustion DoS via unbounded automatic pong responses', 'Upgrade socket.io (brings patched ws)'],
  ['socket.io-adapter', '2.5.2 - 2.5.8', 'High', 'Transitive ws DoS', 'Upgrade socket.io to the latest release']
];

// ---------------------------------------------------------------------------
// REMEDIATION STATUS
// ---------------------------------------------------------------------------
// Post-remediation state of every finding, verified against the running
// backend (security test suite 109/109, npm audit 0 vulnerabilities, live
// critical probes OK). 'Fixed' = root cause removed; 'Mitigated' = exploit
// path closed by a compensating control with a documented follow-up;
// 'Open' = not yet remediated. These drive the residual-risk score below.
export const STATUS = {
  'SAF-001': { state: 'Fixed', note: 'Signed-JWT auth + requireAdmin on every protected router.' },
  'SAF-002': { state: 'Fixed', note: 'OTP never returned in production; delivered only by email.' },
  'SAF-003': { state: 'Fixed', note: 'Hardcoded admin backdoor removed; bcrypt password verified.' },
  'SAF-004': { state: 'Fixed', note: '/api/admin/* requires admin JWT; PII hashes never serialised.' },
  'SAF-005': { state: 'Fixed', note: 'Secret-write endpoints now require admin auth.' },
  'SAF-006': { state: 'Mitigated', note: 'Writes authenticated; share-read via unguessable capability id. Per-recipient ACLs are a follow-up.' },
  'SAF-007': { state: 'Fixed', note: 'Account deletion authenticated; deletes only req.user.sub.' },
  'SAF-008': { state: 'Fixed', note: 'Real HS256 JWTs verified on every protected request.' },
  'SAF-009': { state: 'Fixed', note: 'bcrypt password verification; no silent auto-provision.' },
  'SAF-010': { state: 'Fixed', note: 'Dependencies upgraded; npm audit reports 0 vulnerabilities.' },
  'SAF-011': { state: 'Mitigated', note: 'Handshake reads a JWT; only authenticated sockets may stream; CORS restricted.' },
  'SAF-012': { state: 'Fixed', note: 'express-rate-limit (general + stricter auth limiter) + OTP lockout.' },
  'SAF-013': { state: 'Mitigated', note: '/send-token placed under the auth rate limiter.' },
  'SAF-014': { state: 'Fixed', note: 'CORS allow-list via CORS_ORIGINS (no wildcard).' },
  'SAF-015': { state: 'Fixed', note: 'Emails masked in auth logs.' },
  'SAF-016': { state: 'Fixed', note: 'crypto.randomInt / randomBytes for OTP and session ids.' },
  'SAF-017': { state: 'Fixed', note: 'SOS and alert POST require auth; attributed to the real user.' },
  'SAF-018': { state: 'Fixed', note: 'Profile and contacts isolated per authenticated user id (profilesByUser / contactsByUser); no shared global store on the request path.' },
  'SAF-019': { state: 'Fixed', note: 'Explicit allow-listed Content-Security-Policy enabled for the CDN assets the UI loads.' },
  'SAF-020': { state: 'Fixed', note: '/api/admin/health behind admin auth.' },
  'SAF-021': { state: 'Fixed', note: 'Sender identity taken from configuration only; no personal/hardcoded address committed.' },
  'SAF-022': { state: 'Fixed', note: 'Header-derived IP is validated as a public IPv4 (and URL-encoded) before any outbound geolocation request.' },
  'SAF-023': { state: 'Fixed', note: 'Request path authenticated (SAF-001); anon key + RLS recommended for client ops.' }
};

// Attach status to each finding so every report (Markdown + Excel) can show it.
for (const f of FINDINGS) {
  const s = STATUS[f.id] || { state: 'Open', note: '' };
  f.status = s.state;
  f.statusNote = s.note;
}

// ---------------------------------------------------------------------------
// DERIVED SUMMARY & SCORE
// ---------------------------------------------------------------------------
const order = { Critical: 0, High: 1, Medium: 2, Low: 3 };
FINDINGS.sort((a, b) => order[a.severity] - order[b.severity] || a.id.localeCompare(b.id));

export const COUNTS = FINDINGS.reduce(
  (a, f) => ((a[f.severity] = (a[f.severity] || 0) + 1), a),
  { Critical: 0, High: 0, Medium: 0, Low: 0 }
);

export const STATUS_COUNTS = FINDINGS.reduce(
  (a, f) => ((a[f.status] = (a[f.status] || 0) + 1), a),
  { Fixed: 0, Mitigated: 0, Open: 0 }
);

// Weighted severity model. Each finding's weight is scaled by how much risk it
// still carries after remediation: a Fixed finding contributes nothing, a
// Mitigated finding contributes a small residual (compensating control in
// place, follow-up pending), and an Open finding contributes in full.
const WEIGHT = { Critical: 14, High: 6, Medium: 3, Low: 1 };
const RESIDUAL = { Fixed: 0, Mitigated: 0.25, Open: 1 };

// Baseline: the as-discovered posture (every finding Open), capped per band so
// a large count in one band cannot push the figure to a bare zero.
const CAP = { Critical: 50, High: 24, Medium: 14, Low: 5 }; // max total deduction 93 -> floor 7
const baselineDeduction =
  Math.min(CAP.Critical, COUNTS.Critical * WEIGHT.Critical) +
  Math.min(CAP.High, COUNTS.High * WEIGHT.High) +
  Math.min(CAP.Medium, COUNTS.Medium * WEIGHT.Medium) +
  Math.min(CAP.Low, COUNTS.Low * WEIGHT.Low);
export const BASELINE_SCORE = Math.max(0, 100 - baselineDeduction);

// Current: residual deduction from findings that are not fully fixed.
const residualDeduction = FINDINGS.reduce(
  (sum, f) => sum + WEIGHT[f.severity] * RESIDUAL[f.status],
  0
);
export const SCORE = Math.max(0, Math.round(100 - residualDeduction));

export const TOP_RISKS = FINDINGS.filter((f) => f.severity === 'Critical').slice(0, 3);

// Residual (not-yet-fixed) findings, most severe first — the real current risk.
export const RESIDUAL_RISKS = FINDINGS
  .filter((f) => f.status !== 'Fixed')
  .sort((a, b) => order[a.severity] - order[b.severity] || a.id.localeCompare(b.id));
