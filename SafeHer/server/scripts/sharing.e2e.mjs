// HTTP end-to-end test for the SOS location-sharing API.
// Requires a running backend. Example:
//   NODE_ENV=test PORT=5077 JWT_SECRET=testsecret node src/index.js &
//   BASE=http://127.0.0.1:5077 node test/sharing.e2e.mjs
//
// Covers: auth required for writes, public token read, owner-only updates/stop
// (403 for others), arrival/stop → 410, unknown token → 404, standalone tracker
// page, and the maps-config endpoint.
const B = process.env.BASE || 'http://127.0.0.1:5077';
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  FAIL -', m); } };

async function login(email, password) {
  const r = await fetch(B + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const d = await r.json();
  if (!d.success) throw new Error('login failed for ' + email + ': ' + JSON.stringify(d));
  return d.token;
}

const run = async () => {
  const owner = await login('priya@email.com', process.env.DEMO_USER_PASSWORD || 'Priya@123');
  const other = await login('admin@safeher.org', process.env.DEMO_ADMIN_PASSWORD || 'Admin@123');
  ok(!!owner && !!other, 'logged in owner + other user');

  let r = await j(await fetch(B + '/api/maps-config'));
  ok(r.status === 200 && 'googleMapsKey' in r.body, 'GET /api/maps-config returns key field');

  r = await j(await fetch(B + '/api/share', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + owner },
    body: JSON.stringify({ destination: { name: 'Marina', lat: 13.05, lng: 80.28 } })
  }));
  ok(r.status === 201 && /^[0-9a-f]{48}$/.test(r.body.token), 'POST /api/share creates session (201, hex token)');
  ok(/\/t\/[0-9a-f]{48}$/.test(r.body.trackingUrl), 'trackingUrl points at /t/<token>');
  const token = r.body.token;

  r = await j(await fetch(B + '/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
  ok(r.status === 401, 'POST /api/share without JWT → 401');

  r = await j(await fetch(B + '/api/share/' + token));
  ok(r.status === 200 && r.body.status === 'active' && r.body.current === null, 'public GET → active, no fix yet');

  r = await j(await fetch(B + '/api/share/' + token + '/location', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + owner },
    body: JSON.stringify({ lat: 13.0, lng: 80.2, accuracy: 10 })
  }));
  ok(r.status === 200 && r.body.active === true, 'owner POST location → 200');

  r = await j(await fetch(B + '/api/share/' + token));
  ok(r.status === 200 && r.body.current && r.body.current.lat === 13.0, 'public read reflects latest fix');

  r = await j(await fetch(B + '/api/share/' + token + '/location', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
  ok(r.status === 401, 'POST location without JWT → 401');

  r = await j(await fetch(B + '/api/share/' + token + '/location', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + other },
    body: JSON.stringify({ lat: 1, lng: 1 })
  }));
  ok(r.status === 403, 'POST location by non-owner → 403');

  r = await j(await fetch(B + '/api/share/' + token + '/stop', { method: 'POST', headers: { Authorization: 'Bearer ' + other } }));
  ok(r.status === 403, 'stop by non-owner → 403');

  r = await j(await fetch(B + '/api/share/' + token + '/stop', { method: 'POST', headers: { Authorization: 'Bearer ' + owner } }));
  ok(r.status === 200 && r.body.success, 'owner stop → 200');

  r = await j(await fetch(B + '/api/share/' + token));
  ok(r.status === 410 && r.body.status === 'ended', 'read after stop → 410 ended');

  r = await j(await fetch(B + '/api/share/deadbeef'));
  ok(r.status === 404, 'unknown token → 404');

  const tr = await fetch(B + '/t/' + token);
  const html = await tr.text();
  ok(tr.status === 200 && /SafeHer Route · Live Location/.test(html) && !/id="root"/.test(html),
    'GET /t/:token serves standalone tracker page (not the dashboard)');

  console.log(`\nE2E: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
};
run().catch((e) => { console.error('E2E error:', e.message); process.exit(1); });
