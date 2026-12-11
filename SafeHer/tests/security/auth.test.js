import { expect } from 'chai';
import { api } from '../helpers/http.js';

// Demo credentials seeded by the backend (bcrypt-hashed server-side).
const DEMO_USER = { email: 'priya@email.com', password: 'Priya@123' };
const DEMO_ADMIN = { email: 'admin@safeher.org', password: 'Admin@123' };

const isJwt = (t) => typeof t === 'string' && t.split('.').length === 3;

describe('Security :: Authentication behaviour', () => {
  it('login succeeds with correct credentials and returns a signed JWT', async () => {
    const res = await api.post('/auth/login', DEMO_USER);
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
    expect(isJwt(res.data.token), 'token should be a 3-part JWT').to.equal(true);
  });

  it('login rejects a missing email/password with 400 (not 500)', async () => {
    const res = await api.post('/auth/login', { password: 'x' });
    expect(res.status).to.equal(400);
    expect(res.data.success).to.equal(false);
  });

  it('login rejects a wrong password with 401 (no session issued)', async () => {
    const res = await api.post('/auth/login', { email: DEMO_USER.email, password: 'wrong-password' });
    expect(res.status).to.equal(401);
    expect(res.data.success).to.equal(false);
    expect(res.data.token).to.equal(undefined);
  });

  it('login rejects an unknown account with 401 (no silent auto-provisioning)', async () => {
    const res = await api.post('/auth/login', { email: `nobody.${Date.now()}@nowhere.test`, password: 'whatever' });
    expect(res.status).to.equal(401);
  });

  it('login does NOT grant admin to admin@safeher.org without the correct password (backdoor removed)', async () => {
    const res = await api.post('/auth/login', { email: DEMO_ADMIN.email, password: 'not-the-password' });
    expect(res.status).to.equal(401);
    expect(res.data.user).to.equal(undefined);
  });

  it('admin login succeeds only with correct credentials and yields role=admin', async () => {
    const res = await api.post('/auth/login', DEMO_ADMIN);
    expect(res.status).to.equal(200);
    expect(res.data.user.role).to.equal('admin');
    expect(isJwt(res.data.token)).to.equal(true);
  });

  it('login never echoes the submitted password back to the client', async () => {
    const res = await api.post('/auth/login', { email: DEMO_USER.email, password: 'SuperSecret!42' });
    expect(JSON.stringify(res.data).includes('SuperSecret!42')).to.equal(false);
  });

  it('the returned user object contains no password or password_hash field', async () => {
    const res = await api.post('/auth/login', DEMO_USER);
    expect(res.data.user).to.be.an('object');
    expect(res.data.user).to.not.have.property('password');
    expect(res.data.user).to.not.have.property('password_hash');
  });

  it('the issued token is not the raw password', async () => {
    const res = await api.post('/auth/login', DEMO_USER);
    expect(res.data.token).to.not.equal(DEMO_USER.password);
  });

  // --- Registration ---
  it('registration requires full_name and email (400 otherwise)', async () => {
    const res = await api.post('/auth/register', { email: 'noname@example.com' });
    expect(res.status).to.equal(400);
    expect(res.data.success).to.equal(false);
  });

  it('registration succeeds and returns a signed JWT (not a fake token)', async () => {
    const res = await api.post('/auth/register', {
      full_name: 'QA Bot',
      email: `qa.bot.${Date.now()}@example.com`,
      password: 'QaBot@12345'
    });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
    expect(isJwt(res.data.token)).to.equal(true);
  });

  it('a registered user object exposes no password material', async () => {
    const res = await api.post('/auth/register', {
      full_name: 'QA Bot2',
      email: `qa.bot2.${Date.now()}@example.com`,
      password: 'QaBot@12345'
    });
    expect(res.data.user).to.not.have.property('password');
    expect(res.data.user).to.not.have.property('password_hash');
  });

  // --- Passwordless email-token flow ---
  it('send-token requires a valid email (400 otherwise)', async () => {
    const res = await api.post('/auth/send-token', { email: 'not-an-email' });
    expect(res.status).to.equal(400);
  });

  it('the passwordless flow issues a signed JWT after token verification', async () => {
    const send = await api.post('/auth/send-token', { email: DEMO_USER.email, type: 'login' });
    expect(send.status).to.equal(200);
    // In non-production the OTP is returned for the demo/auto-fill.
    const otp = send.data.token;
    expect(otp, 'dev OTP should be present in non-production').to.be.a('string');
    const verify = await api.post('/auth/verify-token', { email: DEMO_USER.email, token: otp });
    expect(verify.status).to.equal(200);
    expect(isJwt(verify.data.token)).to.equal(true);
  });

  it('verify-token rejects an incorrect token', async () => {
    await api.post('/auth/send-token', { email: DEMO_USER.email, type: 'login' });
    const res = await api.post('/auth/verify-token', { email: DEMO_USER.email, token: '000000' });
    expect(res.status).to.equal(400);
    expect(res.data.success).to.equal(false);
  });

  // --- Forgot password ---
  it('forgot-password requires an email (400 otherwise)', async () => {
    const res = await api.post('/auth/forgot-password', {});
    expect(res.status).to.equal(400);
  });

  it('forgot-password returns a generic success message (no account enumeration)', async () => {
    const res = await api.post('/auth/forgot-password', { email: 'does-not-exist@nowhere.test' });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  // --- Authorization enforcement ---
  it('admin API is rejected without authentication (401)', async () => {
    const res = await api.get('/admin/users');
    expect(res.status).to.equal(401);
  });

  it('admin API is forbidden for a non-admin token (403)', async () => {
    const login = await api.post('/auth/login', DEMO_USER);
    const res = await api.get('/admin/users', { headers: { Authorization: `Bearer ${login.data.token}` } });
    expect(res.status).to.equal(403);
  });

  it('admin API is accessible with a valid admin token (200)', async () => {
    const login = await api.post('/auth/login', DEMO_ADMIN);
    const res = await api.get('/admin/users', { headers: { Authorization: `Bearer ${login.data.token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('protected user data (profile) requires authentication (401)', async () => {
    const res = await api.get('/profile');
    expect(res.status).to.equal(401);
  });
});
