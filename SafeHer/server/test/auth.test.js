import { test } from 'node:test';
import assert from 'node:assert/strict';

// Google verification reads GOOGLE_CLIENT_ID at call time; set it before import
// so the configured-path tests work. fetch is stubbed per test.
process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

const { db } = await import('../src/supabase.js');
const { verifyGoogleIdToken, isGoogleConfigured } = await import('../src/google-auth.js');

// Registration now requires a valid date of birth and gender.
const VALID_DETAILS = { date_of_birth: '1995-06-15', gender: 'woman' };

test('registerUser forces the user role and never invents a phone', async () => {
  const email = `reg-${Date.now()}@example.com`;
  // A role in the payload must be ignored.
  const user = await db.registerUser({ full_name: 'Reg Test', email, password: 'secret123', role: 'admin', ...VALID_DETAILS });
  assert.equal(user.role, 'user');
  assert.equal(user.phone, '');
  assert.equal(user.date_of_birth, '1995-06-15');
  assert.equal(user.gender, 'woman');
  assert.equal(user.password_hash, undefined, 'password_hash must never leave the server');
});

test('registerUser requires a valid date of birth and gender', async () => {
  const base = `required-${Date.now()}`;
  await assert.rejects(
    () => db.registerUser({ full_name: 'No DOB', email: `${base}-a@example.com`, password: 'secret123', gender: 'woman' }),
    /date of birth/i,
  );
  await assert.rejects(
    () => db.registerUser({ full_name: 'No Gender', email: `${base}-b@example.com`, password: 'secret123', date_of_birth: '1995-06-15' }),
    /gender/i,
  );
});

test('registerUser rejects a duplicate email', async () => {
  const email = `dup-${Date.now()}@example.com`;
  await db.registerUser({ full_name: 'A', email, password: 'secret123', ...VALID_DETAILS });
  await assert.rejects(() => db.registerUser({ full_name: 'B', email, password: 'secret123', ...VALID_DETAILS }));
});

test('loginUser rejects a wrong password and accepts the right one', async () => {
  const email = `login-${Date.now()}@example.com`;
  await db.registerUser({ full_name: 'Login Test', email, password: 'rightpass', ...VALID_DETAILS });
  await assert.rejects(() => db.loginUser(email, 'wrongpass'));
  const ok = await db.loginUser(email, 'rightpass');
  assert.equal(ok.user.email, email);
});

test('loginWithGoogle provisions a new user as role=user', async () => {
  const email = `google-${Date.now()}@example.com`;
  const { user } = await db.loginWithGoogle({ email, full_name: 'G User', google_sub: 'sub-123' });
  assert.equal(user.role, 'user');
  assert.equal(user.auth_provider, 'google');
  assert.equal(user.password_hash, undefined);
});

test('loginWithGoogle links Google to an existing password account', async () => {
  const email = `link-${Date.now()}@example.com`;
  await db.registerUser({ full_name: 'Link Test', email, password: 'secret123', ...VALID_DETAILS });
  const { user } = await db.loginWithGoogle({ email, full_name: 'Link Test', google_sub: 'sub-456' });
  assert.equal(user.email, email);
  assert.equal(user.google_sub, 'sub-456');
});

test('verifyGoogleIdToken rejects a token minted for another app (aud mismatch)', async () => {
  const realFetch = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({
    aud: 'some-other-app.apps.googleusercontent.com',
    iss: 'https://accounts.google.com',
    email: 'x@example.com',
    email_verified: 'true',
    exp: String(Math.floor(Date.now() / 1000) + 3600)
  }) });
  try {
    await assert.rejects(() => verifyGoogleIdToken('fake-token'), /different application/);
  } finally {
    global.fetch = realFetch;
  }
});

test('verifyGoogleIdToken accepts a valid token and normalizes the profile', async () => {
  const realFetch = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({
    aud: 'test-client-id.apps.googleusercontent.com',
    iss: 'https://accounts.google.com',
    email: 'Valid@Example.com',
    email_verified: true,
    name: 'Valid User',
    sub: 'sub-789',
    exp: String(Math.floor(Date.now() / 1000) + 3600)
  }) });
  try {
    const profile = await verifyGoogleIdToken('valid-token');
    assert.equal(profile.email, 'valid@example.com');
    assert.equal(profile.full_name, 'Valid User');
    assert.equal(profile.google_sub, 'sub-789');
  } finally {
    global.fetch = realFetch;
  }
});

test('isGoogleConfigured reflects GOOGLE_CLIENT_ID', () => {
  assert.equal(isGoogleConfigured(), true);
});
