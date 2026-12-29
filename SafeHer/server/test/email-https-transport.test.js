// Phase 4: HTTPS email API transport (Resend/Brevo) for Render's free tier,
// which blocks outbound SMTP ports. Uses a mocked fetch so NO real email is
// sent and no network call leaves the process. Verifies: the provider is
// selected, the API key travels in a header (never the URL), transient 429/5xx
// are retried, and a permanent 4xx is an honest failure (not false success).
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SMTP_FROM = 'SafeHer Route <sender@example.com>';
process.env.EMAIL_PROVIDER = 'resend';
process.env.BREVO_API_KEY = '';
process.env.RESEND_API_KEY = 're_test_fixture_key';
process.env.MAIL_MAX_RETRIES = '1';
process.env.SMTP_HOST = ''; process.env.MAIL_DEV_INBOX = ''; // ensure HTTPS wins

let nextStatuses = [200];   // queued HTTP statuses, one consumed per fetch call
const calls = [];
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), init });
  const status = nextStatuses.shift() ?? 200;
  return new Response(status === 200 ? '{"id":"x"}' : '{"error":"x"}', { status });
};

const { sendMail, mailerTransport, isMailerSimulated, isMailerConfigured } = await import('../src/mailer.js');

test('Resend transport is selected and configured (not simulated)', () => {
  assert.equal(mailerTransport(), 'resend');
  assert.equal(isMailerConfigured(), true);
  assert.equal(isMailerSimulated(), false); // a real transport, not the dev inbox
});

test('successful send posts to the Resend API with the key in a header only', async () => {
  calls.length = 0; nextStatuses = [200];
  const r = await sendMail({ to: 'person@example.com', subject: 'Hi', text: 'https://x/verify?token=abc', html: '<p>x</p>' });
  assert.deepEqual(r, { sent: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');         // no key in the URL
  assert.match(calls[0].init.headers.Authorization, /^Bearer re_test_fixture_key$/); // key in header
  assert.ok(!calls[0].url.includes('re_test_fixture_key'));            // never leaked to the URL
});

test('transient 429 is retried, then succeeds', async () => {
  calls.length = 0; nextStatuses = [429, 200];
  const r = await sendMail({ to: 'p@example.com', subject: 'S', text: 't', html: 'h' });
  assert.deepEqual(r, { sent: true, retries: 1 });
  assert.equal(calls.length, 2);
  assert.ok(calls[0].init.headers['Idempotency-Key']);
  assert.equal(calls[0].init.headers['Idempotency-Key'],calls[1].init.headers['Idempotency-Key']);
  assert.equal(calls[1].init.redirect,'error');
});

test('permanent 400 is an honest failure (no false success)', async () => {
  calls.length = 0; nextStatuses = [400];
  const r = await sendMail({ to: 'p@example.com', subject: 'S', text: 't', html: 'h' });
  assert.equal(r.sent, false);
  assert.ok(r.error);
  assert.equal(calls.length, 1); // 4xx is not retried
});

async function fixture(t, settings) {
  const env = { ...process.env };
  t.after(()=>{process.env=env;});
  process.env={...env,...settings};
  return import('../src/mailer.js?case='+encodeURIComponent(t.name));
}

const email={to:'fixture@example.invalid',subject:'Verify',text:'example',html:'<p>example</p>'};
test('Brevo sends only to the HTTPS API and requires an acknowledgement',async t=>{
  const mailer=await fixture(t,{EMAIL_PROVIDER:'brevo',BREVO_API_KEY:'fixture'});
  const responses=[{messageId:'provider-id'}, {}, {id:'different provider'}];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(url,'https://api.brevo.com/v3/smtp/email');
    assert.equal(init.headers['api-key'],'fixture');
    assert.equal(init.redirect,'error');
    const body=JSON.parse(init.body);
    assert.equal(body.sender.email,'sender@example.com');
    assert.equal(body.to[0].email,email.to);
    return Response.json(responses.shift(),{status:201});
  });
  assert.equal((await mailer.sendMail(email)).sent,true);
  assert.equal((await mailer.sendMail(email)).sent,false);
  assert.equal((await mailer.sendMail(email)).sent,false);
});

test('an ambiguous Brevo timeout is not replayed',async t=>{
  const mailer=await fixture(t,{EMAIL_PROVIDER:'brevo',BREVO_API_KEY:'fixture'});
  const transport=t.mock.method(globalThis,'fetch',async()=>{throw new Error('unconfirmed');});
  assert.equal((await mailer.sendMail(email)).sent,false);
  assert.equal(transport.mock.calls.length,1);
});

test('Resend retries a lost reply with the original key, then uses a fresh key for new mail',async t=>{
  const keys=[];
  t.mock.method(globalThis,'fetch',async (_,init)=>{
    keys.push(init.headers['Idempotency-Key']);
    if (keys.length===1) throw new Error('unknown outcome');
    return Response.json({id:'accepted'});
  });
  assert.deepEqual(await sendMail(email),{sent:true,retries:1});
  assert.equal((await sendMail(email)).sent,true);
  assert.equal(keys[0],keys[1]);
  assert.notEqual(keys[1],keys[2]);
});

test('Resend respects Retry-After beyond the request deadline and rejects malformed success',async t=>{
  let count=0;
  t.mock.method(globalThis,'fetch',async()=>++count===1
    ? new Response(null,{status:429,headers:{'Retry-After':'300'}})
    : new Response('invalid'));
  assert.equal((await sendMail(email)).sent,false);
  assert.equal(count,1);
  assert.equal((await sendMail(email)).sent,false);
  assert.equal(count,2);
});

test('a simulated inbox takes precedence over real credentials',async t=>{
  const mailer=await fixture(t,{MAIL_DEV_INBOX:'true'});
  const transport=t.mock.method(globalThis,'fetch',async()=>{throw Error('forbidden');});
  assert.equal((await mailer.sendMail(email)).simulated,true);
  assert.equal(transport.mock.calls.length,0);
});

for (const [name,params] of Object.entries({
  'missing sender':{SMTP_FROM:''},
  'missing selected key':{EMAIL_PROVIDER:'brevo'},
  'ambiguous automatic selection':{EMAIL_PROVIDER:'',BREVO_API_KEY:'fixture'},
  'invalid explicit provider':{EMAIL_PROVIDER:'unknown'},
  'insecure public links':{NODE_ENV:'production',APP_BASE_URL:'http://example.invalid'},
  'simulation flag in production':{NODE_ENV:'production',MAIL_DEV_INBOX:'true',APP_BASE_URL:'https://example.invalid'}
})) test('email is disabled with '+name,async t=>{
  const mailer=await fixture(t,params);
  assert.equal(mailer.isMailerConfigured(),false);
});
