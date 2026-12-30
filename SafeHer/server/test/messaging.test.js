// Messaging abstraction tests — all SIMULATED. No real message is ever sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MessagingService, isRealMessagingEnabled, STATUS } from '../src/messaging/index.js';
import { createSimulatedProvider } from '../src/messaging/simulatedProvider.js';
import { createWhatsAppCloudProvider, whatsappEnabled } from '../src/messaging/whatsappCloudProvider.js';
import { fromWhatsAppStatus, isForward } from '../src/messaging/status.js';

const CONTACT = 'c1';
const SESSION = 's1';
const TO = '919876543210';

function grant(svc, session = SESSION, contact = CONTACT) {
  svc.setConsent(`${session}:${contact}`, true);
}

test('default build sends nothing real: simulated provider, real messaging disabled', () => {
  const svc = new MessagingService();
  assert.equal(svc.providerName(), 'simulated');
  assert.equal(svc.provider.real, false);
  assert.equal(isRealMessagingEnabled(), false);
});

test('consent is required before the automatic provider may message a contact', async () => {
  const svc = new MessagingService(createSimulatedProvider());
  const r = await svc.sendEmergency({ sessionId: SESSION, contactId: CONTACT, to: TO, template: 't' });
  assert.equal(r.sent, false);
  assert.equal(r.blocked, 'no_consent');
  assert.equal(svc.provider._sent.length, 0); // nothing attempted
});

test('with consent, a send is accepted (not "delivered") and gets a message id', async () => {
  const svc = new MessagingService(createSimulatedProvider());
  grant(svc);
  const r = await svc.sendEmergency({ sessionId: SESSION, contactId: CONTACT, to: TO, template: 't' });
  assert.equal(r.sent, true);
  assert.equal(r.simulated, true);
  assert.equal(r.status, STATUS.PROVIDER_ACCEPTED); // accepted, NOT delivered
  assert.ok(r.providerMessageId);
});

test('duplicate prevention: a repeat send for the same session+contact does not re-send', async () => {
  const svc = new MessagingService(createSimulatedProvider());
  grant(svc);
  const a = await svc.sendEmergency({ sessionId: SESSION, contactId: CONTACT, to: TO, template: 't' });
  const b = await svc.sendEmergency({ sessionId: SESSION, contactId: CONTACT, to: TO, template: 't' });
  assert.equal(b.deduped, true);
  assert.equal(b.sent, false);
  assert.equal(b.providerMessageId, a.providerMessageId);
  assert.equal(svc.provider._sent.length, 1); // only one real attempt
});

test('provider webhooks advance delivered → read, and never regress', async () => {
  const provider = createSimulatedProvider();
  const svc = new MessagingService(provider);
  grant(svc);
  const r = await svc.sendEmergency({ sessionId: SESSION, contactId: CONTACT, to: TO, template: 't' });
  const id = r.providerMessageId;

  svc.ingestWebhook(provider.buildStatusWebhook(id, 'delivered'));
  assert.equal(svc.record(r.key).status, STATUS.DELIVERED);

  svc.ingestWebhook(provider.buildStatusWebhook(id, 'read'));
  assert.equal(svc.record(r.key).status, STATUS.READ);

  // A late "sent/accepted" callback must NOT downgrade a read message.
  svc.ingestWebhook(provider.buildStatusWebhook(id, 'sent'));
  assert.equal(svc.record(r.key).status, STATUS.READ);
});

test('practice mode never reaches the provider', async () => {
  const svc = new MessagingService(createSimulatedProvider());
  grant(svc);
  const r = await svc.sendEmergency({ sessionId: SESSION, contactId: CONTACT, to: TO, template: 't', practice: true });
  assert.equal(r.sent, false);
  assert.equal(r.practice, true);
  assert.equal(r.status, STATUS.READY);
  assert.equal(svc.provider._sent.length, 0);
});

test('emergency cancellation stops further sends for the session', async () => {
  const svc = new MessagingService(createSimulatedProvider());
  grant(svc);
  svc.cancelSession(SESSION);
  const r = await svc.sendEmergency({ sessionId: SESSION, contactId: CONTACT, to: TO, template: 't' });
  assert.equal(r.cancelled, true);
  assert.equal(r.sent, false);
  assert.equal(svc.provider._sent.length, 0);
});

test('safe retry: a transient failure is retried with the same idempotency key, then succeeds', async () => {
  let calls = 0;
  const flaky = {
    name: 'flaky', real: false, _sent: [],
    async sendTemplate({ idempotencyKey }) {
      calls++;
      if (calls < 2) return { ok: false, status: STATUS.FAILED, retriable: true, error: 'network' };
      return { ok: true, providerMessageId: 'ok-' + idempotencyKey, status: STATUS.PROVIDER_ACCEPTED };
    },
    verifyWebhook: () => ({ ok: false }), parseWebhook: () => []
  };
  const svc = new MessagingService(flaky);
  grant(svc);
  const r = await svc.sendEmergency({ sessionId: SESSION, contactId: CONTACT, to: TO, template: 't' });
  assert.equal(r.sent, true);
  assert.equal(calls, 2); // retried once
  assert.ok(r.providerMessageId.startsWith('ok-'));
});

test('a non-retriable failure is reported, not retried, and shows in the failure report', async () => {
  let calls = 0;
  const hardFail = {
    name: 'hardfail', real: false, _sent: [],
    async sendTemplate() { calls++; return { ok: false, status: STATUS.FAILED, retriable: false, error: 'wa_api_131' }; },
    verifyWebhook: () => ({ ok: false }), parseWebhook: () => []
  };
  const svc = new MessagingService(hardFail);
  grant(svc);
  const r = await svc.sendEmergency({ sessionId: SESSION, contactId: CONTACT, to: TO, template: 't' });
  assert.equal(r.sent, false);
  assert.equal(r.status, STATUS.FAILED);
  assert.equal(calls, 1); // not retried
  assert.equal(svc.failureReport().length, 1);
});

test('the real WhatsApp Cloud provider is disabled by default and sends nothing', async () => {
  // No WHATSAPP_ENABLED / credentials in the test env.
  assert.equal(whatsappEnabled(), false);
  const provider = createWhatsAppCloudProvider();
  const r = await provider.sendTemplate({ to: TO, template: 't' });
  assert.equal(r.ok, false);
  assert.equal(r.disabled, true);
  assert.equal(r.status, STATUS.NOT_SENT);
});

test('webhook verification handshake: correct token passes, wrong token fails', () => {
  process.env.MESSAGING_WEBHOOK_VERIFY_TOKEN = 'verify-xyz';
  const provider = createSimulatedProvider();
  assert.deepEqual(provider.verifyWebhook({ mode: 'subscribe', token: 'verify-xyz', challenge: '42' }), { ok: true, challenge: '42' });
  assert.equal(provider.verifyWebhook({ mode: 'subscribe', token: 'wrong', challenge: '42' }).ok, false);
  delete process.env.MESSAGING_WEBHOOK_VERIFY_TOKEN;
});

test('status mapping is honest: WhatsApp "sent" means accepted, not delivered', () => {
  assert.equal(fromWhatsAppStatus('sent'), STATUS.PROVIDER_ACCEPTED);
  assert.equal(fromWhatsAppStatus('delivered'), STATUS.DELIVERED);
  assert.equal(fromWhatsAppStatus('read'), STATUS.READ);
  assert.equal(fromWhatsAppStatus('failed'), STATUS.FAILED);
  assert.equal(fromWhatsAppStatus('bogus'), null); // unknown never guessed
  assert.equal(isForward(STATUS.PROVIDER_ACCEPTED, STATUS.DELIVERED), true);
  assert.equal(isForward(STATUS.READ, STATUS.DELIVERED), false);
});

test('released messaging surface has no send, webhook or private record access', async t => {
  const { default: express } = await import('express');
  const { default: router } = await import('../src/routes/messaging.js');
  const app = express().use(router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(r => server.once('listening',r));
  const url = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await (await fetch(url + '/config')).json()).realMessagingEnabled, false);
  for (const [method,path] of [['GET','failures'],['GET','session/test/status'],['POST','webhook'],['POST','send'],['POST','consent'],['POST','cancel']]) {
    const res = await fetch(url + '/' + path,{method});
    assert.equal(res.status,404);
    assert.equal((await res.json()).sent,false);
  }
});

test('cloud adapter uses only explicit acceptance and never retries ambiguous POST results', async t => {
  const fake = {
    MESSAGING_PROVIDER: 'simulated', WHATSAPP_ENABLED: 'true', WHATSAPP_PHONE_NUMBER_ID: 'mock',
    WHATSAPP_ACCESS_TOKEN: 'fixture', MESSAGING_WEBHOOK_VERIFY_TOKEN: 'fixture', WHATSAPP_APP_SECRET: 'fixture'
  };
  const saved = { ...process.env };
  t.after(() => {
    for (const key of Object.keys(fake)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
  const results = [
    () => { throw new DOMException('timeout', 'TimeoutError'); },
    () => Response.json({}, { status: 503 }),
    () => Response.json({ messages: [{ id: '  ' }] }),
    () => new Response('invalid'),
    () => Response.json({ error: { code: 'private' } }, { status: 400 }),
    () => Response.json({ messages: [{ id: 'fixture-id' }] })
  ];
  const mock = t.mock.method(globalThis, 'fetch', async () => results.shift()());
  Object.assign(process.env, fake);
  const provider = createWhatsAppCloudProvider();
  const request = { to: '000', template: 'mock', idempotencyKey: 'private' };
  assert.equal((await provider.sendTemplate(request)).disabled, true);
  assert.equal(mock.mock.callCount(), 0);
  process.env.MESSAGING_PROVIDER = 'whatsapp_cloud';
  for (let i = 0; i < 4; i++) {
    const result = await provider.sendTemplate(request);
    assert.equal(result.status, STATUS.DELIVERY_UNKNOWN);
    assert.equal(result.retriable, false);
  }
  const rejection = await provider.sendTemplate(request);
  assert.equal(rejection.status, STATUS.FAILED);
  assert.equal(rejection.error, 'wa_api_400');
  assert.equal((await provider.sendTemplate(request)).status, STATUS.PROVIDER_ACCEPTED);
  assert.equal(mock.mock.callCount(), 6);
  for (const { arguments: [, config] } of mock.mock.calls) {
    assert.equal(config.redirect, 'error');
    assert.ok(!JSON.stringify(config).includes('private'));
  }
});
