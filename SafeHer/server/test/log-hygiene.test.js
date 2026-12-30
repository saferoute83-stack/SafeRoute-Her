// Regression guard: private authentication data must never reach the logs.
// Captures everything written to the console while the secret-handling account
// flows run, then asserts no plaintext password, raw reset/verify token, token
// digest or minted JWT appears. Runs entirely in-memory; no network, no email.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.SUPABASE_URL = process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_ANON_KEY = '';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'log-hygiene-test-secret';
const { db } = await import('../src/supabase.js');
const { signToken } = await import('../src/auth-middleware.js');

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

test('no password, raw token, digest or JWT is ever written to the console', async () => {
  const methods = ['log', 'info', 'warn', 'error', 'debug'];
  const original = {};
  const captured = [];
  const sink = (...args) => {
    captured.push(args.map(a => {
      if (typeof a === 'string') return a;
      try { return JSON.stringify(a); } catch { return String(a); }
    }).join(' '));
  };
  for (const m of methods) { original[m] = console[m]; console[m] = sink; }

  const secrets = [];
  try {
    const email = `hygiene-${Date.now()}@example.com`;
    const password = 'SuperSecret_Plaintext_9911!';
    secrets.push(password);

    const user = await db.registerUser({
      full_name: 'Hygiene Test', email, password,
      date_of_birth: '1995-06-15', gender: 'woman'
    });

    await db.loginUser(email, 'wrong-password').catch(() => {}); // error path
    await db.loginUser(email, password).catch(() => {});          // success path

    const reset = await db.createPasswordResetToken(email);
    assert.ok(reset?.token);
    secrets.push(reset.token, sha256(reset.token));
    await db._consumeAuthToken(reset?.token, 'reset');

    const verify = await db.createEmailVerifyToken(user.id);
    assert.ok(verify?.token);
    secrets.push(verify.token, sha256(verify.token));
    await db.verifyEmailToken(verify?.token);

    // A consume of an already-used / bogus token (error path) must not log it.
    await db._consumeAuthToken('deadbeefbogustoken', 'reset');

    const jwt = signToken({ id: user.id, email, role: 'user' });
    secrets.push(jwt);
  } finally {
    for (const m of methods) console[m] = original[m];
  }

  const haystack = captured.join('\n');
  for (const secret of secrets) {
    if (!secret) continue;
    assert.ok(
      !haystack.includes(secret),
      'private authentication data reached the console'
    );
  }
  // Also catch a bearer-token or password-field shape in the logs.
  assert.ok(!/password["'\s:=]+\S*Plaintext/i.test(haystack), 'a password value appears in logs');
  assert.ok(!/Bearer\s+eyJ/i.test(haystack), 'a JWT appears in logs');
});
