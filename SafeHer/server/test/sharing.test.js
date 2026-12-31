// Unit tests for trusted-contacts limits and secure location-sharing logic.
// Run with:  node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  db,
  memoryStore,
  MAX_TRUSTED_CONTACTS,
  SHARE_PURGE_HOURS,
  SHARE_ARRIVAL_CONFIRMATIONS,
  SHARE_ARRIVAL_MAX_ACCURACY_M
} from '../src/supabase.js';

// ---------------------------------------------------------------------------
// Trusted contacts: add / edit / delete / max-5
// ---------------------------------------------------------------------------
test('contacts: add, reach max 5, block 6th, edit, delete', async () => {
  const uid = 'test-user-contacts';
  // Start from a clean slate for this user.
  memoryStore.contactsByUser[uid] = [];

  await db.addContact(uid, { name: 'Mom', phone: '+91 90000 00001' });
  assert.equal((await db.getContacts(uid)).length, 1, 'one contact added');

  for (let i = 2; i <= MAX_TRUSTED_CONTACTS; i++) {
    await db.addContact(uid, { name: 'C' + i, phone: '+91 90000 0000' + i });
  }
  assert.equal((await db.getContacts(uid)).length, MAX_TRUSTED_CONTACTS, 'exactly 5 contacts');

  // 6th must be rejected.
  await assert.rejects(
    () => db.addContact(uid, { name: 'Sixth', phone: '+91 90000 00009' }),
    (e) => e.code === 'CONTACT_LIMIT',
    'adding a 6th contact is blocked'
  );

  // Edit the first contact.
  const list = await db.getContacts(uid);
  const edited = await db.updateContact(uid, list[0].id, { name: 'Mom (edited)', phone: '+91 91111 11111' });
  assert.equal(edited.name, 'Mom (edited)');
  assert.equal(edited.phone, '+91 91111 11111');

  // Editing a contact that is not the user's → NOT_FOUND.
  await assert.rejects(
    () => db.updateContact(uid, 'contact-does-not-exist', { name: 'x' }),
    (e) => e.code === 'NOT_FOUND'
  );

  // Delete one → back to 4, and we can add again.
  await db.deleteContact(uid, list[0].id);
  assert.equal((await db.getContacts(uid)).length, 4, 'deleted down to 4');
  await db.addContact(uid, { name: 'New', phone: '+91 92222 22222' });
  assert.equal((await db.getContacts(uid)).length, 5, 're-added back to 5');
});

test('contacts are isolated per user', async () => {
  const a = 'iso-user-a', b = 'iso-user-b';
  memoryStore.contactsByUser[a] = [];
  memoryStore.contactsByUser[b] = [];
  await db.addContact(a, { name: 'OnlyA', phone: '+91 90000 11111' });
  const bList = await db.getContacts(b);
  assert.ok(!bList.find((c) => c.name === 'OnlyA'), 'user B cannot see user A contact');
});

// ---------------------------------------------------------------------------
// Location sharing sessions
// ---------------------------------------------------------------------------
test('share: create session yields unguessable token + tracking fields', () => {
  const s = db.createShareSession('owner-1', { ownerName: 'Priya', destination: { name: 'Marina', lat: 13.05, lng: 80.28 } });
  assert.match(s.token, /^[0-9a-f]{48}$/, 'token is 48 hex chars');
  assert.equal(s.active, true);
  assert.equal(s.current, null);
  assert.ok(s.expiresAt > Date.now());
});

test('share: owner can update, recipient view reflects latest fix', () => {
  const s = db.createShareSession('owner-2', { ownerName: 'Priya' });
  const r = db.updateShareLocation(s.token, 'owner-2', { lat: 13.0, lng: 80.2, accuracy: 12 });
  assert.equal(r.ok, true);
  assert.equal(r.arrived, false);

  const view = db.getPublicShareView(s.token);
  assert.equal(view.status, 'active');
  assert.equal(view.current.lat, 13.0);
  assert.equal(view.current.accuracy, 12);
  // Recipient view never leaks owner identity or history.
  assert.equal(view.ownerId, undefined);
  assert.equal(view.history, undefined);
});

test('share: a non-owner cannot update or stop (403 logic)', () => {
  const s = db.createShareSession('owner-3', { ownerName: 'Priya' });
  const up = db.updateShareLocation(s.token, 'attacker', { lat: 1, lng: 1 });
  assert.equal(up.ok, false);
  assert.equal(up.status, 'forbidden');

  const stop = db.stopShareSession(s.token, 'attacker');
  assert.equal(stop.ok, false);
  assert.equal(stop.status, 'forbidden');
  // Session is still active because the attacker was rejected.
  assert.equal(db.getShareSession(s.token).active, true);
});

test('share: arrival needs consecutive confirmations, not a single fix', () => {
  const dest = { name: 'Home', lat: 13.1, lng: 80.25 };
  const s = db.createShareSession('owner-4', { ownerName: 'Priya', destination: dest });

  // Far away → not arrived, streak 0.
  let r = db.updateShareLocation(s.token, 'owner-4', { lat: 12.9, lng: 80.1, accuracy: 15 });
  assert.equal(r.arrived, false);
  assert.equal(r.arrivalStreak, 0);
  assert.equal(r.confirmationsNeeded, SHARE_ARRIVAL_CONFIRMATIONS);

  // The first (N-1) accurate fixes at the destination must NOT end the session —
  // this is the key fix: one noisy jump near the destination cannot stop sharing.
  for (let i = 1; i < SHARE_ARRIVAL_CONFIRMATIONS; i++) {
    r = db.updateShareLocation(s.token, 'owner-4', { lat: dest.lat, lng: dest.lng, accuracy: 15 });
    assert.equal(r.arrived, false, `fix ${i} should not yet be arrival`);
    assert.equal(r.session.active, true);
    assert.equal(r.arrivalStreak, i);
  }

  // The Nth consecutive fix confirms arrival and ends the session.
  r = db.updateShareLocation(s.token, 'owner-4', { lat: dest.lat, lng: dest.lng, accuracy: 15 });
  assert.equal(r.arrived, true);
  assert.equal(r.session.active, false);
  assert.equal(r.session.stoppedReason, 'arrival');

  // Recipient view reports ended; further updates are refused.
  assert.equal(db.getPublicShareView(s.token).status, 'ended');
  assert.equal(db.updateShareLocation(s.token, 'owner-4', { lat: 1, lng: 1 }).status, 'ended');
});

test('share: leaving the arrival radius resets the confirmation streak', () => {
  const dest = { name: 'Home', lat: 13.1, lng: 80.25 };
  const s = db.createShareSession('owner-arr-reset', { ownerName: 'Priya', destination: dest });

  // Two accurate in-radius fixes build the streak toward arrival...
  db.updateShareLocation(s.token, 'owner-arr-reset', { lat: dest.lat, lng: dest.lng, accuracy: 15 });
  let r = db.updateShareLocation(s.token, 'owner-arr-reset', { lat: dest.lat, lng: dest.lng, accuracy: 15 });
  assert.equal(r.arrivalStreak, 2);

  // ...but a fix clearly outside the radius resets it (the person moved on).
  r = db.updateShareLocation(s.token, 'owner-arr-reset', { lat: 12.9, lng: 80.1, accuracy: 15 });
  assert.equal(r.arrivalStreak, 0);
  assert.equal(r.session.active, true);
});

test('share: a low-accuracy fix is inconclusive and does not change the streak', () => {
  const dest = { name: 'Home', lat: 13.1, lng: 80.25 };
  const s = db.createShareSession('owner-arr-acc', { ownerName: 'Priya', destination: dest });

  // One good confirmation.
  let r = db.updateShareLocation(s.token, 'owner-arr-acc', { lat: dest.lat, lng: dest.lng, accuracy: 15 });
  assert.equal(r.arrivalStreak, 1);

  // A very fuzzy fix at the destination must neither confirm nor reset.
  r = db.updateShareLocation(s.token, 'owner-arr-acc', {
    lat: dest.lat, lng: dest.lng, accuracy: SHARE_ARRIVAL_MAX_ACCURACY_M + 500
  });
  assert.equal(r.arrivalStreak, 1);
  assert.equal(r.session.active, true);
});

test('share: manual stop ends the session', () => {
  const s = db.createShareSession('owner-5', { ownerName: 'Priya' });
  const stop = db.stopShareSession(s.token, 'owner-5');
  assert.equal(stop.ok, true);
  const view = db.getPublicShareView(s.token);
  assert.equal(view.status, 'ended');
  assert.equal(view.stoppedReason, 'manual');
});

test('share: expired links are rejected', () => {
  const s = db.createShareSession('owner-6', { ownerName: 'Priya' });
  // Force expiry into the past.
  db.getShareSession(s.token).expiresAt = Date.now() - 1000;
  const view = db.getPublicShareView(s.token);
  assert.equal(view.status, 'ended');
  assert.equal(view.stoppedReason, 'expired');
  // Owner update after expiry is refused.
  assert.equal(db.updateShareLocation(s.token, 'owner-6', { lat: 1, lng: 1 }).status, 'ended');
});

test('share: ended sessions + history are purged after 24h', () => {
  const s = db.createShareSession('owner-7', { ownerName: 'Priya' });
  db.updateShareLocation(s.token, 'owner-7', { lat: 13, lng: 80 });
  db.stopShareSession(s.token, 'owner-7');
  // Pretend it ended > 24h ago.
  const sess = db.getShareSession(s.token);
  sess.endedAt = Date.now() - (SHARE_PURGE_HOURS + 1) * 3600 * 1000;
  const purged = db.purgeOldShareSessions();
  assert.ok(purged >= 1, 'at least one old session purged');
  assert.equal(db.getShareSession(s.token), null, 'session and its history are gone');
});

// ---------------------------------------------------------------------------
// Phase 3: practice/drill mode, arrival consent, restart persistence.
// ---------------------------------------------------------------------------

test('share: a normal session is not a drill and has no arrival consent by default', () => {
  const s = db.createShareSession('owner-p1', { ownerName: 'Priya' });
  assert.equal(s.drill, false);
  assert.equal(s.notifyOnArrival, false);
  assert.equal(db.getPublicShareView(s.token).drill, false);
});

test('share: practice (drill) mode is flagged end-to-end and still tracks', () => {
  const s = db.createShareSession('owner-p2', { ownerName: 'Priya', drill: true });
  assert.equal(s.drill, true, 'session marked as a drill');
  // Tracking still works in practice mode...
  const r = db.updateShareLocation(s.token, 'owner-p2', { lat: 13.0, lng: 80.2, accuracy: 10 });
  assert.equal(r.ok, true);
  assert.equal(r.drill, true, 'update echoes the drill flag so the client never messages contacts');
  // ...and the recipient view is clearly labelled practice.
  assert.equal(db.getPublicShareView(s.token).drill, true);
});

test('share: arrival consent is carried on the session and reported on update', () => {
  const dest = { name: 'Home', lat: 13.05, lng: 80.25 };
  const withConsent = db.createShareSession('owner-p3', { ownerName: 'Priya', destination: dest, notifyOnArrival: true });
  assert.equal(withConsent.notifyOnArrival, true);
  const r = db.updateShareLocation(withConsent.token, 'owner-p3', { lat: 12.9, lng: 80.1, accuracy: 15 });
  assert.equal(r.notifyOnArrival, true, 'arrival notification is permitted for this session');

  const noConsent = db.createShareSession('owner-p4', { ownerName: 'Priya', destination: dest });
  const r2 = db.updateShareLocation(noConsent.token, 'owner-p4', { lat: 12.9, lng: 80.1, accuracy: 15 });
  assert.equal(r2.notifyOnArrival, false, 'no consent -> no arrival notification');
});

test('share: a session survives a restart via serialize + deserialize round-trip', () => {
  const dest = { name: 'Work', lat: 13.08, lng: 80.27 };
  const s = db.createShareSession('owner-p5', { ownerName: 'Asha', destination: dest, drill: true, notifyOnArrival: true });
  db.updateShareLocation(s.token, 'owner-p5', { lat: 13.0, lng: 80.2, accuracy: 11, address: 'T Nagar' });

  // Simulate what is written to / read back from Supabase.
  const blob = db._serializeShareSession(db.getShareSession(s.token));
  assert.equal(blob._lastPersistedAt, undefined, 'transient fields are not persisted');
  const row = { token: s.token, owner_id: 'owner-p5', data: blob };

  const restored = db._deserializeShareRow(row);
  assert.equal(restored.token, s.token);
  assert.equal(restored.ownerId, 'owner-p5');
  assert.equal(restored.drill, true);
  assert.equal(restored.notifyOnArrival, false, 'practice never grants permission to notify');
  assert.equal(restored.active, true);
  assert.equal(restored.destination.name, 'Work');
  assert.equal(restored.current.lat, 13.0, 'latest fix preserved across restart');
  assert.equal(restored.history.length, 1);

  // The restored session behaves like a live one: the real owner can keep
  // pushing fixes, an attacker cannot.
  delete memoryStore.shareSessions[s.token];
  memoryStore.shareSessions[restored.token] = restored;
  assert.equal(db.updateShareLocation(restored.token, 'attacker', { lat: 1, lng: 1 }).status, 'forbidden');
  assert.equal(db.updateShareLocation(restored.token, 'owner-p5', { lat: 13.01, lng: 80.21, accuracy: 10 }).ok, true);
});

test('share: _deserializeShareRow rejects an empty/corrupt row', () => {
  assert.equal(db._deserializeShareRow(null), null);
  assert.equal(db._deserializeShareRow({ data: null }), null);
  assert.equal(db._deserializeShareRow({ data: { ownerName: 'x' } }), null, 'no token -> rejected');
});

test('recipient acknowledgements require an active live link and the right private code',async()=>{
  const s=db.createShareSession('owner-receipt',{ contactIds:['a','b','a'] });
  const [one,two]=s.receipts;
  assert.equal(s.receipts.length,2);
  assert.notEqual(one.code,two.code);
  assert.equal(await db.acknowledgeShare(s.token,one.code),'invalid');
  db.updateShareLocation(s.token,s.ownerId,{lat:13,lng:80});
  assert.equal(db.getPublicShareView(s.token).receipts,undefined);
  assert.deepEqual(db.shareReceipts(s.token,s.ownerId),[]);
  assert.equal(await db.acknowledgeShare(s.token,'bad'),'invalid');
  assert.equal(await db.acknowledgeShare(s.token,one.code),'ok');
  const rows=db.shareReceipts(s.token,s.ownerId);
  assert.equal(rows.length,1);
  assert.equal(rows[0].contactId,'a');
  assert.equal(rows[0].code,undefined);
  assert.equal(db.shareReceipts(s.token,'another-owner'),null);
  assert.equal(await db.acknowledgeShare(s.token,one.code),'ok');
  assert.deepEqual(db.shareReceipts(s.token,s.ownerId),rows);
  const restored=db._deserializeShareRow({token:s.token,data:db._serializeShareSession(s)});
  assert.equal(restored.receipts[0].confirmedAt,rows[0].confirmedAt);
  db.stopShareSession(s.token,s.ownerId);
  assert.equal(await db.acknowledgeShare(s.token,two.code),'invalid');
  const practice=db.createShareSession('other',{drill:true,contactIds:['a']});
  assert.deepEqual(practice.receipts,[]);
});

test('old or duplicate browser fixes and unknown accuracy cannot trigger arrival', () => {
  const dest = {lat:13,lng:80}, id = 'measured';
  const s = db.createShareSession(id,{destination:dest});
  const update = patch => db.updateShareLocation(s.token,id,{...dest,...patch});
  const t = Date.now();
  for (const timestamp of [t-60000,t+60000,NaN]) assert.equal(update({timestamp,accuracy:3}).status,'bad_fix');
  assert.equal(update({}).arrivalStreak,0);
  for (let i=0;i<5;i++) assert.equal(update({timestamp:t,accuracy:8}).arrivalStreak,1);
  assert.equal(update({timestamp:t-1,accuracy:4}).status,'bad_fix');
  assert.equal(s.active,true);
});

test('uncertain sharing fixes cannot publish a new position or cause an early arrival', () => {
  const dest = {lat:13,lng:80}, id = 'uncertainty';
  const s = db.createShareSession(id,{destination:dest});
  const t = Date.now()-2000;
  const update = patch => db.updateShareLocation(s.token,id,{...dest,timestamp:t,accuracy:8,...patch});
  for (const accuracy of [undefined,0,45.1,500]) {
    assert.equal(update({accuracy}).status,'bad_fix');
  }
  assert.equal(s.current,null);
  // The point is about 100 m away, but its accuracy circle extends past 120 m.
  assert.equal(update({lat:13.0009,accuracy:40}).arrivalStreak,0);
  assert.equal(update({}).status,'bad_fix');
  assert.equal(s.history.length,1);
  assert.equal(update({timestamp:t+1}).arrivalStreak,1);
  assert.equal(update({timestamp:t+2,accuracy:600}).status,'bad_fix');
  assert.equal(s.current.measuredAt,t+1);
  assert.equal(s.history.length,2);
  s.current.measuredAt = t-31000;
  assert.equal(update({timestamp:t+3}).arrivalStreak,1);
  assert.equal(s.active,true);
});

test('only the owner can recover a list of open links, without coordinates or receipt codes', () => {
  const id = 'recover-owner';
  const s = db.createShareSession(id,{contactIds:['friend']});
  db.updateShareLocation(s.token,id,{lat:13,lng:80});
  assert.deepEqual(db.openShares('different-owner'),[]);
  assert.deepEqual(db.openShares(id),[{token:s.token,createdAt:s.createdAt,expiresAt:s.expiresAt,drill:false}]);
  db.stopShareSession(s.token,id);
  assert.deepEqual(db.openShares(id),[]);
});
