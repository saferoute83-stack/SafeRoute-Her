// Phase 4: HTTPS email API transport (Resend/Brevo) for Render's free tier,
// which blocks outbound SMTP ports. Uses a mocked fetch so NO real email is
// sent and no network call leaves the process. Verifies: the provider is
// selected, the API key travels in a header (never the URL), transient 429/5xx
// are retried, and a permanent 4xx is an honest failure (not false success).
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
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
});

test('permanent 400 is an honest failure (no false success)', async () => {
  calls.length = 0; nextStatuses = [400];
  const r = await sendMail({ to: 'p@example.com', subject: 'S', text: 't', html: 'h' });
  assert.equal(r.sent, false);
  assert.ok(r.error);
  assert.equal(calls.length, 1); // 4xx is not retried
});
