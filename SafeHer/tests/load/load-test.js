import http from 'k6/http';
import { check, group, sleep } from 'k6';

const BASE = __ENV.SAFEHER_BASE_URL || 'http://localhost:5000';
const API = `${BASE}/api`;

// Load profile: ramp to 10 virtual users, hold, ramp down.
export const options = {
  stages: [
    { duration: '5s', target: 5 },
    { duration: '10s', target: 10 },
    { duration: '5s', target: 0 }
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],      // <1% of requests may fail
    http_req_duration: ['p(95)<1500'],   // 95% of requests under 1.5s
    checks: ['rate>0.99']                // >99% of checks must pass
  }
};

const GET_ENDPOINTS = [
  '/health', '/profile', '/contacts', '/alerts', '/facilities',
  '/facilities/nearby', '/routes', '/routes/calculate', '/admin/metrics',
  '/admin/users', '/admin/facilities', '/admin/zones', '/admin/health',
  '/admin/logs', '/admin/audit', '/auth/email-status'
];

export default function () {
  group('GET endpoints under load', () => {
    for (const path of GET_ENDPOINTS) {
      const res = http.get(`${API}${path}`);
      check(res, {
        [`GET ${path} -> 200`]: (r) => r.status === 200,
        [`GET ${path} responds < 1.5s`]: (r) => r.timings.duration < 1500
      });
    }
  });

  group('Write endpoints under load', () => {
    const login = http.post(`${API}/auth/login`, JSON.stringify({ email: 'load@test.com', password: 'x' }), {
      headers: { 'Content-Type': 'application/json' }
    });
    check(login, {
      'POST /auth/login -> 200': (r) => r.status === 200,
      'POST /auth/login returns a token': (r) => (r.json() || {}).token !== undefined
    });

    const facilities = http.get(`${API}/facilities`);
    check(facilities, {
      'facilities payload has success=true': (r) => (r.json() || {}).success === true,
      'facilities payload has a list': (r) => Array.isArray((r.json() || {}).facilities)
    });

    const health = http.get(`${API}/health`);
    check(health, {
      'health status is ok': (r) => (r.json() || {}).status === 'ok',
      'health has a timestamp': (r) => typeof (r.json() || {}).time === 'string'
    });

    const alerts = http.get(`${API}/alerts`);
    check(alerts, {
      'alerts payload has an alerts array': (r) => Array.isArray((r.json() || {}).alerts),
      'alerts response time < 1s': (r) => r.timings.duration < 1000
    });
  });

  sleep(1);
}
