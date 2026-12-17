import { expect } from 'chai';
import { api, http } from '../helpers/http.js';
import { API_ENDPOINTS } from '../helpers/config.js';

// Security headers expected on API responses.
const EXPECTED_HEADERS = [
  { name: 'x-content-type-options', assert: (v) => v === 'nosniff' },
  { name: 'x-frame-options', assert: (v) => v === 'SAMEORIGIN' },
  { name: 'strict-transport-security', assert: (v) => /max-age=\d+/.test(v) },
  { name: 'x-dns-prefetch-control', assert: (v) => v === 'off' },
  { name: 'x-download-options', assert: (v) => v === 'noopen' },
  { name: 'x-permitted-cross-domain-policies', assert: (v) => v === 'none' },
  { name: 'referrer-policy', assert: (v) => v === 'strict-origin-when-cross-origin' },
  { name: 'cross-origin-opener-policy', assert: (v) => v === 'same-origin' },
  { name: 'origin-agent-cluster', assert: (v) => v === '?1' }
];

describe('Security :: HTTP response headers', () => {
  // A representative sample of API endpoints get the full header matrix.
  const sampled = API_ENDPOINTS.slice(0, 3);

  for (const ep of sampled) {
    for (const h of EXPECTED_HEADERS) {
      it(`GET ${ep.path} sets a secure "${h.name}" header`, async () => {
        const res = await api.get(ep.path);
        const value = res.headers[h.name];
        expect(value, `missing ${h.name}`).to.not.equal(undefined);
        expect(h.assert(value), `bad ${h.name}: ${value}`).to.equal(true);
      });
    }
  }

  it('removes the X-Powered-By header (no framework fingerprinting)', async () => {
    const res = await api.get('/health');
    expect(res.headers['x-powered-by']).to.equal(undefined);
  });

  it('applies security headers to the static site root as well', async () => {
    const res = await http.get('/');
    expect(res.headers['x-content-type-options']).to.equal('nosniff');
    expect(res.headers['x-frame-options']).to.equal('SAMEORIGIN');
  });

  for (const path of ['/', '/index.html', '/login']) {
    it(`allows Google sign-in popups on the React document at ${path}`, async () => {
      const res = await http.get(path);
      expect(res.status).to.equal(200);
      expect(res.headers['content-type']).to.include('text/html');
      expect(res.headers['cross-origin-opener-policy']).to.equal('same-origin-allow-popups');
      expect(res.headers['content-security-policy']).to.match(
        /(?:^|;\s*)style-src [^;]*https:\/\/accounts\.google\.com\/gsi\/style(?:\s|;|$)/
      );
    });
  }

  it('keeps the standalone tracking page isolated from cross-origin popups', async () => {
    const res = await http.get('/t/header-test');
    expect(res.status).to.equal(200);
    expect(res.headers['cross-origin-opener-policy']).to.equal('same-origin');
  });

  it('allows street tiles on both the main map and the standalone tracker', async () => {
    for (const path of ['/', '/t/header-test']) {
      const res = await http.get(path);
      const images = res.headers['content-security-policy'].split(';').find(rule => rule.trim().startsWith('img-src '));
      expect(images.split(/\s+/)).to.include('https://tile.openstreetmap.org');
    }
  });

  it('allows place suggestions only through the Photon search path', async () => {
    const res = await http.get('/');
    const policy = res.headers['content-security-policy'];
    const connections = policy.split(';').find(rule => rule.trim().startsWith('connect-src '));
    expect(connections.split(/\s+/)).to.include('https://photon.komoot.io/api/');
    expect(connections.split(/\s+/)).not.to.include('https://photon.komoot.io');
  });

  it('serves the API as JSON content type', async () => {
    const res = await api.get('/health');
    expect(res.headers['content-type']).to.match(/application\/json/);
  });

  it('does not leak a Server version header', async () => {
    const res = await api.get('/health');
    const server = res.headers['server'] || '';
    expect(/express/i.test(server)).to.equal(false);
  });
});
