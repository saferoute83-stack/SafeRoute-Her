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

function signIn() {
  return http.post(`${API}/auth/login`, JSON.stringify({ email: 'priya@email.com', password: 'Priya@123' }), {
    headers: { 'Content-Type': 'application/json' }
  });
}

export function setup() {
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE))
    throw Error('Run this fixture against a local test server only.');
  const token = signIn().json().token;
  const link = http.post(API + '/live', JSON.stringify({current_lat:13.08,current_lng:80.27}), {
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  });
  if (link.status !== 201 || !link.json().session.id) throw Error('Failed to open local test link');
  return { token, id:link.json().session.id };
}

export function teardown(data) {
  const stopped = http.del(API + '/live/' + data.id, null, {
    headers:{ Authorization:'Bearer ' + data.token }, tags:{name:'stop fixture'}
  });
  if (stopped.status !== 200 || !stopped.json().confirmed) throw Error('Failed to close test link');
}

// Public, unauthenticated GET endpoints (protected routes now require a JWT and
// are load-tested separately below with a valid token).
const GET_ENDPOINTS = [
  '/health', '/auth/config', '/facilities?lat=13.08&lng=80.27', '/facilities/nearby?lat=13.08&lng=80.27',
  '/routes', '/routes/calculate?startLat=13.0848&startLng=80.2140&endLat=13.0850&endLng=80.2240', '/live/:fixture', '/facilities?lat=13.08&lng=80.27&category=Hospital'
];

export default function (data) {
  group('GET endpoints under load', () => {
    for (const path of GET_ENDPOINTS) {
      const res = http.get(API + path.replace(':fixture',data.id),{tags:{name:path}});
      check(res, {
        [`GET ${path} -> 200`]: (r) => r.status === 200,
        [`GET ${path} responds < 1.5s`]: (r) => r.timings.duration < 1500
      });
    }
  });

  group('Write endpoints under load', () => {
    // Log in with valid seeded demo credentials; the backend now requires a real password.
    const login = signIn();
    check(login, {
      'POST /auth/login -> 200': (r) => r.status === 200,
      'POST /auth/login returns a JWT': (r) => typeof (r.json() || {}).token === 'string'
    });

    const facilities = http.get(`${API}/facilities?lat=13.08&lng=80.27`);
    check(facilities, {
      'facilities payload has success=true': (r) => (r.json() || {}).success === true,
      'facilities payload has a list': (r) => Array.isArray((r.json() || {}).facilities)
    });

    const health = http.get(`${API}/health`);
    check(health, {
      'health status is ok': (r) => (r.json() || {}).status === 'ok',
      'health has a timestamp': (r) => typeof (r.json() || {}).time === 'string'
    });

    const notifications = http.get(API + '/notifications', {
      headers: { Authorization: 'Bearer ' + login.json().token }
    });
    check(notifications, {
      'notifications payload has a list': r => r.status === 200 && Array.isArray(r.json().notifications),
      'notifications response time < 1s': r => r.timings.duration < 1000
    });
  });

  sleep(1);
}
