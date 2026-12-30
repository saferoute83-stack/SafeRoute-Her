// Phase 4: deleting an account must leave no messaging records behind. On
// Supabase the rows cascade via the users FK; this test covers the in-memory
// fallback (no Supabase) and the store.purgeUser contract. No real messages.
import { test } from 'node:test';
import assert from 'node:assert/strict';

Object.assign(process.env,{NODE_ENV:'test',SUPABASE_URL:'',SUPABASE_ANON_KEY:'',SUPABASE_SERVICE_ROLE_KEY:''});

const store = await import('../src/messaging/store.js');
const { db, memoryStore } = await import('../src/supabase.js');

test('store.purgeUser removes a user\'s consent + delivery records (memory)', async () => {
  store._resetMemory();
  await store.upsertConsent('owner-A', 'c1', { status: 'granted', contact_digest: 'd1' });
  await store.createDelivery({ user_id: 'owner-A', contact_id: 'c1', session_id: 's1', kind: 'emergency', idempotency_key: 'k-A', status: 'preparing' });
  await store.updateDelivery('k-A', { provider_message_id: 'pmid-A' });
  // a second owner must be untouched
  await store.upsertConsent('owner-B', 'c9', { status: 'granted', contact_digest: 'd9' });

  await store.purgeUser('owner-A');

  assert.equal(await store.getConsent('owner-A', 'c1'), null);
  assert.equal(await store.getDeliveryByIdem('k-A'), null);
  assert.equal(await store.getDeliveryByProviderId('pmid-A'), null); // byProvider index cleared too
  assert.notEqual(await store.getConsent('owner-B', 'c9'), null);    // other owner preserved
});

test('deleteAccount purges the owner\'s messaging records', async () => {
  store._resetMemory();
  const uid = `usr-del-${Date.now()}`;
  memoryStore.users.push({ id: uid, email: `${uid}@example.com`, full_name: 'Del', role: 'user', status: 'Active' });
  await store.upsertConsent(uid, 'c1', { status: 'granted', contact_digest: 'd1' });
  await store.createDelivery({ user_id: uid, contact_id: 'c1', session_id: 's1', kind: 'emergency', idempotency_key: `k-${uid}`, status: 'preparing' });

  await db.deleteAccount(uid);

  assert.equal(await store.getConsent(uid, 'c1'), null);
  assert.equal(await store.getDeliveryByIdem(`k-${uid}`), null);
  assert.equal(memoryStore.users.some(u => u.id === uid), false); // account itself gone
});
