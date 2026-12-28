// Phase 9: admin facility writes must not report false success. When Supabase
// rejects the write, the optimistic in-memory change is rolled back and the
// operation throws (so the admin route returns an honest failure). Uses a
// mocked fetch so the real Supabase client exercises the failure path.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://facility-persistence.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
process.env.NODE_ENV = 'test';

let rejectWrite = false;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (!url.pathname.endsWith('/nearby_facilities')) return Response.json([]); // ignore anything else
  if (rejectWrite) return Response.json({ message: 'rejected' }, { status: 403 });
  if ((init.method || 'GET') === 'DELETE') return new Response(null, { status: 204 });
  return Response.json([{}], { status: 201 });
};

const { db, memoryStore } = await import('../src/supabase.js');

test('addFacility throws and rolls back when the DB rejects the write', async () => {
  rejectWrite = true;
  const before = memoryStore.facilities.length;
  await assert.rejects(() => db.addFacility({ name: 'Ghost Clinic', category: 'hospital' }));
  assert.equal(memoryStore.facilities.some(f => f.name === 'Ghost Clinic'), false); // rolled back
  assert.equal(memoryStore.facilities.length, before);                              // no net change
});

test('addFacility succeeds and persists when the DB confirms', async () => {
  rejectWrite = false;
  const fac = await db.addFacility({ name: 'Real Clinic', category: 'hospital' });
  assert.ok(fac.id);
  assert.equal(memoryStore.facilities.some(f => f.id === fac.id), true);
});

test('deleteFacility throws and restores when the DB rejects the delete', async () => {
  rejectWrite = false;
  const fac = await db.addFacility({ name: 'ToDelete', category: 'police' });
  rejectWrite = true;
  await assert.rejects(() => db.deleteFacility(fac.id));
  assert.equal(memoryStore.facilities.some(f => f.id === fac.id), true); // restored, not falsely removed
});

test('deleteFacility removes the row when the DB confirms', async () => {
  rejectWrite = false;
  const fac = await db.addFacility({ name: 'ToDelete2', category: 'police' });
  const r = await db.deleteFacility(fac.id);
  assert.equal(r.success, true);
  assert.equal(memoryStore.facilities.some(f => f.id === fac.id), false);
});
