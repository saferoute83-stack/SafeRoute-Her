// Browser integration test for the SOS → Trusted Contacts flow.
// Requires the backend (:5000) and the Vite dev client (:5173) running, e.g.:
//   NODE_ENV=development PORT=5000 JWT_SECRET=dev node server/src/index.js &
//   (cd client && npm run dev) &
//   node tests/sos-sharing-ui.cjs
//
// Verifies: authenticated contacts load (JWT header), the two-box SOS layout,
// Emergency Support facilities, individual share → session + WhatsApp link →
// standalone tracker page, and Stop Sharing.
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://127.0.0.1:5000';
const APP = process.env.APP || 'http://127.0.0.1:5173';

(async () => {
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; console.log('  ok -', m); } else { fail++; console.log('  FAIL -', m); } };

  const lr = await fetch(B + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'priya@email.com', password: process.env.DEMO_USER_PASSWORD || 'Priya@123' })
  });
  const ld = await lr.json();
  if (!ld.success) throw new Error('login failed: ' + JSON.stringify(ld));
  ok(!!ld.token, 'backend login returned a JWT');

  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    geolocation: { latitude: 13.0827, longitude: 80.2707 },
    permissions: ['geolocation']
  });
  await ctx.addInitScript(([tok, usr]) => {
    localStorage.setItem('safeher_token', tok);
    localStorage.setItem('safeher_user_session', usr);
    window.__opened = [];
    window.open = function (u) {
      if (u) window.__opened.push(u);
      const loc = {}; Object.defineProperty(loc, 'href', { set: v => window.__opened.push(v), get: () => '' });
      return { location: loc, close() {}, focus() {} };
    };
  }, [ld.token, JSON.stringify(ld.user)]);

  const page = await ctx.newPage();
  const shareResponses = [];
  page.on('response', async (r) => {
    if (r.url().includes('/api/share') && r.request().method() === 'POST') {
      try { shareResponses.push({ url: r.url(), status: r.status(), body: await r.json() }); } catch {}
    }
  });

  // networkidle never settles here (Socket.IO + map tiles keep the network busy).
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  const getStarted = page.getByRole('button', { name: /get started/i });
  if (await getStarted.count()) { await getStarted.first().click(); await page.waitForTimeout(300); }

  // Navigate to the SOS screen via the top navigation (scope to <nav> so this
  // matches the nav item, not the header's quick-SOS trigger).
  await page.locator('nav').getByRole('button', { name: /^SOS$/ }).click();
  await page.waitForTimeout(800);

  ok(await page.getByText('Trusted Contacts').count() > 0, 'SOS shows Box A: Trusted Contacts');
  ok(await page.getByText('Emergency Support').count() > 0, 'SOS shows Box B: Emergency Support');
  ok(await page.getByText(/Call Police|Call Hospital/i).count() > 0, 'Emergency Support lists facilities');

  const shareBtns = page.getByRole('button', { name: /Share Location via WhatsApp/i });
  ok(await shareBtns.count() > 0, 'authenticated contacts loaded with individual Share buttons');

  await shareBtns.first().click();
  await page.waitForTimeout(2500);
  const created = shareResponses.find(r => /\/api\/share$/.test(r.url) && r.status === 201);
  ok(!!created, 'clicking Share created a session (POST /api/share → 201)');
  const opened = await page.evaluate(() => window.__opened || []);
  const wa = opened.find(u => /wa\.me\//.test(u));
  ok(!!wa, 'WhatsApp wa.me URL was opened for the contact');
  ok(!!wa && /\/t\//.test(decodeURIComponent(wa)), 'WhatsApp message contains the /t/ tracking link');
  ok(await page.getByText(/Live location sharing is ON/i).count() > 0, 'active-sharing banner shown');

  if (created && created.body.trackingUrl) {
    const tp = await ctx.newPage();
    await tp.goto(created.body.trackingUrl, { waitUntil: 'domcontentloaded' });
    await tp.waitForTimeout(1000);
    const txt = await tp.content();
    ok(/SafeHer Route · Live Location/.test(txt), 'tracker page renders live-location UI');
    ok(!/id="root"/.test(txt), 'tracker page is standalone (not the SafeHer app shell)');
    await tp.close();
  }

  await page.getByRole('button', { name: /^Stop Sharing$/i }).click({ timeout: 5000 });
  await page.waitForTimeout(600);
  ok(!!shareResponses.find(r => /\/stop$/.test(r.url)), 'Stop Sharing called POST /api/share/:token/stop');

  await browser.close();
  console.log(`\nUI: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('UI test error:', e.message); process.exit(1); });
