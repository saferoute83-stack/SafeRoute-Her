// Verification tests for Tasks 2 & 4: SMTP transient-retry behaviour and
// registration field validation (DOB / gender). All simulated — no real email.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';

// Configure SMTP so the mailer uses the real-SMTP branch (not the dev inbox),
// with a controllable fake transport. MAIL_MAX_RETRIES=2 → up to 3 attempts.
Object.assign(process.env, {
  SMTP_HOST: 'localhost', SMTP_PORT: '1', SMTP_USER: 'fixture', SMTP_PASS: 'fixture',
  SMTP_FROM: 'SafeHer <no-reply@safeher.local>', NODE_ENV: 'test', MAIL_MAX_RETRIES: '2'
});

let mode = 'ok';     // 'ok' | 'transient' | 'permanent'
let failTimes = 0;   // how many leading attempts fail in 'transient' mode
let calls = 0;
nodemailer.createTransport = () => ({
  async sendMail() {
    calls++;
    if (mode === 'transient' && calls <= failTimes) { const e = new Error('temp'); e.responseCode = 451; throw e; }
    if (mode === 'permanent') { const e = new Error('mailbox unavailable'); e.responseCode = 550; throw e; }
    return { accepted: ['recipient@example.com'] };
  }
});

const mailer = await import('../src/mailer.js');
const { normalizeDob, normalizeGender, db } = await import('../src/supabase.js');

test('mailer is configured via SMTP (not the simulated dev inbox)', () => {
  assert.equal(mailer.isMailerConfigured(), true);
  assert.equal(mailer.isMailerSimulated(), false);
});

test('Task 2 — a transient SMTP failure is retried, then succeeds', async () => {
  mode = 'transient'; failTimes = 1; calls = 0;
  const r = await mailer.sendMail({ to: 'a@b.com', subject: 'Verify', text: 'link' });
  assert.equal(r.sent, true);
  assert.equal(r.retries, 1);
  assert.equal(calls, 2); // first failed (451), retry succeeded
});

test('Task 2 — a permanent 5xx failure is NOT retried', async () => {
  mode = 'permanent'; calls = 0;
  const r = await mailer.sendMail({ to: 'a@b.com', subject: 'Verify', text: 'link' });
  assert.equal(r.sent, false);
  assert.equal(calls, 1); // 550 is permanent — no retry
});

test('Task 2 — a never-clearing transient failure gives up after bounded retries', async () => {
  mode = 'transient'; failTimes = 99; calls = 0;
  const r = await mailer.sendMail({ to: 'a@b.com', subject: 'Verify', text: 'link' });
  assert.equal(r.sent, false);
  assert.equal(calls, 3); // 1 initial + MAIL_MAX_RETRIES(2)
});

test('Task 4 — date-of-birth validation rejects bad, overflow, future and pre-1900 dates', () => {
  assert.equal(normalizeDob('2000-06-15'), '2000-06-15'); // valid
  assert.equal(normalizeDob('2026-02-31'), null);         // overflow (Feb 31)
  assert.equal(normalizeDob('15-06-2000'), null);         // wrong format
  assert.equal(normalizeDob('1800-01-01'), null);         // pre-1900
  assert.equal(normalizeDob('3000-01-01'), null);         // future
  assert.equal(normalizeDob(''), null);
  assert.equal(normalizeDob(null), null);
});

test('Task 4 — gender validation accepts only known values', () => {
  assert.equal(normalizeGender('woman'), 'woman');
  assert.equal(normalizeGender('Non_Binary'), 'non_binary'); // case-insensitive
  assert.equal(normalizeGender('prefer_not_to_say'), 'prefer_not_to_say');
  assert.equal(normalizeGender('alien'), null);  // free text rejected
  assert.equal(normalizeGender(''), null);
});

test('Task 4 — registration requires a valid DOB and gender, forces role=user, unverified', async () => {
  const email = `v_${randomUUID().slice(0, 8)}@example.com`;
  // Invalid gender is refused.
  await assert.rejects(
    db.registerUser({ full_name: 'A', email, phone: '919876543210', password: 'Str0ng!Pass', date_of_birth: '2000-01-01', gender: 'alien' })
  );
  // Future DOB is refused.
  await assert.rejects(
    db.registerUser({ full_name: 'A', email, phone: '919876543210', password: 'Str0ng!Pass', date_of_birth: '3000-01-01', gender: 'woman' })
  );
  // Valid registration → role 'user', not verified, no password hash exposed.
  const user = await db.registerUser({ full_name: 'A', email, phone: '919876543210', password: 'Str0ng!Pass', date_of_birth: '2000-01-01', gender: 'woman' });
  assert.equal(user.role, 'user');
  assert.equal(user.email_verified, false);
  assert.equal(user.password_hash, undefined);
  assert.equal(user.password, undefined);
});
