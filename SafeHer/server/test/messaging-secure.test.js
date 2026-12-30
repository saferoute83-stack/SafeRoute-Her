// Secure owner-scoped messaging tests (Task 4). All simulated — no real message.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SecureMessagingService } from '../src/messaging/secure.js';
import { createSimulatedProvider } from '../src/messaging/simulatedProvider.js';
import * as store from '../src/messaging/store.js';
import { STATUS } from '../src/messaging/status.js';

const CONTACTS = {
  userA: [{ id: 'a1', phone: '919000000001' }],
  userB: [{ id: 'b1', phone: '919000000002' }]
};
function makeSvc(provider = createSimulatedProvider()) {
  return new SecureMessagingService({
    provider,
    resolveContact: async (ownerId, contactId) =>
      (CONTACTS[ownerId] || []).find(c => String(c.id) === String(contactId)) || null
  });
}
async function grant(svc, ownerId, contactId) {
  const { confirmToken } = await svc.requestConsent(ownerId, contactId);
  await svc.confirmConsent(confirmToken);
}

test('send is refused without recipient-confirmed consent', async () => {
  store._resetMemory();
  const svc = makeSvc();
  const r = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  assert.equal(r.sent, false);
  assert.equal(r.blocked, 'no_consent');
});

test('consent must be confirmed by the recipient token, and is single-use', async () => {
  store._resetMemory();
  const svc = makeSvc();
  const { confirmToken } = await svc.requestConsent('userA', 'a1');
  assert.equal(await svc.hasConfirmedConsent('userA', 'a1'), false); // pending, not granted
  assert.equal((await svc.confirmConsent(confirmToken)).ok, true);
  assert.equal(await svc.hasConfirmedConsent('userA', 'a1'), true);
  assert.equal((await svc.confirmConsent(confirmToken)).ok, false);  // single-use
});

test('the recipient phone is resolved server-side; an unknown contact is refused', async () => {
  store._resetMemory();
  const svc = makeSvc();
  // userA cannot message userB's contact id — resolver returns null for them.
  const r = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'b1' });
  assert.equal(r.sent, false);
  assert.equal(r.blocked, 'unknown_contact');
});

test('a consented send is accepted and persists an owner-scoped record', async () => {
  store._resetMemory();
  const svc = makeSvc();
  await grant(svc, 'userA', 'a1');
  const r = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  assert.equal(r.sent, true);
  assert.equal(r.status, STATUS.PROVIDER_ACCEPTED);
  assert.ok(r.providerMessageId);
  const statuses = await svc.sessionStatuses('userA', 's1');
  assert.equal(statuses.length, 1);
  assert.equal(statuses[0].contactId, 'a1');
});

test('duplicate send is de-duplicated via the persisted idempotency key', async () => {
  store._resetMemory();
  const provider = createSimulatedProvider();
  const svc = makeSvc(provider);
  await grant(svc, 'userA', 'a1');
  const a = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  const b = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  assert.equal(b.deduped, true);
  assert.equal(b.sent, false);
  assert.equal(b.providerMessageId, a.providerMessageId);
  assert.equal(provider._sent.length, 1); // only one real attempt
});

test('cross-user isolation: one owner never sees another owner\'s records', async () => {
  store._resetMemory();
  const svc = makeSvc();
  await grant(svc, 'userA', 'a1');
  await grant(svc, 'userB', 'b1');
  await svc.sendEmergency({ ownerId: 'userA', sessionId: 'shared', contactId: 'a1' });
  await svc.sendEmergency({ ownerId: 'userB', sessionId: 'shared', contactId: 'b1' });
  // Same session id string, but each owner sees only their own row.
  const aStatuses = await svc.sessionStatuses('userA', 'shared');
  const bStatuses = await svc.sessionStatuses('userB', 'shared');
  assert.equal(aStatuses.length, 1);
  assert.equal(bStatuses.length, 1);
  assert.equal(aStatuses[0].contactId, 'a1');
  assert.equal(bStatuses[0].contactId, 'b1');
});

test('webhook receipts advance delivered → read and never downgrade', async () => {
  store._resetMemory();
  const provider = createSimulatedProvider();
  const svc = makeSvc(provider);
  await grant(svc, 'userA', 'a1');
  const r = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  const id = r.providerMessageId;

  await svc.ingestWebhook(provider.buildStatusWebhook(id, 'delivered'));
  assert.equal((await svc.sessionStatuses('userA', 's1'))[0].status, STATUS.DELIVERED);
  await svc.ingestWebhook(provider.buildStatusWebhook(id, 'read'));
  assert.equal((await svc.sessionStatuses('userA', 's1'))[0].status, STATUS.READ);
  // A late failed/accepted callback must not downgrade a read message.
  await svc.ingestWebhook(provider.buildStatusWebhook(id, 'failed'));
  await svc.ingestWebhook(provider.buildStatusWebhook(id, 'sent'));
  assert.equal((await svc.sessionStatuses('userA', 's1'))[0].status, STATUS.READ);
});

test('practice mode never reaches the provider', async () => {
  store._resetMemory();
  const provider = createSimulatedProvider();
  const svc = makeSvc(provider);
  await grant(svc, 'userA', 'a1');
  const r = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1', practice: true });
  assert.equal(r.sent, false);
  assert.equal(r.practice, true);
  assert.equal(provider._sent.length, 0);
});

test('cancellation stops a session; a subsequent send is refused', async () => {
  store._resetMemory();
  const svc = makeSvc();
  await grant(svc, 'userA', 'a1');
  await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  await svc.cancel('userA', 's1');
  // Force the existing record to re-evaluate: a fresh send for the same key sees cancelled.
  const r = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  assert.equal(r.cancelled, true);
  assert.equal(r.sent, false);
});

test('parallel requests claim one simulated handoff', async () => {
  store._resetMemory();
  const provider = createSimulatedProvider();
  const svc = makeSvc(provider);
  await grant(svc,'userA','a1');
  const rows = await Promise.all(Array.from({length:6}, () =>
    svc.sendEmergency({ownerId:'userA',sessionId:'s1',contactId:'a1'})));
  assert.equal(rows.filter(r=>r.sent).length,1);
  assert.equal(provider._sent.length,1);
});

test('replacing a phone cannot transfer consent', async () => {
  store._resetMemory();
  const svc = makeSvc();
  await grant(svc,'userA','a1');
  const contact = CONTACTS.userA[0], original = contact.phone;
  try {
    contact.phone = CONTACTS.userB[0].phone;
    assert.equal(await svc.hasConfirmedConsent('userA','a1'),false);
    assert.equal((await svc.sendEmergency({ownerId:'userA',sessionId:'s2',contactId:'a1'})).sent,false);
  } finally { contact.phone = original; }
});

test('pending confirmations have a deadline', async t => {
  store._resetMemory();
  const svc = makeSvc();
  const {confirmToken} = await svc.requestConsent('userA','a1');
  const later = Date.now()+16*60000;
  t.mock.method(Date,'now',()=>later);
  assert.equal((await svc.confirmConsent(confirmToken)).ok,false);
});

test('an uncertain handoff stays unknown across retries, double taps and service restart', async () => {
  store._resetMemory();
  let calls = 0;
  const provider = {
    async sendTemplate() {
      calls++;
      return { ok: false, retriable: true, status: STATUS.DELIVERY_UNKNOWN, error: 'timeout' };
    }
  };
  const svc = makeSvc(provider);
  await grant(svc, 'userA', 'a1');
  const request = { ownerId: 'userA', sessionId: 'unconfirmed', contactId: 'a1' };
  const first = await svc.sendEmergency(request);
  const second = await makeSvc(provider).sendEmergency(request);
  assert.equal(calls, 1);
  assert.equal(first.status, STATUS.DELIVERY_UNKNOWN);
  assert.equal(second.status, STATUS.DELIVERY_UNKNOWN);
  assert.equal(second.deduped, true);
  assert.equal((await store.getDeliveryByIdem(first.key)).attempts, 1);
});
