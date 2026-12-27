// Run against the built web client. All contacts, maps, GPS and messages are fixtures.
// APP=http://127.0.0.1:5000 node tests/web-safety-ui.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const app = new URL(process.env.APP || 'http://127.0.0.1:5000');

async function exercise(browser, width, height, mode) {
  const page = await browser.newPage({
    viewport: {width, height}, isMobile: width < 600, hasTouch: width < 600,
    reducedMotion: 'reduce'
  });
  const errors = [], requests = [];
  let stopAttempts = 0;
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(mode => {
    localStorage.setItem('safeher_token', 'fixture');
    localStorage.setItem('safeher_user_session', JSON.stringify({ id: 'fixture', role: 'user' }));
    if (mode === 'android') localStorage.setItem('safeher_theme', 'dark');
    window.texts = 0;
    window.messages = [];
    window.open = () => ({
      location: {set href(url) { window.messages.push(url); }}, close() {}
    });
    if (mode === 'android') {
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };
      window.sms = { send(number, msg, opts, success) { ++window.texts; success(); } };
    }
    const fix = (ok, fail) => setTimeout(() => mode === 'denied'
      ? fail({code: 1, PERMISSION_DENIED: 1})
      : ok({timestamp:Date.now(),coords: {latitude: 13.08, longitude: 80.27, accuracy: 15}}), 5);
    let id = 0;
    window.activeWatches = new Set();
    Object.defineProperty(navigator, 'geolocation', {value: {
      getCurrentPosition: fix,
      watchPosition(ok, fail) { fix(ok, fail); window.activeWatches.add(++id); return id; },
      clearWatch(key) { window.activeWatches.delete(key); }
    }});
  }, mode);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (url.origin !== app.origin || path.startsWith('/socket.io')) return route.abort();
    if (!path.startsWith('/api/')) return route.continue();
    requests.push(path);
    const json = {success: true, sessions:[], facilities: [], notifications: [], announcements: []};
    if (path === '/api/profile') json.profile = {id: 'fixture', full_name: 'Test User'};
    if (path === '/api/contacts') json.contacts = [1,2].map(id => ({
      id: String(id), name: 'Test ' + id, phone: '+1202555010' + id, is_active: true
    }));
    if (path === '/api/share') Object.assign(json, {token: 'fixture', trackingUrl: 'https://example.invalid/t/fixture', expiresAt:Date.now()+600000, drill:false,
      receipts:['1','2'].map(contactId=>({contactId,code:contactId.repeat(48)}))});
    if (path.endsWith('/location')) json.active=true;
    if (path.endsWith('/stop')) json.confirmed = true;
    if (path.endsWith('/stop') && ++stopAttempts === 1) return route.fulfill({status:503, json:{success:false}});
    if (path === '/api/geo/reverse') json.place = {city:'Chennai'};
    if (path === '/api/geo/search') json.results = [{name: 'Tower Park', lat: 13.09, lng: 80.21}];
    if (path === '/api/routes/calculate') Object.assign(json, {
      routingAvailable: true, safetyAvailable: false, routes: [{
        id: '1', name: 'Fastest Route', isRecommended: true, score: null, durationMin: 10,
        distanceKm: 8.49, waypoints: [[13.08,80.27],[13.09,80.21]],
        steps: [{text: 'depart right', distance:'104 m'}, {text:'arrive at Tower Park'}],
        firstManeuver: {text: 'depart right', distance: '104 m', street: ''}
      }]
    });
    return route.fulfill({json});
  });
  const button = name => page.getByRole('button',{name, exact:typeof name === 'string'}).first();
  const tab = name => page.getByRole('navigation',{name:'Main'}).getByRole('button',{name, exact:true}).click();
  await page.goto(app.href, {waitUntil:'domcontentloaded', timeout:30000});
  if (mode !== 'denied') {
    const dest = page.getByLabel('Destination address or place');
    await dest.fill('Tower Park');
    await dest.press('Enter');
    await button('Start Navigation').waitFor();
    assert.equal(await page.getByText('Recommended',{exact:true}).count(),0);
    await button('Modify Search').click();
    assert.equal(await dest.inputValue(),'Tower Park');
    await dest.press('Enter');
    await button('Start Navigation').click();
    await page.getByText(/depart right/i).first().waitFor();
    await button('End Navigation').waitFor();
    const zoom = await button('Zoom out').boundingBox();
    const summary = await page.locator('[data-purpose="trip-safety-bar"]').boundingBox();
    assert.ok(zoom.y + zoom.height <= summary.y, 'Map controls clear the trip summary');
    await button('All directions').click();
    await page.getByText('arrive at Tower Park').waitFor();
    await button('Close directions').click();
  }
  await tab('Profile');
  await page.locator('[data-purpose="profile-settings-grid"]').getByText('Trusted Contacts').click();
  await page.getByRole('heading',{name:'Trusted Contacts'}).waitFor();
  await tab('SOS');
  await button('Trigger Emergency SOS').click();
  await button('Open Actions Now').click();
  const dismiss = button(/Dismiss/);
  await dismiss.waitFor();
  const box = await dismiss.boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= height + 1, 'Dismiss accessible');
  assert.equal(await page.evaluate(() => window.texts),0);
  if (mode === 'denied') {
    await page.getByText(/Location unavailable. You can still/).waitFor();
    await button('Open WhatsApp without location').click();
    await page.waitForFunction(() => window.messages.length === 1);
    assert.doesNotMatch(decodeURIComponent(await page.evaluate(() => window.messages[0])),/example.invalid/);
    assert.ok(!requests.includes('/api/share'));
  } else {
    await button(mode === 'android' ? /Text all contacts now/ : 'Share live location on WhatsApp').click();
    await button('Stop Sharing').waitFor();
    await page.waitForFunction(() => window.activeWatches.size >= 2);
    assert.equal(await page.evaluate(() => window.texts),mode === 'android' ? 2 : 0);
    await tab('Home');
    await button('Stop Sharing').waitFor();
    assert.ok(await page.evaluate(() => window.activeWatches.size >= 2));
    await tab('SOS');
    await button('Stop Sharing').click();
    await button('Retry stop').waitFor();
    assert.equal(await page.getByText('You stopped sharing your live location.').count(),0);
    await button('Retry stop').click();
    await page.getByText('You stopped sharing your live location.').waitFor();
    assert.equal(stopAttempts,2);
  }
  assert.ok(!requests.includes('/api/sos'));
  assert.deepEqual(errors,[]);
  console.log(width, mode, 'passed');
  await page.close();
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  try {
    for (const config of [[1366,768,'web'], [320,540,'android'], [390,844,'denied']]) {
      await exercise(browser, ...config);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
