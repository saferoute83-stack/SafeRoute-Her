// Phase 9: admin facility writes must not report false success. When Supabase
// rejects the write, the in-memory list stays unchanged and the
// operation throws (so the admin route returns an honest failure). Uses a
// mocked fetch so the real Supabase client exercises the failure path.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://facility-persistence.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
process.env.NODE_ENV = 'test';

let rejectWrite = false, missing = false;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (!url.pathname.endsWith('/nearby_facilities')) return Response.json([]); // ignore anything else
  if (rejectWrite) return Response.json({ message: 'rejected' }, { status: 403 });
  assert.equal(url.searchParams.get('select'),'id');
  if (missing) return Response.json(null);
  const id = init.method === 'DELETE' ? url.searchParams.get('id').slice(3) : JSON.parse(init.body).id;
  return Response.json({id});
};

const { db, memoryStore } = await import('../src/supabase.js');

test('addFacility leaves the list untouched when the DB rejects the write', async () => {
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
  assert.equal(fac.rating,null);
  assert.equal(fac.is_open_24_7,null);
  assert.equal(memoryStore.facilities.some(f => f.id === fac.id), true);
});

test('deleteFacility leaves the list untouched when the DB rejects the delete', async () => {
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

test('an empty database result cannot confirm an admin change',async t=>{
  rejectWrite = false;
  const facility = await db.addFacility({name:'Clinic',category:'hospital'});
  missing = true;
  t.after(()=>{ missing = false; });
  await assert.rejects(db.deleteFacility(facility.id),/not confirmed/);
  assert.ok(memoryStore.facilities.includes(facility));
  await assert.rejects(db.addFacility({name:'Missing Facility'}),/not confirmed/);
  assert.ok(!memoryStore.facilities.some(f=>f.name==='Missing Facility'));
});
