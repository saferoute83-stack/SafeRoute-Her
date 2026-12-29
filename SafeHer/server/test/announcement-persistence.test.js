// Phase 6: admin announcement writes must not report false success. When
// Supabase rejects the write, the operation returns ok:false (so the admin route
// returns an honest failure) and no unconfirmed announcement is left behind to
// vanish on the next restart. Uses a mocked fetch to drive the DB-reject path.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://announcement-persistence.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
process.env.NODE_ENV = 'test';

let rejectWrite=false, empty=false, rejectInbox=false, beforeWrite, inboxWrites=0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (url.hostname === '127.0.0.1') return realFetch(input,init);
  if (url.hostname !== 'announcement-persistence.invalid') throw Error('Offline');
  if (url.pathname.endsWith('/notifications')) {
    inboxWrites++;
    if (rejectInbox) return Response.json({message:'denied'},{status:403});
    return Response.json(JSON.parse(init.body).map(({id})=>({id})),{status:201});
  }
  if (!url.pathname.endsWith('/announcements')) return Response.json([]);
  if (beforeWrite) await beforeWrite(url, init);
  if (rejectWrite) return Response.json({ message:'rejected' },{status:403});
  if (empty) return Response.json(null);
  const id = init.method === 'POST' ? JSON.parse(init.body).id : url.searchParams.get('id')?.slice(3);
  return Response.json({id});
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

test('empty DB responses cannot acknowledge an edit, publish or delete', async () => {
  rejectWrite = false;
  const {announcement} = await db.createAnnouncement({title:'Draft',body:'x'},actor);
  empty = true;
  try {
    assert.equal((await db.updateAnnouncement(announcement.id,{title:'changed'})).ok,false);
    assert.equal((await db.publishAnnouncement(announcement.id)).ok,false);
    assert.equal((await db.deleteAnnouncement(announcement.id)).ok,false);
    const row = memoryStore.announcements.find(a=>a.id===announcement.id);
    assert.equal(row.title,'Draft');
    assert.equal(row.status,'draft');
  } finally { empty=false; }
});

test('a draft stays private while publishing and two clicks write only one inbox batch', async () => {
  memoryStore.users.push({id:'reader'});
  const {announcement} = await db.createAnnouncement({title:'Draft',body:'x'},actor);
  const started = Promise.withResolvers(), blocked = Promise.withResolvers();
  beforeWrite = url => {
    started.resolve(url.searchParams.get('status'));
    return blocked.promise;
  };
  const first = db.publishAnnouncement(announcement.id);
  const second = db.publishAnnouncement(announcement.id);
  try {
    assert.equal(await started.promise,'eq.draft');
    assert.equal(memoryStore.announcements.find(a=>a.id===announcement.id).status,'draft');
    assert.equal(inboxWrites,0);
  } finally { beforeWrite=undefined; blocked.resolve(); }
  const results = await Promise.all([first,second]);
  assert.deepEqual(results.map(r=>r.status),['ok','already_published']);
  assert.equal(results[0].notificationsConfirmed,true);
  assert.equal(inboxWrites,1);
  assert.equal((await db.getNotifications('reader')).unread,1);
});

test('published notice with rejected inbox writes reports zero confirmed notifications', async () => {
  const {announcement} = await db.createAnnouncement({title:'Partial',body:'x'},actor);
  rejectInbox = true;
  try {
    const result = await db.publishAnnouncement(announcement.id);
    assert.equal(result.announcement.status,'published');
    assert.equal(result.notificationsConfirmed,false);
    assert.equal(result.notified,0);
    assert.equal((await db.getNotifications('reader')).notifications.some(n=>n.announcementId===announcement.id),false);
  } finally { rejectInbox=false; }
});

test('HTTP publish and delete fail explicitly and emit nothing on DB rejection', async t => {
  const {default:express} = await import('express');
  const {createAdminRouter} = await import('../src/routes/admin.js');
  const {announcement} = await db.createAnnouncement({title:'Unconfirmed',body:'x'},actor);
  const app = express(), events = [];
  app.use((req,res,next)=>{req.user={sub:actor.id,role:'admin'};next();});
  app.use(createAdminRouter({emit:name=>events.push(name)}));
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>server.close());
  rejectWrite = true;
  try {
    const base = 'http://127.0.0.1:'+server.address().port+'/announcements/'+announcement.id;
    for (const [method,url] of [['POST',base+'/publish'],['DELETE',base]]) {
      const response = await fetch(url,{method});
      assert.equal(response.status,503);
      assert.equal((await response.json()).success,false);
    }
    assert.deepEqual(events,[]);
  } finally { rejectWrite=false; }
});
