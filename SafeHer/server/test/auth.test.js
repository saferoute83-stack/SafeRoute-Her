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

test('Google never links by email alone and a bound subject can return', async () => {
  const email = 'link@example.invalid';
  const u = await db.registerUser({ full_name: 'Link Test', email, password: 'secret123', ...VALID_DETAILS });
  await assert.rejects(db.loginWithGoogle({email,google_sub:'foreign'}), /original method/);
  assert.equal(db.getAuthUser(u.id).google_sub, undefined);
  const identity = {email:'google-test@example.invalid', google_sub:'bound'};
  const first = await db.loginWithGoogle(identity);
  assert.equal((await db.loginWithGoogle(identity)).user.id,first.user.id);
  await assert.rejects(db.loginWithGoogle({...identity,google_sub:'other'}));
  await assert.rejects(db.loginWithGoogle({...identity,email:'other@example.invalid'}));
  await assert.rejects(db.loginWithGoogle({email}));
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

// ---------------------------------------------------------------------------
// Phase 4: password policy, suspension, token invalidation, completion, delete.
// ---------------------------------------------------------------------------
const { validatePasswordStrength, passwordsMatch } = await import('../src/password.js');
const { sanitizeUser, isProfileComplete, memoryStore } = await import('../src/supabase.js');
const { signToken, authenticate } = await import('../src/auth-middleware.js');

// Minimal res/next doubles for exercising the authenticate middleware.
function fakeRes() {
  return {
    statusCode: 200, body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; }
  };
}

test('password policy: enforces length + upper/lower/number/special', () => {
  assert.equal(validatePasswordStrength('Str0ng!Pass').ok, true);
  assert.equal(validatePasswordStrength('short1!A').ok, true, '8 chars with all classes passes');
  assert.equal(validatePasswordStrength('Sh0rt!').ok, false, 'too short');
  assert.equal(validatePasswordStrength('alllower1!').ok, false, 'no uppercase');
  assert.equal(validatePasswordStrength('ALLUPPER1!').ok, false, 'no lowercase');
  assert.equal(validatePasswordStrength('NoNumber!!').ok, false, 'no number');
  assert.equal(validatePasswordStrength('NoSpecial1').ok, false, 'no special');
  assert.equal(passwordsMatch('a', 'b').ok, false);
  assert.equal(passwordsMatch('a', 'a').ok, true);
  assert.equal(passwordsMatch('a', undefined).ok, true, 'no confirmation supplied = skip');
});

test('sanitizeUser hides the hash and reports profile completeness', async () => {
  const email = `san-${Date.now()}@example.com`;
  const user = await db.registerUser({ full_name: 'San', email, password: 'Str0ng!Pass', ...VALID_DETAILS });
  assert.equal(user.password_hash, undefined, 'hash never leaves the server');
  assert.equal(user.profile_complete, true, 'dob + gender present');
  const raw = db.getAuthUser(user.id);
  assert.ok(raw.password_hash, 'the raw record still has the hash');
  assert.equal(isProfileComplete({ date_of_birth: null, gender: null }), false);
});

test('suspended account cannot log in and gets a SUSPENDED error', async () => {
  const email = `susp-${Date.now()}@example.com`;
  const user = await db.registerUser({ full_name: 'Sus', email, password: 'Str0ng!Pass', ...VALID_DETAILS });
  await db.updateUserStatus(user.id, 'Suspended');
  await assert.rejects(
    () => db.loginUser(email, 'Str0ng!Pass'),
    (e) => e.code === 'SUSPENDED',
    'suspended login is rejected'
  );
});

test('authenticate middleware: valid token passes, suspension and stale version are rejected', async () => {
  const email = `mw-${Date.now()}@example.com`;
  const user = await db.registerUser({ full_name: 'MW', email, password: 'Str0ng!Pass', ...VALID_DETAILS });
  const token = signToken(db.getAuthUser(user.id));

  // 1. Valid token → next() called, req.user attached.
  let called = false;
  const req1 = { headers: { authorization: `Bearer ${token}` } };
  authenticate(req1, fakeRes(), () => { called = true; });
  assert.equal(called, true, 'valid token is accepted');
  assert.equal(req1.user.sub, user.id);

  // 2. Suspend → the SAME token is now rejected with 403 (immediate effect).
  await db.updateUserStatus(user.id, 'Suspended');
  const res2 = fakeRes();
  authenticate({ headers: { authorization: `Bearer ${token}` } }, res2, () => { throw new Error('should not pass'); });
  assert.equal(res2.statusCode, 403);

  // 3. Un-suspend; suspension had also bumped the version, so the old token is
  //    now version-stale → 401.
  await db.updateUserStatus(user.id, 'Active');
  const res3 = fakeRes();
  authenticate({ headers: { authorization: `Bearer ${token}` } }, res3, () => { throw new Error('should not pass'); });
  assert.equal(res3.statusCode, 401, 'stale token version is rejected');
});

test('changePassword verifies the current password and invalidates old tokens', async () => {
  const email = `cp-${Date.now()}@example.com`;
  const user = await db.registerUser({ full_name: 'CP', email, password: 'Str0ng!Pass', ...VALID_DETAILS });
  const oldToken = signToken(db.getAuthUser(user.id));

  const bad = await db.changePassword(user.id, 'WrongPass!1', 'irrelevant');
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 'bad_current');

  const bcrypt = (await import('bcryptjs')).default;
  const good = await db.changePassword(user.id, 'Str0ng!Pass', bcrypt.hashSync('New!Str0ng2', 10));
  assert.equal(good.ok, true);
  assert.ok(good.token_version >= 1, 'token version bumped');

  // The pre-change token is now stale.
  const res = fakeRes();
  authenticate({ headers: { authorization: `Bearer ${oldToken}` } }, res, () => { throw new Error('should not pass'); });
  assert.equal(res.statusCode, 401);

  // The new password works; the old one does not.
  await assert.doesNotReject(() => db.loginUser(email, 'New!Str0ng2'));
  await assert.rejects(() => db.loginUser(email, 'Str0ng!Pass'));
});

test('completeProfile fills Google-style accounts and validates dob/gender', async () => {
  // Simulate a Google account (no dob/gender).
  const { user } = await db.loginWithGoogle({ email: `g-${Date.now()}@example.com`, full_name: 'Gigi', google_sub: 'sub-1' });
  assert.equal(user.profile_complete, false, 'google account starts incomplete');

  const bad = await db.completeProfile(user.id, { date_of_birth: 'nope', gender: 'woman' });
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 'bad_dob');

  const ok = await db.completeProfile(user.id, { phone: '+91 90000 11111', date_of_birth: '1992-03-04', gender: 'woman' });
  assert.equal(ok.ok, true);
  assert.equal(ok.user.profile_complete, true);
  assert.equal(ok.user.phone, '+91 90000 11111');
});

test('updateProfile ignores self-edited status and email (security)', async () => {
  const email = `up-${Date.now()}@example.com`;
  const user = await db.registerUser({ full_name: 'UP', email, password: 'Str0ng!Pass', ...VALID_DETAILS });
  await db.updateProfile(user.id, { full_name: 'UP Edited', status: 'Suspended', email: 'evil@elsewhere.com', phone: '+91 123' });
  const prof = await db.getProfile(user.id);
  assert.equal(prof.full_name, 'UP Edited', 'allowed field saved');
  assert.notEqual(prof.status, 'Suspended', 'status is not self-editable');
  assert.notEqual(prof.email, 'evil@elsewhere.com', 'email is not self-editable here');
});

test('deleteAccount removes the user and their own isolated data', async () => {
  const email = `del-${Date.now()}@example.com`;
  const user = await db.registerUser({ full_name: 'Del', email, password: 'Str0ng!Pass', ...VALID_DETAILS });
  await db.addContact(user.id, { name: 'Mom', phone: '+91 90000 00001' });
  memoryStore.contactsByUser[user.id] = memoryStore.contactsByUser[user.id] || [];

  await db.deleteAccount(user.id);
  assert.equal(db.getAuthUser(user.id), undefined, 'user is gone');
  assert.equal(memoryStore.contactsByUser[user.id], undefined, 'their contacts are gone');
  // Their token no longer authenticates (account not found).
  const token = signToken({ id: user.id, token_version: 0 });
  const res = fakeRes();
  authenticate({ headers: { authorization: `Bearer ${token}` } }, res, () => { throw new Error('should not pass'); });
  assert.equal(res.statusCode, 401);
});

// --- Phase 4: email-based auth tokens (reset / verify / email-change) ---------

test('createPasswordResetToken only issues for real accounts and resetPassword is single-use', async () => {
  const email = `rst-${Date.now()}@example.com`;
  const user = await db.registerUser({ full_name: 'Rst', email, password: 'Str0ng!Pass', ...VALID_DETAILS });
  const oldToken = signToken(db.getAuthUser(user.id));

  // No token for an unknown address (non-enumerating).
  assert.equal(await db.createPasswordResetToken('nobody-xyz@example.com'), null);

  const issued = await db.createPasswordResetToken(email);
  assert.ok(issued && issued.token, 'a raw token is returned');
  assert.equal(issued.email, user.email);
  // Raw token is NOT stored anywhere in plaintext.
  assert.equal(memoryStore.authTokens[issued.token], undefined, 'raw token is never a storage key');

  const bcrypt = (await import('bcryptjs')).default;
  const ok = await db.resetPassword(issued.token, bcrypt.hashSync('Reset!Str0ng9', 10));
  assert.equal(ok.ok, true);

  // Single use: the same token cannot be replayed.
  const replay = await db.resetPassword(issued.token, bcrypt.hashSync('Another!9xx', 10));
  assert.equal(replay.ok, false);
  assert.equal(replay.status, 'invalid');

  // New password works; old sessions are invalidated (token_version bumped).
  await assert.doesNotReject(() => db.loginUser(email, 'Reset!Str0ng9'));
  await assert.rejects(() => db.loginUser(email, 'Str0ng!Pass'));
  const res = fakeRes();
  authenticate({ headers: { authorization: `Bearer ${oldToken}` } }, res, () => { throw new Error('should not pass'); });
  assert.equal(res.statusCode, 401, 'pre-reset token is now stale');
});

test('resetPassword rejects an invalid or expired token', async () => {
  const email = `rst2-${Date.now()}@example.com`;
  await db.registerUser({ full_name: 'Rst2', email, password: 'Str0ng!Pass', ...VALID_DETAILS });
  const bad = await db.resetPassword('not-a-real-token', 'irrelevant');
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 'invalid');

  // Forge an expired record and confirm it is rejected and consumed.
  const issued = await db.createPasswordResetToken(email);
  const hash = db._hashToken(issued.token);
  memoryStore.authTokens[hash].expiresAt = Date.now() - 1000;
  const expired = await db.resetPassword(issued.token, 'irrelevant');
  assert.equal(expired.ok, false);
  assert.equal(memoryStore.authTokens[hash], undefined, 'expired token is consumed');
});

test('verifyEmailToken marks the address verified and is single-use', async () => {
  const email = `ver-${Date.now()}@example.com`;
  const user = await db.registerUser({ full_name: 'Ver', email, password: 'Str0ng!Pass', ...VALID_DETAILS });
  assert.equal(db.getAuthUser(user.id).email_verified, false, 'register starts unverified');

  const issued = await db.createEmailVerifyToken(user.id);
  const ok = await db.verifyEmailToken(issued.token);
  assert.equal(ok.ok, true);
  assert.equal(ok.user.email_verified, true);
  // Replay fails.
  assert.equal((await db.verifyEmailToken(issued.token)).ok, false);
});

test('email-change confirms via the new address, blocks duplicates, and bumps the token version', async () => {
  const a = `chg-a-${Date.now()}@example.com`;
  const b = `chg-b-${Date.now()}@example.com`;
  const taken = `chg-taken-${Date.now()}@example.com`;
  const user = await db.registerUser({ full_name: 'Chg', email: a, password: 'Str0ng!Pass', ...VALID_DETAILS });
  await db.registerUser({ full_name: 'Other', email: taken, password: 'Str0ng!Pass', ...VALID_DETAILS });
  const oldToken = signToken(db.getAuthUser(user.id));

  // Cannot move to an address already in use, nor to the same address.
  assert.equal((await db.createEmailChangeToken(user.id, taken)).status, 'taken');
  assert.equal((await db.createEmailChangeToken(user.id, a)).status, 'same_email');
  assert.equal((await db.createEmailChangeToken(user.id, 'bad-email')).status, 'bad_email');

  const issued = await db.createEmailChangeToken(user.id, b);
  assert.equal(issued.ok, true);
  assert.equal(issued.email, b, 'token is bound to the NEW address');

  const ok = await db.confirmEmailChange(issued.token);
  assert.equal(ok.ok, true);
  assert.equal(ok.user.email, b);
  assert.equal(ok.user.email_verified, true, 'new address is verified by the confirm link');

  // Login identity moved; the pre-change token is stale.
  await assert.doesNotReject(() => db.loginUser(b, 'Str0ng!Pass'));
  await assert.rejects(() => db.loginUser(a, 'Str0ng!Pass'));
  const res = fakeRes();
  authenticate({ headers: { authorization: `Bearer ${oldToken}` } }, res, () => { throw new Error('should not pass'); });
  assert.equal(res.statusCode, 401);
});

test('mailer is a safe no-op when SMTP is not configured', async () => {
  const { isMailerConfigured, sendMail } = await import('../src/mailer.js');
  assert.equal(isMailerConfigured(), false, 'unconfigured in the test env');
  const result = await sendMail({ to: 'x@example.com', subject: 's', text: 't' });
  assert.equal(result.sent, false);
  assert.equal(result.skipped, true);
});

test('concurrent registration preserves one identity and asynchronous login respects revocation', async () => {
  const details = { ...VALID_DETAILS, full_name:'Local fixture', email:'async@example.invalid', password:'Fixture1!' };
  const attempts = await Promise.allSettled([db.registerUser(details), db.registerUser({...details, email:details.email.toUpperCase()})]);
  assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 1);
  assert.match(attempts.find(a => a.status === 'rejected').reason.message, /already exists/);
  const person = attempts.find(a => a.status === 'fulfilled').value;
  const login = db.loginUser(person.email, details.password);
  await db.bumpTokenVersion(person.id);
  await assert.rejects(login, /Invalid email or password/);
  assert.equal((await db.loginUser(person.email,details.password)).user.id, person.id);
});
