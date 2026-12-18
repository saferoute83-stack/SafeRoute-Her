import { test, after } from 'node:test';
import assert from 'node:assert/strict';

// Use the real Supabase client against an in-process PostgREST stub. These
// tests must never read or change a developer's configured database.
process.env.SUPABASE_URL = 'https://profile-test.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only';
const realFetch = globalThis.fetch;
after(() => { globalThis.fetch = realFetch; });
const profiles = new Map();
const users = new Map();
const queries = [];
globalThis.fetch = async (input, init) => {
  const url = new URL(input);
  assert.equal(url.origin, process.env.SUPABASE_URL);
  const table = url.pathname.split('/').pop();
  const rows = { users, profiles }[table];
  assert.ok(rows);
  const id = url.searchParams.get('id')?.slice(3);
  queries.push({ table, id, method: init.method });
  if (init.method === 'GET') {
    assert.equal(url.searchParams.get('id'), 'eq.' + id);
    assert.equal(url.searchParams.has('user_id'), false);
    if (table === 'users') assert.equal(url.searchParams.get('select'), 'id,full_name,email,phone');
    if (id === 'read-error') return Response.json({ code: 'DB_ERROR' }, { status: 400 });
    return Response.json(rows.has(id) ? [rows.get(id)] : []);
  }
  if (init.method === 'PATCH') {
    if (id === 'account-write-error') return Response.json({ code: 'DB_ERROR' }, { status: 400 });
    const patch = JSON.parse(init.body);
    if (rows.has(id)) rows.set(id, { ...rows.get(id), ...patch });
    return Response.json({ id });
  }
  assert.equal(init.method, 'POST');
  const row = JSON.parse(init.body);
  if (table === 'profiles') {
    assert.equal(url.searchParams.get('on_conflict'), 'id');
    assert.equal('user_id' in row || 'avatar' in row, false);
    if (row.id === 'write-error') return Response.json({ code: 'DB_ERROR' }, { status: 400 });
  }
  rows.set(row.id, row);
  return new Response(null, { status: 201 });
};

const { db, memoryStore } = await import('../src/supabase.js');

test('Google sign-in without a saved profile uses only that account’s details', async () => {
  const { user } = await db.loginWithGoogle({
    full_name: 'New account', email: 'new@example.invalid', google_sub: 'test-google'
  });
  const profile = await db.getProfile(user.id);
  assert.equal(profile.id, user.id);
  assert.equal(profile.email, user.email);
  assert.equal(profile.full_name, user.full_name);
  assert.equal(profile.phone, '');
  assert.equal(profile.emergency_notes, '');
  assert.equal(profile.avatar_url, '');
  assert.equal(profile.password_hash, undefined);
  assert.equal(profiles.has(user.id), false);
  assert.deepEqual(queries.at(-1), { table: 'profiles', id: user.id, method: 'GET' });
});

test('a valid session can load before startup account hydration', async () => {
  const id = 'cold-start';
  users.set(id, { id, full_name: 'Cold start', email: 'cold@example.invalid', phone: '123' });
  const profile = await db.getProfile(id);
  assert.equal(profile.phone, '123');
  assert.equal(profile.email, 'cold@example.invalid');
  assert.equal(memoryStore.users.some((u) => u.id === id), false);
});

test('profile edits preserve saved fields, use the signed-in ID and survive a cache reset', async () => {
  const id = 'owner';
  users.set(id, { id, email: 'owner@example.invalid' });
  profiles.set(id, { id, full_name: 'Saved name', email: 'owner@example.invalid', phone: '456' });
  const updated = await db.updateProfile(id, {
    id: 'someone-else', user_id: 'someone-else', avatar: 'new-photo', role: 'admin', email: 'unverified@example.invalid'
  });
  assert.equal(updated.user_id, id);
  assert.equal(updated.id, id);
  assert.equal(profiles.has('someone-else'), false);
  assert.equal(profiles.get(id).role, undefined);
  assert.equal(profiles.get(id).avatar_url, 'new-photo');
  delete memoryStore.profilesByUser[id];
  const saved = await db.getProfile(id);
  assert.equal(saved.email, 'owner@example.invalid');
  assert.equal(profiles.get(id).email, 'owner@example.invalid');
  assert.equal(saved.full_name, 'Saved name');
  assert.equal(saved.phone, '456');
  assert.equal(saved.avatar_url, 'new-photo');
});

test('missing identity never reads an arbitrary profile or creates a blank one', async () => {
  const before = queries.length;
  assert.equal(await db.getProfile(null), null);
  assert.equal(await db.updateProfile(undefined, { full_name: 'Hello' }), null);
  assert.equal(queries.length, before);
  assert.equal(await db.getProfile('unknown'), null);
  assert.equal(memoryStore.profilesByUser.unknown, undefined);
});

test('query failures cannot replace a saved profile or produce a false save', async () => {
  for (const id of ['read-error', 'write-error']) {
    users.set(id, { id, email: id + '@example.invalid' });
    profiles.set(id, { id, full_name: 'Previous name' });
    await assert.rejects(db.updateProfile(id, { full_name: 'Unconfirmed' }), { code: 'DB_ERROR' });
    assert.equal(profiles.get(id).full_name, 'Previous name');
    assert.notEqual(memoryStore.profilesByUser[id]?.full_name, 'Unconfirmed');
  }
});

test('first profile insert includes only the authenticated address', async () => {
  const id = 'first-save';
  users.set(id, { id, email: 'first@example.invalid', full_name: 'First' });
  await db.updateProfile(id, { email: 'wrong@example.invalid', full_name: 'Saved' });
  assert.equal(profiles.get(id).email, 'first@example.invalid');
});

test('failed session rotation cannot report success or change the cached version', async () => {
  const id = 'account-write-error';
  const user = { id, token_version: 3 };
  memoryStore.users.push(user);
  await assert.rejects(db.bumpTokenVersion(id), /not saved/);
  assert.equal(user.token_version, 3);
});
