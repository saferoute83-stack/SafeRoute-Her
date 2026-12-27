// SIMULATED verification only. MAIL_DEV_INBOX uses nodemailer's jsonTransport —
// no connection is opened and no real email leaves the process. This proves the
// full register → link → verify flow end-to-end without real SMTP, exactly the
// "simulated inbox" the task requires (distinct from real-world delivery).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';

Object.assign(process.env, {
  NODE_ENV: 'test',
  SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '',
  // No SMTP_* on purpose — the simulated dev inbox must be chosen instead.
  SMTP_HOST: '', SMTP_PORT: '', SMTP_USER: '', SMTP_PASS: '',
  MAIL_DEV_INBOX: 'true',
  APP_BASE_URL: 'https://example.invalid',
  JWT_SECRET: randomUUID(),
  REQUIRE_EMAIL_VERIFICATION: 'true',
  GOOGLE_CLIENT_ID: 'fixture.apps.googleusercontent.com'
});

const mailer = await import('../src/mailer.js');
const { default: auth } = await import('../src/routes/auth.js');
const { authenticate } = await import('../src/auth-middleware.js');

const app = express();
app.use(express.json());
app.use('/api/auth', auth);
app.get('/api/profile', authenticate, (_, res) => res.json({ success: true }));
const server = app.listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
after(() => server.close());
const base = 'http://127.0.0.1:' + server.address().port + '/api/';

async function post(route, body, expected) {
  const r = await fetch(base + 'auth/' + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.equal(r.status, expected, `${route} -> ${r.status} (want ${expected})`);
  return r.json();
}

test('dev inbox reports as configured-but-simulated', () => {
  assert.equal(mailer.isMailerConfigured(), true);
  assert.equal(mailer.isMailerSimulated(), true);
});

test('register → captured link → verify → login, with no real email sent', async () => {
  const account = {
    full_name: 'Sim Inbox', email: `sim-${Date.now()}@example.invalid`, password: 'Initial7!',
    phone: '+12025550133', date_of_birth: '1995-02-02', gender: 'woman'
  };
  const registered = await post('register', account, 202);
  assert.equal(registered.verificationRequired, true);
  assert.equal(registered.sent, true);
  // The response never carries the token; it only exists in the simulated inbox.
  const mail = mailer.recentDevMail().filter(m => m.to === account.email);
  assert.equal(mail.length, 1);
  const url = new URL(mail[0].link);
  assert.equal(url.origin + url.pathname, 'https://example.invalid/verify-email');
  const token = url.searchParams.get('token');
  assert.ok(token);
  assert.equal(JSON.stringify(registered).includes(token), false);
  // Blocked until verified, then allowed. Single-use: a second confirm fails.
  await post('login', account, 403);
  await post('verify-email', { token }, 200);
  await post('verify-email', { token }, 400);
  const session = await post('login', account, 200);
  assert.equal(session.user.email_verified, true);
  const profile = await fetch(base + 'profile', { headers: { Authorization: 'Bearer ' + session.token } });
  assert.equal(profile.status, 200);
});

test('simulated links, tokens and complete addresses stay out of logs',async t=>{
  const logs = [];
  for (const name of ['log','info','warn','error']) {
    t.mock.method(console,name,(...parts)=>logs.push(parts.join(' ')));
  }
  const to='local-redaction@example.invalid';
  const token=randomUUID();
  const link='https://example.invalid/verify-email?token='+token;
  const result=await mailer.sendMail({to,subject:'Verify',text:link,html:''});
  assert.equal(result.simulated,true);
  assert.equal(mailer.recentDevMail().at(-1).link===link,true);
  assert.equal(logs.some(line=>line.includes(token)||line.includes(to)||line.includes('/verify-email')),false);
});
