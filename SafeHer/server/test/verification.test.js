import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import express from 'express';
import nodemailer from 'nodemailer';

// Only loopback HTTP and a simulated inbox. Set the environment before loading the router.
Object.assign(process.env, {
  NODE_ENV: 'test', SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '',
  SMTP_HOST: 'localhost', SMTP_PORT: '1', SMTP_USER: 'fixture', SMTP_PASS: 'fixture',
  APP_BASE_URL: 'https://example.invalid', JWT_SECRET: randomUUID(), REQUIRE_EMAIL_VERIFICATION: 'true',
  GOOGLE_CLIENT_ID: 'fixture.apps.googleusercontent.com'
});
const inbox = [];
nodemailer.createTransport = () => ({
  async sendMail(message) {
    if (message.to === 'failed@example.invalid') throw Error('Simulated failure');
    if (message.to === 'refused@example.invalid') return { accepted: [], rejected: [message.to] };
    inbox.push(message);
    return { accepted: [message.to] };
  }
});
const { default: auth } = await import('../src/routes/auth.js');
const { db } = await import('../src/supabase.js');
const { authenticate, signToken } = await import('../src/auth-middleware.js');
const app = express();
app.use(express.json());
app.use('/api/auth', auth);
app.get('/api/profile', authenticate, (_, res) => res.json({ success: true }));
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
after(() => server.close());
const base = 'http://127.0.0.1:' + server.address().port + '/api/';
const localFetch = globalThis.fetch;
const person = name => ({
  full_name: 'Verification Test', email: name + '@example.invalid', password: 'Initial7!',
  phone: '+12025550121', date_of_birth: '1996-06-04', gender: 'prefer_not_to_say'
});
async function post(route, body, expected) {
  const response = await localFetch(base + 'auth/' + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.equal(response.status, expected);
  if (expected === 429) assert.equal(response.headers.get('retry-after'), '60');
  const data = await response.json();
  if (data.verificationRequired) {
    assert.equal(data.success, false);
    assert.equal('token' in data || 'user' in data, false);
  }
  return data;
}
function linkFor(person) {
  const mail = inbox.shift();
  assert.equal(mail.to, person.email);
  const url = new URL(mail.text.match(/https:\/\/[^\s]+/)[0]);
  assert.equal(url.origin + url.pathname, 'https://example.invalid/verify-email');
  assert.ok(url.searchParams.get('token'));
  return { token: url.searchParams.get('token') };
}
const profile = token => localFetch(base + 'profile', { headers: { Authorization: 'Bearer ' + token } });

test('verification is opt-in and earlier password sessions remain valid with the flag off', async () => {
  delete process.env.REQUIRE_EMAIL_VERIFICATION;
  try {
    assert.equal((await (await localFetch(base + 'auth/config')).json()).verificationRequired, false);
    const result = await post('register', person('ordinary'), 200);
    assert.equal(result.user.email_verified, false);
    assert.equal((await profile(result.token)).status, 200);
    assert.equal(inbox.length, 0);
  } finally { process.env.REQUIRE_EMAIL_VERIFICATION = 'true'; }
});

test('required verification withholds access until the correct single-use link is confirmed', async () => {
  const account = person('new');
  const registered = await post('register', account, 202);
  assert.equal(registered.verificationRequired, true);
  assert.equal(registered.sent, true);
  assert.equal((await post('login', account, 403)).verificationRequired, true);
  await post('login', { ...account, resendVerification: true }, 429);
  assert.equal(inbox.length, 1);
  const link = linkFor(account);
  assert.equal(JSON.stringify(registered).includes(link.token), false);
  const confirmation = await post('verify-email', link, 200);
  assert.equal(confirmation.token, undefined);
  await post('verify-email', link, 400);
  const result = await post('login', account, 200);
  assert.equal(result.user.email_verified, true);
  assert.equal((await profile(result.token)).status, 200);
  assert.equal((await post('login', { ...account, resendVerification: true }, 200)).token, undefined);
  assert.equal(inbox.length, 0);
});

test('older unverified sessions need a fresh link and only a correct password can request one', async () => {
  const account = person('legacy');
  const user = await db.registerUser(account);
  assert.equal((await profile(signToken(user))).status, 401);
  const resend = { ...account, resendVerification: true };
  await post('login', { ...resend, password: 'Wrong7!' }, 401);
  assert.equal(inbox.length, 0);
  assert.equal((await post('login', resend, 202)).sent, true);
  await post('login', resend, 429);
  await post('verify-email', linkFor(account), 200);
  assert.equal(inbox.length, 0);
});

test('expired links leave the account unverified', async () => {
  const account = person('expired');
  const user = await db.registerUser(account);
  process.env.VERIFY_TOKEN_TTL_MS = '-1';
  try {
    const { token } = await db.createEmailVerifyToken(user.id);
    await post('verify-email', { token }, 400);
    await post('login', account, 403);
  } finally { delete process.env.VERIFY_TOKEN_TTL_MS; }
});

test('mail transport failure or rejection cannot issue a session or claim success', async () => {
  for (const name of ['failed', 'refused']) {
    const account = person(name);
    const result = await post('register', account, 503);
    assert.equal(result.verificationRequired, true);
    assert.equal(result.sent, false);
    await post('login', account, 403);
  }
  assert.equal(inbox.length, 0);
});

test('resetting through the current inbox verifies it and invalidates the previous link', async () => {
  const account = person('recovery');
  await post('register', account, 202);
  const link = linkFor(account);
  const { token } = await db.createPasswordResetToken(account.email);
  const result = await post('reset-password', { token, newPassword: 'Changed8!', confirmPassword: 'Changed8!' }, 200);
  assert.equal(result.user.email_verified, true);
  assert.equal((await profile(result.token)).status, 200);
  await post('verify-email', link, 400);
  await post('login', account, 401);
});

test('only a verified Google identity matching both subject and address upgrades an older account', async t => {
  const claims = {
    aud: process.env.GOOGLE_CLIENT_ID, iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 60,
    email: 'existing@example.invalid', email_verified: true, sub: 'fixture'
  };
  const {privateKey,publicKey} = generateKeyPairSync('rsa',{modulusLength:2048});
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(String(url), 'https://www.googleapis.com/oauth2/v3/certs');
    return Response.json({keys:[{...publicKey.export({format:'jwk'}),kid:'test',alg:'RS256'}]});
  });
  const body = () => ({ credential: jwt.sign(claims,privateKey,{algorithm:'RS256',keyid:'test'}) });
  const first = await post('google', body(), 200);
  const account = db.getAuthUser(first.user.id);
  account.email_verified = false;
  claims.email_verified = false;
  await post('google', body(), 401);
  claims.email_verified = true;
  claims.sub = 'unrelated';
  await post('google', body(), 401);
  claims.sub = 'fixture';
  claims.email = 'changed@example.invalid';
  await post('google', body(), 401);
  assert.equal(account.email_verified, false);
  claims.email = account.email;
  const result = await post('google', body(), 200);
  assert.equal(result.user.email_verified, true);
  assert.equal(result.user.id, first.user.id);
  assert.equal((await profile(result.token)).status, 200);
  assert.equal(inbox.length, 0);
});

test('legacy trusted option cannot bypass password checks or create an account', async () => {
  const account = person('trusted');
  await assert.rejects(db.loginUser(account.email, '', { trusted: true }), /Invalid email or password/);
  await db.registerUser(account);
  await assert.rejects(db.loginUser(account.email, 'Wrong7!', { trusted: true }), /Invalid email or password/);
});
