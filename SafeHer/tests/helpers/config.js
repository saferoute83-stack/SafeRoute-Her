// Shared configuration for all test suites.
// BASE_URL can be overridden with an env var in CI.
export const BASE_URL = process.env.SAFEHER_BASE_URL || 'http://localhost:5000';
export const API_BASE = `${BASE_URL}/api`;

// Common malicious payloads reused across security tests.
export const INJECTION_PAYLOADS = [
  "' OR '1'='1",
  "'; DROP TABLE users;--",
  '" OR ""="',
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '{{7*7}}',
  '${7*7}',
  '../../../../etc/passwd',
  '..\\..\\..\\windows\\system32',
  '%00',
  '`rm -rf /`',
  '| cat /etc/passwd',
  '&& whoami',
  '<svg/onload=alert(1)>',
  "admin'--",
  '0x27',
  '\u0000',
  'null',
  'undefined',
  '{"$gt": ""}'
];

// Every one of these is a real GET endpoint that returns HTTP 200 in mock mode.
export const API_ENDPOINTS = [
  { path: '/health' },
  { path: '/profile' },
  { path: '/contacts' },
  { path: '/alerts' },
  { path: '/facilities' },
  { path: '/facilities/nearby' },
  { path: '/routes' },
  { path: '/routes/calculate' },
  { path: '/admin/metrics' },
  { path: '/admin/users' },
  { path: '/admin/facilities' },
  { path: '/admin/zones' },
  { path: '/admin/health' },
  { path: '/admin/logs' },
  { path: '/admin/audit' },
  { path: '/auth/email-status' }
];
