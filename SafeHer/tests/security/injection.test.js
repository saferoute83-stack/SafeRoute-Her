import { expect } from 'chai';
import { api } from '../helpers/http.js';
import { INJECTION_PAYLOADS } from '../helpers/config.js';

// Endpoints that accept user-controlled query input.
const QUERY_TARGETS = [
  (p) => ({ path: '/facilities', params: { query: p, category: p } }),
  (p) => ({ path: '/routes/calculate', params: { origin: p, destination: p } })
];

describe('Security :: Injection resilience (SQLi / XSS / traversal / command)', () => {
  for (const payload of INJECTION_PAYLOADS) {
    for (const target of QUERY_TARGETS) {
      const t = target(payload);
      it(`handles payload ${JSON.stringify(payload)} on ${t.path} without a server error`, async () => {
        const res = await api.get(t.path, { params: t.params });
        // The server must never crash (5xx) on malicious input.
        expect(res.status, `status was ${res.status}`).to.be.below(500);
      });
    }
  }

  // Reflected-XSS style check: the payload must not come back as an executable script tag.
  for (const payload of INJECTION_PAYLOADS.filter((p) => p.includes('<'))) {
    it(`does not reflect ${JSON.stringify(payload)} unescaped in the facilities response`, async () => {
      const res = await api.get('/facilities', { params: { query: payload } });
      const body = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
      expect(body.includes('<script>alert(1)</script>')).to.equal(false);
    });
  }

  it('does not expose /etc/passwd via a traversal query', async () => {
    const res = await api.get('/facilities', { params: { query: '../../../../etc/passwd' } });
    const body = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    expect(body.includes('root:x:0:0')).to.equal(false);
  });

  it('rejects an oversized JSON body (>1mb) with 413', async () => {
    const big = { blob: 'A'.repeat(1_200_000) };
    const res = await api.post('/contacts', big);
    expect(res.status).to.equal(413);
  });
});
