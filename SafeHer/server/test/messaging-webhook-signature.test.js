// Signed-webhook fixture tests. All simulated — no real message, no network.
// Proves a provider status callback is trusted only with a valid HMAC
// signature over the exact bytes, so "delivered"/"read" always rest on
// provider evidence and a forged POST advances nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.env.SUPABASE_URL = process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_ANON_KEY = '';
process.env.NODE_ENV = 'test';
const { SecureMessagingService } = await import('../src/messaging/secure.js');
import { createSimulatedProvider } from '../src/messaging/simulatedProvider.js';
import { createWhatsAppCloudProvider } from '../src/messaging/whatsappCloudProvider.js';
const store = await import('../src/messaging/store.js');
import { STATUS } from '../src/messaging/status.js';

const SECRET = 'safeher-test-app-secret';
const CONTACTS = { userA: [{ id: 'a1', phone: '919000000001' }] };

function sign(raw, secret) {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
}
function makeSvc(provider) {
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

test('provider verifySignature accepts a valid signed body and rejects tampering', () => {
  process.env.WHATSAPP_APP_SECRET = SECRET;
  const p = createWhatsAppCloudProvider();
  const raw = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.X', status: 'delivered' }] } }] }] });
  const good = sign(raw, SECRET);

  assert.equal(p.verifySignature(raw, good), true);                       // valid
  assert.equal(p.verifySignature(raw + ' ', good), false);                // tampered body
  const flipped = good.slice(0, -1) + (good.slice(-1) === '0' ? '1' : '0');
  assert.equal(p.verifySignature(raw, flipped), false);                   // tampered signature
  assert.equal(p.verifySignature(raw, ''), false);                        // missing header
  assert.equal(p.verifySignature(raw, 'sha1=deadbeef'), false);           // wrong algorithm
  assert.equal(p.verifySignature(raw, 'sha256=nothex'), false);           // malformed hex
  assert.equal(p.verifySignature(raw, 'sha256=' + 'a'.repeat(63)), false); // wrong length
});

test('provider verifySignature fails closed when no app secret is configured', () => {
  delete process.env.WHATSAPP_APP_SECRET;
  const p = createWhatsAppCloudProvider();
  const raw = '{}';
  assert.equal(p.verifySignature(raw, sign(raw, 'anything')), false);
});

test('secure ingest rejects a forged webhook and advances nothing; a valid signature applies', async () => {
  store._resetMemory();
  process.env.WHATSAPP_APP_SECRET = SECRET;
  const sim = createSimulatedProvider();
  sim.verifySignature = createWhatsAppCloudProvider().verifySignature; // real HMAC check over raw bytes
  const svc = makeSvc(sim);
  await grant(svc, 'userA', 'a1');

  const r = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  const raw = JSON.stringify(sim.buildStatusWebhook(r.providerMessageId, 'delivered'));

  // Forged signature → rejected; status stays at the honest "accepted".
  const bad = await svc.ingestWebhook(null, { rawBody: raw, signature: 'sha256=' + '0'.repeat(64) });
  assert.equal(bad.rejected, 'invalid_signature');
  assert.equal(bad.applied, 0);
  assert.equal((await svc.sessionStatuses('userA', 's1'))[0].status, STATUS.PROVIDER_ACCEPTED);

  // A tampered body with an otherwise-formatted signature is also rejected.
  const tampered = await svc.ingestWebhook(null, { rawBody: raw + '\n', signature: sign(raw, SECRET) });
  assert.equal(tampered.rejected, 'invalid_signature');
  assert.equal((await svc.sessionStatuses('userA', 's1'))[0].status, STATUS.PROVIDER_ACCEPTED);

  // Valid signature → the parsed payload comes from the signed bytes and applies.
  const ok = await svc.ingestWebhook(null, { rawBody: raw, signature: sign(raw, SECRET) });
  assert.equal(ok.rejected, undefined);
  assert.equal(ok.applied, 1);
  assert.equal((await svc.sessionStatuses('userA', 's1'))[0].status, STATUS.DELIVERED);
});

test('secure ingest fails closed when the provider cannot verify signatures', async () => {
  store._resetMemory();
  const sim = createSimulatedProvider(); // no verifySignature method
  const svc = makeSvc(sim);
  await grant(svc, 'userA', 'a1');
  const r = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  const raw = JSON.stringify(sim.buildStatusWebhook(r.providerMessageId, 'delivered'));
  const res = await svc.ingestWebhook(null, { rawBody: raw, signature: 'sha256=' + '0'.repeat(64) });
  assert.equal(res.rejected, 'invalid_signature');
  assert.equal(res.applied, 0);
  assert.equal((await svc.sessionStatuses('userA', 's1'))[0].status, STATUS.PROVIDER_ACCEPTED);
});

test('trusted in-process ingest (no raw body / signature) still applies, unchanged', async () => {
  store._resetMemory();
  const sim = createSimulatedProvider();
  const svc = makeSvc(sim);
  await grant(svc, 'userA', 'a1');
  const r = await svc.sendEmergency({ ownerId: 'userA', sessionId: 's1', contactId: 'a1' });
  const res = await svc.ingestWebhook(sim.buildStatusWebhook(r.providerMessageId, 'delivered'));
  assert.equal(res.applied, 1);
  assert.equal((await svc.sessionStatuses('userA', 's1'))[0].status, STATUS.DELIVERED);
});

test('real provider requires signed raw bytes even when options were omitted', async () => {
  process.env.WHATSAPP_APP_SECRET = SECRET;
  const provider = createWhatsAppCloudProvider();
  const svc = makeSvc(provider);
  const body = {entry:[]};
  assert.equal((await svc.ingestWebhook(body)).rejected, 'invalid_signature');
  assert.equal((await svc.ingestWebhook(body, {})).rejected, 'invalid_signature');
  const { MessagingService } = await import('../src/messaging/index.js');
  assert.equal(new MessagingService(provider).ingestWebhook(body).rejected, 'invalid_signature');
  const rawBody = Buffer.from('{"entry":[null,{"changes":[{}]}]}');
  assert.deepEqual(await svc.ingestWebhook(null,{ rawBody,signature:sign(rawBody,SECRET) }),
    {received:0,applied:0});
  const bad = Buffer.from('not JSON');
  assert.equal((await svc.ingestWebhook(null,{rawBody:bad,signature:sign(bad,SECRET)})).rejected,'invalid_body');
});
