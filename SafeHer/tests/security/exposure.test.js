import { expect } from 'chai';
import { api, http } from '../helpers/http.js';

const SECRET_FILES = [
  '/.env',
  '/server/.env',
  '/client/.env',
  '/.env.local',
  '/server/src/supabase.js.env'
];

describe('Security :: Information exposure', () => {
  for (const f of SECRET_FILES) {
    it(`does not serve the secret file ${f}`, async () => {
      const res = await http.get(f);
      expect(res.status, `unexpectedly served ${f}`).to.equal(404);
    });
  }

  it('an unknown API route returns 404', async () => {
    const res = await api.get('/this-route-does-not-exist');
    expect(res.status).to.equal(404);
  });

  it('malformed JSON returns a clean 400 with no stack trace', async () => {
    const res = await http.post('/api/contacts', '{bad json', {
      headers: { 'Content-Type': 'application/json' }
    });
    expect(res.status).to.equal(400);
    const body = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    expect(body.includes('at JSON.parse')).to.equal(false);
    expect(body.includes('/home/')).to.equal(false);
    expect(body.includes('SyntaxError')).to.equal(false);
  });

  it('the health endpoint does not leak environment variables', async () => {
    const res = await api.get('/health');
    const body = JSON.stringify(res.data);
    expect(body.includes('SUPABASE')).to.equal(false);
    expect(body.includes('SERVICE_ROLE')).to.equal(false);
    expect(body.includes('re_')).to.equal(false);
  });

  it('responses do not contain a hardcoded service-role key', async () => {
    const res = await api.get('/profile');
    const body = JSON.stringify(res.data);
    expect(body.includes('service_role')).to.equal(false);
  });

  it('CORS does not reflect an arbitrary origin (no wildcard)', async () => {
    const res = await api.get('/health', { headers: { Origin: 'https://evil.example.com' } });
    const acao = res.headers['access-control-allow-origin'];
    // A disallowed origin must NOT be echoed back, and no wildcard may be served.
    expect(acao).to.not.equal('*');
    expect(acao).to.not.equal('https://evil.example.com');
  });

  it('server does not advertise its framework via X-Powered-By', async () => {
    const res = await http.get('/');
    expect(res.headers['x-powered-by']).to.equal(undefined);
  });

  it('health check reports an ok status', async () => {
    const res = await api.get('/health');
    expect(res.data.status).to.equal('ok');
  });
});
