// Web-auth completion checks: lockout protection (grandfather cutoff), Google
// profile completion + session persistence, and forgot-password session
// invalidation. Simulated inbox only (nodemailer mocked); no real email sent.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import nodemailer from 'nodemailer';

Object.assign(process.env, {
  NODE_ENV: 'test', SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '',
  SMTP_HOST: 'localhost', SMTP_PORT: '1', SMTP_USER: 'fixture', SMTP_PASS: 'fixture',
  APP_BASE_URL: 'https://example.invalid', JWT_SECRET: randomUUID(),
  GOOGLE_CLIENT_ID: 'fixture.apps.googleusercontent.com'
});
delete process.env.REQUIRE_EMAIL_VERIFICATION;
delete process.env.VERIFICATION_REQUIRED_AFTER;

const inbox = [];
nodemailer.createTransport = () => ({ async sendMail(m) { inbox.push(m); return { accepted: [m.to] }; } });

const { default: auth } = await import('../src/routes/auth.js');
const { db } = await import('../src/supabase.js');
const { authenticate, signToken } = await import('../src/auth-middleware.js');

const app = express();
app.use(express.json());
app.use('/api/auth', auth);
app.get('/api/profile', authenticate, (_, res) => res.json({ success: true }));
const server = app.listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
after(() => server.close());
const base = 'http://127.0.0.1:' + server.address().port + '/api/';

const profile = token => fetch(base + 'profile', { headers: { Authorization: 'Bearer ' + token } });
async function post(route, body, expected) {
  const r = await fetch(base + 'auth/' + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.equal(r.status, expected, `${route} -> ${r.status} (want ${expected})`);
  return r.json();
}
const person = name => ({
  full_name: 'Completion Test', email: `${name}-${Date.now()}@example.invalid`, password: 'Initial7!',
  phone: '+12025550144', date_of_birth: '1996-06-04', gender: 'woman'
});

// ---- Task 3: mandatory verification + lockout protection ----
test('grandfather cutoff protects existing accounts from lockout, enforces new ones', async () => {
  const account = person('grandfather');
  const reg = await post('register', account, 200); // flag off at registration → normal signup
  assert.equal(reg.user.email_verified, false);
  process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
  try {
    // Cutoff in the FUTURE → this account was created before it → grandfathered in.
    process.env.VERIFICATION_REQUIRED_AFTER = new Date(Date.now() + 3600_000).toISOString();
    const grandfathered = await post('login', account, 200);
    assert.equal(grandfathered.user.email_verified, false);
    assert.equal((await profile(grandfathered.token)).status, 200);

    // Cutoff in the PAST → an account created now counts as "after" → must verify.
    process.env.VERIFICATION_REQUIRED_AFTER = new Date(Date.now() - 3600_000).toISOString();
    const blocked = await post('login', account, 403);
    assert.equal(blocked.verificationRequired, true);

    // No cutoff set → back-compat: every unverified account must verify.
    delete process.env.VERIFICATION_REQUIRED_AFTER;
    assert.equal((await post('login', account, 403)).verificationRequired, true);
  } finally {
    delete process.env.REQUIRE_EMAIL_VERIFICATION;
    delete process.env.VERIFICATION_REQUIRED_AFTER;
  }
});

// ---- Task 1: Google profile completion + session persistence ----
test('Google account completes profile, input is validated, and the session persists', async () => {
  const { user } = await db.loginWithGoogle({
    email: `gcomplete-${Date.now()}@example.invalid`, full_name: 'G Complete', google_sub: `sub-${randomUUID()}`
  });
  assert.equal(user.profile_complete, false); // Google gives no phone/DOB/gender
  const token = signToken(user);
  assert.equal((await profile(token)).status, 200); // session works immediately
  const auth = { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } };
  const bad = await fetch(base + 'auth/complete-profile', { method: 'POST', ...auth, body: JSON.stringify({ phone: 'abc' }) });
  assert.equal(bad.status, 400);
  const ok = await fetch(base + 'auth/complete-profile', {
    method: 'POST', ...auth, body: JSON.stringify({ phone: '+919020001234', date_of_birth: '1994-03-05', gender: 'woman' })
  });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).user.profile_complete, true);
});

// ---- Task 4: forgot-password invalidates existing sessions ----
test('password reset signs out existing sessions (old JWT rejected, new one works)', async () => {
  const account = person('reset-session');
  const reg = await post('register', account, 200);
  const oldToken = reg.token;
  assert.equal((await profile(oldToken)).status, 200);
  const { token } = await db.createPasswordResetToken(account.email);
  const done = await post('reset-password', { token, newPassword: 'Rotated9!', confirmPassword: 'Rotated9!' }, 200);
  assert.equal((await profile(oldToken)).status, 401);   // old session invalidated
  assert.equal((await profile(done.token)).status, 200); // fresh token works
  await post('reset-password', { token, newPassword: 'Rotated9!', confirmPassword: 'Rotated9!' }, 400); // single-use
});

// ---- config surface ----
test('auth/config reports verification + email + google state', async () => {
  const cfg = await (await fetch(base + 'auth/config')).json();
  assert.equal(typeof cfg.googleEnabled, 'boolean');
  assert.equal(typeof cfg.verificationRequired, 'boolean');
  assert.equal(typeof cfg.emailEnabled, 'boolean');
  assert.ok(cfg.passwordPolicy);
});
