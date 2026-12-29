// Phase 6: admin announcement writes must not report false success. When
// Supabase rejects the write, the operation returns ok:false (so the admin route
// returns an honest failure) and no unconfirmed announcement is left behind to
// vanish on the next restart. Uses a mocked fetch to drive the DB-reject path.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://announcement-persistence.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
process.env.NODE_ENV = 'test';

let rejectWrite = false;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (!url.pathname.endsWith('/announcements') && !url.pathname.endsWith('/notifications')) return Response.json([]);
  if (rejectWrite) return Response.json({ message: 'rejected' }, { status: 403 });
  if ((init.method || 'GET') === 'DELETE') return new Response(null, { status: 204 });
  return Response.json([{}], { status: 201 });
};

const { db, memoryStore } = await import('../src/supabase.js');
const actor = { id: 'admin-1', name: 'Admin' };

test('createAnnouncement reports failure and leaves nothing behind when the DB rejects', async () => {
  rejectWrite = true;
  const before = memoryStore.announcements.length;
  const r = await db.createAnnouncement({ title: 'Ghost', body: 'should not persist' }, actor);
  assert.equal(r.ok, false);
  assert.equal(r.status, 'unconfirmed');
  assert.equal(memoryStore.announcements.length, before);                       // not committed
  assert.equal(memoryStore.announcements.some(a => a.title === 'Ghost'), false);
});

test('createAnnouncement succeeds and persists when the DB confirms', async () => {
  rejectWrite = false;
  const r = await db.createAnnouncement({ title: 'Real notice', body: 'persisted' }, actor);
  assert.equal(r.ok, true);
  assert.equal(memoryStore.announcements.some(a => a.id === r.announcement.id), true);
});

test('publishAnnouncement stays a draft and notifies no one when the DB rejects', async () => {
  rejectWrite = false;
  const created = await db.createAnnouncement({ title: 'ToPublish', body: 'x' }, actor);
  rejectWrite = true;
  const r = await db.publishAnnouncement(created.announcement.id);
  assert.equal(r.ok, false);
  assert.equal(r.status, 'unconfirmed');
  const still = memoryStore.announcements.find(a => a.id === created.announcement.id);
  assert.equal(still.status, 'draft');          // reverted, not falsely "published"
  assert.equal(still.publishedAt, null);
});

test('deleteAnnouncement keeps the row when the DB rejects the delete', async () => {
  rejectWrite = false;
  const created = await db.createAnnouncement({ title: 'KeepMe', body: 'x' }, actor);
  rejectWrite = true;
  const r = await db.deleteAnnouncement(created.announcement.id);
  assert.equal(r.ok, false);
  assert.equal(memoryStore.announcements.some(a => a.id === created.announcement.id), true); // not falsely removed
});
