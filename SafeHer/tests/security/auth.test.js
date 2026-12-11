import { expect } from 'chai';
import { api } from '../helpers/http.js';

const LOGIN_EMAILS = [
  'priya@email.com',
  'test.user@example.com',
  'another+tag@gmail.com',
  'student123@college.edu',
  'someone@domain.co.in'
];

describe('Security :: Authentication behaviour', () => {
  it('login succeeds for a valid email and returns a token', async () => {
    const res = await api.post('/auth/login', { email: 'priya@email.com', password: 'secret123' });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
    expect(res.data.token).to.be.a('string').and.not.empty;
  });

  it('login rejects a missing email with 400 (not 500)', async () => {
    const res = await api.post('/auth/login', { password: 'x' });
    expect(res.status).to.equal(400);
    expect(res.data.success).to.equal(false);
  });

  it('login never echoes the submitted password back to the client', async () => {
    const res = await api.post('/auth/login', { email: 'priya@email.com', password: 'SuperSecret!42' });
    const body = JSON.stringify(res.data);
    expect(body.includes('SuperSecret!42')).to.equal(false);
  });

  it('the returned user object contains no password field', async () => {
    const res = await api.post('/auth/login', { email: 'priya@email.com', password: 'x' });
    expect(res.data.user).to.be.an('object');
    expect(res.data.user).to.not.have.property('password');
    expect(res.data.user).to.not.have.property('password_hash');
  });

  it('admin login is recognised as an admin account', async () => {
    const res = await api.post('/auth/login', { email: 'admin@safeher.org', password: 'x' });
    expect(res.status).to.equal(200);
    expect(res.data.user.role).to.equal('admin');
  });

  for (const email of LOGIN_EMAILS) {
    it(`login echoes the same email it was given: ${email}`, async () => {
      const res = await api.post('/auth/login', { email, password: 'pw' });
      expect(res.status).to.equal(200);
      expect(res.data.user.email.toLowerCase()).to.equal(email.toLowerCase());
    });

    it(`login issues a non-empty token for ${email}`, async () => {
      const res = await api.post('/auth/login', { email, password: 'pw' });
      expect(res.data.token).to.be.a('string');
      expect(res.data.token.length).to.be.greaterThan(5);
    });
  }

  it('registration requires full_name and email (400 otherwise)', async () => {
    const res = await api.post('/auth/register', { email: 'noname@example.com' });
    expect(res.status).to.equal(400);
    expect(res.data.success).to.equal(false);
  });

  it('registration succeeds with full_name and email', async () => {
    const res = await api.post('/auth/register', {
      full_name: 'QA Bot',
      email: `qa.bot.${Date.now()}@example.com`
    });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
    expect(res.data.token).to.match(/^jwt-auth-/);
  });

  it('forgot-password requires an email (400 otherwise)', async () => {
    const res = await api.post('/auth/forgot-password', {});
    expect(res.status).to.equal(400);
  });

  it('forgot-password returns a generic success message (no account enumeration)', async () => {
    const res = await api.post('/auth/forgot-password', { email: 'does-not-exist@nowhere.test' });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('login token differs from a raw password', async () => {
    const res = await api.post('/auth/login', { email: 'priya@email.com', password: 'plaintextpw' });
    expect(res.data.token).to.not.equal('plaintextpw');
  });
});
