// Regression guard for the O(1) user id/email indexes in supabase.js.
//
// These indexes replace linear array scans on the hottest auth paths
// (getAuthUser on every authenticated request, login/registration email
// lookups). The risk with any cache is that it drifts out of step with the
// source-of-truth array and returns a stale or wrong account — a correctness
// AND security concern. These tests assert the index stays consistent across
// registration, lookup, email normalisation, account deletion, and even a
// deliberately un-indexed insertion (the self-heal fallback).
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_ANON_KEY = '';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'user-index-test-secret';

const { db, memoryStore } = await import('../src/supabase.js');

function uniqueEmail(tag) {
  return `idx-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

const base = {
  full_name: 'Index Tester',
  phone: '+12025550000',
  password: 'IndexT@123',
  date_of_birth: '1990-01-01',
  gender: 'prefer_not_to_say'
};

test('registration is found by id and by (case-insensitive) email', async () => {
  const email = uniqueEmail('a');
  const created = await db.registerUser({ ...base, email });
  const id = created.id;

  // getAuthUser (id index) returns the live record on every authenticated request.
  const byId = db.getAuthUser(id);
  assert.ok(byId, 'getAuthUser should resolve a just-registered user');
  assert.equal(byId.id, id);

  // Login resolves the same account by email, case-insensitively.
  const login = await db.loginUser(email.toUpperCase(), base.password);
  assert.equal(login.user.id, id, 'email index must be case-insensitive');
});

test('duplicate registration is rejected via the email index', async () => {
  const email = uniqueEmail('b');
  await db.registerUser({ ...base, email });
  await assert.rejects(
    () => db.registerUser({ ...base, email: email.toUpperCase() }),
    /already exists/i,
    'a second registration with the same email (any case) must be refused'
  );
});

test('account deletion drops the user from both indexes (no stale hit)', async () => {
  const email = uniqueEmail('c');
  const { id } = await db.registerUser({ ...base, email });
  assert.ok(db.getAuthUser(id), 'precondition: user exists');

  await db.deleteAccount(id);

  // The id index must not return a deleted account — a stale hit would let an
  // old token keep authenticating after deletion.
  assert.equal(db.getAuthUser(id), undefined, 'deleted user must not resolve by id');
  await assert.rejects(() => db.loginUser(email, base.password), /invalid email or password/i);
});

test('getAuthUser self-heals when a user is inserted without touching the index', async () => {
  // A previously unobserved change to the array must trigger a rebuild.
  const id = `user-selfheal-${Date.now()}`;
  const email = uniqueEmail('d');
  memoryStore.users.unshift({
    id, email, full_name: 'Self Heal', role: 'user', status: 'Active',
    token_version: 0, auth_provider: 'password', password_hash: 'x'
  });

  const found = db.getAuthUser(id);
  assert.ok(found, 'getAuthUser must find a user even if it was not explicitly indexed');
  assert.equal(found.id, id);

  // Clean up so other tests see a tidy store.
  memoryStore.users = memoryStore.users.filter(u => u.id !== id);
  assert.equal(db.getAuthUser(id), undefined);
});


test('a same-size replacement cannot return the previous identity', () => {
  const snapshot = memoryStore.users;
  try {
    memoryStore.users = [{id:'first',email:'first@example.invalid'}];
    assert.equal(db.getAuthUser('first').id,'first');
    memoryStore.users = [{id:'second',email:'second@example.invalid'}];
    assert.equal(db.getAuthUser('first'),undefined);
    assert.equal(db.getAuthUser('second').id,'second');
    memoryStore.users[0] = {id:'third',email:'third@example.invalid'};
    assert.equal(db.getAuthUser('second'),undefined);
    assert.equal(db.getAuthUser('third').id,'third');
  } finally {
    memoryStore.users = snapshot;
  }
});

test('verified email changes retire previous keys across prepends and deletion', async () => {
  const old = uniqueEmail('old'), next = uniqueEmail('next');
  const owner = await db.registerUser({...base,email:old});
  const other = await db.registerUser({...base,email:uniqueEmail('other')});
  const request = await db.createEmailChangeToken(owner.id,next);
  assert.ok((await db.confirmEmailChange(request.token)).ok);
  await assert.rejects(db.loginUser(old,base.password), /invalid email/i);
  assert.equal((await db.loginUser(next,base.password)).user.id,owner.id);
  assert.equal(db.getAuthUser(owner.id).token_version,1);
  await db.deleteAccount(other.id);
  assert.equal(db.getAuthUser(owner.id).email,next);
  assert.equal((await db.registerUser({...base,email:old})).email,old);
});

test('Google account lookup remains bound to the original subject across prepends',async()=>{
  const email=uniqueEmail('google');
  const identity={email,google_sub:'synthetic-subject',full_name:'Fixture'};
  const first=await db.loginWithGoogle(identity);
  await db.registerUser({...base,email:uniqueEmail('extra')});
  const again=await db.loginWithGoogle(identity);
  assert.equal(again.user.id,first.user.id);
  await assert.rejects(db.loginWithGoogle({...identity,google_sub:'other-subject'}),/already has/i);
  await assert.rejects(db.loginWithGoogle({...identity,email:uniqueEmail('changed')}),/has changed/i);
});
