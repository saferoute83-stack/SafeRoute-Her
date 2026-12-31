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
  // Simulate an insertion path that bypasses indexUser(). The index must fall
  // back to a scan and repair itself rather than fail the lookup — so a missed
  // instrumentation site can never become a failed-auth bug.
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
});
