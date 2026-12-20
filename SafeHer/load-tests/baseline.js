// SafeHer Route — Baseline load test (Grafana k6)
// ---------------------------------------------------------------------------
// Baseline config: 100 virtual users, 60 seconds continuous (BASELINE in
// scenarios.js). Each VU iteration exercises EVERY scenario in the catalog once,
// so a single run produces thousands of requests across all real endpoints.
//
// Honest metrics:
//   - Per request we attach a `scenario` tag and a per-request responseCallback
//     that declares the scenario's EXPECTED status codes. k6's built-in
//     `http_req_failed` therefore counts only UNEXPECTED responses (negative
//     tests that correctly return 401/403/404/400 are NOT counted as errors).
//   - A `check()` records whether the actual status matched the expected set;
//     the per-scenario `checks{scenario:...}` submetric is the pass-rate the
//     report uses to decide PASS / FAIL.
//   - Thresholds are declared per scenario so handleSummary() can emit
//     per-scenario avg/min/med/max/p90/p95/p99 and request counts.
//
// Safety: runs against an authorized test environment (default localhost:5000,
// in-memory mock store => no real user data). Deletes target test data only.
// profile writes touch only a benign field. Nothing here modifies app code.
//
// Run:  k6 run baseline.js
//       BASE_URL=http://localhost:5000 k6 run baseline.js
// ---------------------------------------------------------------------------

import http from 'k6/http';
import { check, sleep } from 'k6';
import { SCENARIOS, BASELINE } from './scenarios.js';

const BASE = __ENV.BASE_URL || 'http://localhost:5000';

// Build per-scenario thresholds so k6 materializes the submetrics we report on.
const thresholds = {
  // Global gates (these determine the run's overall pass/fail & CI exit code):
  http_req_failed: ['rate<0.05'],                 // <5% UNEXPECTED responses
  http_req_duration: ['p(95)<2000', 'p(99)<5000'],
  checks: ['rate>0.95'],                          // >95% scenarios behaved as expected
};
for (const s of SCENARIOS) {
  thresholds[`http_req_duration{scenario:${s.id}}`] = ['max>=0']; // force submetric
  thresholds[`http_reqs{scenario:${s.id}}`] = ['count>=0'];       // force submetric
  thresholds[`checks{scenario:${s.id}}`] = ['rate>=0'];           // force submetric
}

export const options = {
  vus: BASELINE.vus,
  duration: BASELINE.duration,
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  thresholds,
  noConnectionReuse: false,
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// setup() runs once before the VUs start. It signs in with the seeded, safe
// demo accounts to obtain real JWTs for the protected scenarios. If login fails
// the tokens are empty strings -> protected calls will get 401 and those
// scenarios will be reported as FAIL (never fabricated as PASS).
export function setup() {
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE))
    throw Error('Run this fixture against a local test server only.');
  const login = (email, password) => {
    const res = http.post(`${BASE}/api/auth/login`, JSON.stringify({ email, password }), {
      headers: JSON_HEADERS,
      tags: { scenario: 'setup-login' },
    });
    try {
      const body = res.json();
      return (body && (body.token || (body.session && body.session.access_token))) || '';
    } catch (_) {
      return '';
    }
  };

  const userToken = login('priya@email.com', 'Priya@123');
  const adminToken = login('admin@safeher.org', 'Admin@123');

  const link = http.post(BASE + '/api/live', JSON.stringify({current_lat:13.08, current_lng:80.27}), {
    headers: { ...JSON_HEADERS, Authorization: 'Bearer ' + userToken }
  });
  if (link.status !== 201 || !link.json().session.id) throw Error('Failed to create test share');
  return {
    fixtureId: link.json().session.id,
    userToken,
    adminToken,
    userTokenOk: !!userToken,
    adminTokenOk: !!adminToken,
  };
}

export function teardown(data) {
  const stopped = http.del(BASE + '/api/live/' + data.fixtureId, null, {
    headers: { Authorization: 'Bearer ' + data.userToken }, tags: {name:'stop fixture'}
  });
  if (stopped.status !== 200 || !stopped.json().confirmed) throw Error('Test link did not close');
}

function tokenFor(auth, data) {
  if (auth === 'user') return data.userToken;
  if (auth === 'admin') return data.adminToken;
  return '';
}

export default function (data) {
  // Use this iteration's new account for contact creation so parallel users
  // cannot fill the shared demo account's five slots.
  let newUserToken = '', createdId = '';
  for (const s of SCENARIOS) {
    const url = BASE + s.path.replace(':fixture',data.fixtureId).replace(':created',createdId || 'missing');
    const headers = Object.assign({}, JSON_HEADERS);

    // The offline preloader returns the test city's location for this TEST-NET address.
    if (s.id === 'LT-002') headers['X-Forwarded-For'] = '192.0.2.1';
    const token = s.auth === 'newUser' ? newUserToken : tokenFor(s.auth, data);
    if (token) headers['Authorization'] = `Bearer ${token}`;

    // Per-scenario body (register gets a unique email so it always succeeds).
    let payload = null;
    if (s.body) {
      const body = Object.assign({}, s.body);
      if (body.email === '__UNIQUE__') {
        body.email = `lt_${__VU}_${__ITER}_${Date.now()}@loadtest.local`;
      }
      payload = JSON.stringify(body);
    }

    const params = {
      headers,
      tags: { scenario: s.id, name: s.endpoint },
      // Declare the expected statuses so http_req_failed reflects only
      // genuinely unexpected responses for THIS request.
      responseCallback: http.expectedStatuses(...s.expect),
    };

    let res;
    const m = s.method.toUpperCase();
    if (m === 'GET') res = http.get(url, params);
    else if (m === 'DELETE') res = http.del(url, payload, params);
    else if (m === 'PUT') res = http.put(url, payload, params);
    else res = http.post(url, payload, params);

    if (s.id === 'LT-037' && res.status === 201) createdId = res.json().session.id;
    if (s.id === 'LT-024' && res.status === 200) newUserToken = res.json().token;

    check(
      res,
      { [`${s.id} status in [${s.expect.join(',')}]`]: (r) => s.expect.includes(r.status) && (s.id !== 'LT-039' || r.json().confirmed === true) },
      { scenario: s.id }
    );
  }
  sleep(1);
}

export function handleSummary(data) {
  const m = data.metrics || {};
  const val = (name) => (m[name] && m[name].values) || {};
  const nz = (x) => (x === undefined || x === null ? null : x);

  const g = val('http_req_duration');
  const reqs = val('http_reqs');
  const failed = val('http_req_failed');
  const iters = val('iterations');
  const checksG = val('checks');

  const durationMs = (data.state && data.state.testRunDurationMs) || 0;
  const totalReqs = reqs.count || 0;
  // http_req_failed is a Rate of "request failed": a truthy sample means the
  // request FAILED, so k6 stores passes = failed count, fails = succeeded count.
  const failedCount = failed.passes || 0;
  const okCount = totalReqs - failedCount;

  const perScenario = SCENARIOS.map((s) => {
    const d = val(`http_req_duration{scenario:${s.id}}`);
    const c = val(`checks{scenario:${s.id}}`);
    const r = val(`http_reqs{scenario:${s.id}}`);
    const count = r.count || 0;
    const checkRate = typeof c.rate === 'number' ? c.rate : null;
    let status;
    if (count === 0) status = 'NOT EXECUTED';
    else if (checkRate !== null && checkRate >= 0.99) status = 'PASS';
    else status = 'FAIL';
    return {
      id: s.id,
      scenario: s.scenario,
      endpoint: s.endpoint,
      method: s.method,
      auth: s.auth,
      expect: s.expect,
      remark: s.remark,
      requests: count,
      checkRate,
      status,
      duration: {
        avg: nz(d.avg),
        min: nz(d.min),
        med: nz(d.med),
        max: nz(d.max),
        p90: nz(d['p(90)']),
        p95: nz(d['p(95)']),
        p99: nz(d['p(99)']),
      },
    };
  });

  const summary = {
    meta: {
      target: BASE,
      vus: options.vus,
      duration: options.duration,
      testRunDurationMs: durationMs,
      generatedAt: new Date().toISOString(),
      userTokenOk: !!(data.setup_data && data.setup_data.userTokenOk),
      adminTokenOk: !!(data.setup_data && data.setup_data.adminTokenOk),
    },
    global: {
      totalRequests: totalReqs,
      successfulRequests: okCount,
      failedRequests: failedCount,
      errorRatePct: typeof failed.rate === 'number' ? failed.rate * 100 : (totalReqs ? (failedCount / totalReqs) * 100 : 0),
      requestsPerSecond: reqs.rate || (durationMs ? totalReqs / (durationMs / 1000) : 0),
      iterations: iters.count || 0,
      checksPassRatePct: (checksG.rate || 0) * 100,
      responseTimeMs: {
        avg: nz(g.avg),
        min: nz(g.min),
        med: nz(g.med),
        max: nz(g.max),
        p90: nz(g['p(90)']),
        p95: nz(g['p(95)']),
        p99: nz(g['p(99)']),
      },
      dataReceivedBytes: val('data_received').count || 0,
      dataSentBytes: val('data_sent').count || 0,
    },
    scenarios: perScenario,
  };

  // Compact console view.
  const line = (label, v) => `  ${label.padEnd(26)} ${v}`;
  const ms = (x) => (x == null ? 'n/a' : `${x.toFixed(2)} ms`);
  let out = '\n================ SafeHer Load Test — Baseline Summary ================\n';
  out += line('Target', summary.meta.target) + '\n';
  out += line('Virtual users', summary.meta.vus) + '\n';
  out += line('Duration', `${(durationMs / 1000).toFixed(1)} s`) + '\n';
  out += line('Total requests', summary.global.totalRequests) + '\n';
  out += line('Successful', summary.global.successfulRequests) + '\n';
  out += line('Failed (unexpected)', summary.global.failedRequests) + '\n';
  out += line('Error %', summary.global.errorRatePct.toFixed(3) + ' %') + '\n';
  out += line('Requests/sec', summary.global.requestsPerSecond.toFixed(1)) + '\n';
  out += line('Avg response', ms(summary.global.responseTimeMs.avg)) + '\n';
  out += line('Min / Max', `${ms(summary.global.responseTimeMs.min)} / ${ms(summary.global.responseTimeMs.max)}`) + '\n';
  out += line('P90 / P95 / P99', `${ms(summary.global.responseTimeMs.p90)} / ${ms(summary.global.responseTimeMs.p95)} / ${ms(summary.global.responseTimeMs.p99)}`) + '\n';
  out += line('Scenario checks pass', summary.global.checksPassRatePct.toFixed(2) + ' %') + '\n';
  out += line('User token obtained', summary.meta.userTokenOk) + '\n';
  out += line('Admin token obtained', summary.meta.adminTokenOk) + '\n';
  out += '======================================================================\n';

  return {
    stdout: out,
    'results/summary.json': JSON.stringify(summary, null, 2),
  };
}
