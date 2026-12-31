// Run against the built web app with Playwright installed:
// APP=http://127.0.0.1:5000 node tests/place-suggestions-ui.cjs
// An isolated session and intercepted requests keep these tests offline.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const app = new URL(process.env.APP || 'http://127.0.0.1:5000');

async function exercise(browser, mobile) {
  const page = await browser.newPage({
    viewport: { width: mobile ? 320 : 1366, height: mobile ? 540 : 860 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
    permissions: ['geolocation'], geolocation: { latitude: 13.08325, longitude: 80.26921 }
  });
  const queries = [], routes = [], searches = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('safeher_user_session', JSON.stringify({ id: 'fixture', role: 'user' }));
    localStorage.setItem('safeher_token', 'fixture');
  });
  const feature = (name, district, lng, lat) => ({
    properties: { name, district, city: 'Chennai' }, geometry: { type: 'Point', coordinates: [lng, lat] }
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const q = url.searchParams.get('q');
    if (url.hostname === 'photon.komoot.io') {
      queries.push(Object.fromEntries(url.searchParams));
      const headers = { 'access-control-allow-origin': '*' };
      if (q === 'closed' || q === 'local metro') return route.fulfill({ status: 503, headers, body: '' });
      if (q === 'slow') await new Promise(resolve => setTimeout(resolve, 900));
      const park = feature('Tower Park', 'Anna Nagar', 80.2142, 13.0865);
      const features = q === 'none' ? [] : q === 'anna' ? [
        feature('Invalid', 'Unknown', 20, 104), park, park,
        feature('Tower Park', 'West', 80.1923, 13.0941)
      ] : [feature(q === 'slow' ? 'Obsolete' : 'Central Station', 'Central', 80.27, 13.08)];
      return route.fulfill({ headers, json: { features } });
    }
    if (url.origin !== app.origin) return route.abort();
    if (url.pathname === '/api/profile') return route.fulfill({ json: { success: true, profile: { full_name: 'Tester' } } });
    if (url.pathname === '/api/geo/reverse') return route.fulfill({ json: { success: true, place: { city: 'Chennai' } } });
    if (url.pathname === '/api/geo/suggest') {
      const payload = route.request().postDataJSON();
      assert.equal(route.request().method(),'POST');
      assert.equal(q,null);
      const results = payload.q === 'local metro' ? [null,
        {name:'Invalid',detail:'Metro',coords:[132,80]},
        {name:'Local Metro Station',detail:'Metro',coords:[13.1,80.2]}] : [];
      return route.fulfill({json:{success:true,results}});
    }
    if (url.pathname === '/api/geo/search') {
      searches.push(q);
      return route.fulfill({ json: { success: true, results: [{ name: q, lat: 13.1, lng: 80.2 }] } });
    }
    if (url.pathname === '/api/routes/calculate') {
      routes.push(Object.fromEntries(url.searchParams));
      return route.fulfill({ status: 503, json: { error: 'Fixture route received' } });
    }
    if (/^\/(api|socket.io)\//.test(url.pathname)) {
      return route.fulfill({ json: { success: true, facilities: [], contacts: [], notifications: [] } });
    }
    return route.continue();
  });
  await page.goto(app.href, { waitUntil: 'domcontentloaded' });
  const start = page.getByRole('combobox', { name: 'Origin point' });
  const end = page.getByRole('combobox', { name: 'Destination address or place' });
  const options = page.getByRole('option').and(page.locator('li'));
  const activate = locator => mobile ? locator.tap() : locator.click();
  await page.getByRole('heading', { name: 'Chennai', exact: true }).waitFor();
  await start.focus();
  await end.fill('an');
  await page.waitForTimeout(450);
  assert.equal(queries.length, 0, 'No automatic search for a GPS label or two letters');
  await end.fill('slow');
  await page.getByText('Searching for places…').waitFor();
  await end.fill('anna');
  await options.nth(1).waitFor();
  await page.waitForTimeout(650);
  assert.equal(await options.count(), 2, 'Invalid, duplicate and stale results are excluded');
  assert.deepEqual(queries.at(-1), { q: 'anna', limit: '8', lang: 'en', lat: '13.08', lon: '80.27' });
  assert.match(await options.nth(1).innerText(), /West/);
  await end.fill('anna west');
  await page.getByRole('option',{name:/Central Station/}).first().waitFor();
  await end.fill('anna');
  await options.nth(1).waitFor();
  assert.equal(queries.filter(item=>item.q==='anna').length,1,'Backspace reuses the same prefix');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (mobile) {
    const bounds = await page.getByRole('listbox').boundingBox();
    const nav = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
    assert.ok(bounds.y + bounds.height <= nav.y, 'List must fit above the bottom bar');
    await activate(options.nth(1));
  } else {
    await end.press('ArrowDown');
    await end.press('ArrowDown');
    assert.equal(await options.nth(1).getAttribute('aria-selected'), 'true');
    await end.press('Enter');
  }
  assert.equal(await end.inputValue(), 'Tower Park');
  await page.locator('.leaflet-marker-icon[title="Tower Park"]').waitFor({ state: 'attached' });
  await start.fill('central');
  await activate(options.first());
  assert.equal(await start.inputValue(), 'Central Station');
  await activate(page.getByRole('button', { name: 'Swap locations' }));
  assert.equal(await start.inputValue(), 'Tower Park');
  assert.equal(await end.inputValue(), 'Central Station');
  if (mobile) {
    await end.fill('none');
    await page.getByText(/No matching places/).waitFor();
    await end.press('Escape');
    await page.getByText(/No matching places/).waitFor({ state: 'hidden' });
    await end.fill('local metro');
    await page.getByRole('option',{name:/Local Metro Station/}).waitFor();
    assert.equal(await options.count(),1);
    assert.ok(!queries.some(query=>query.q==='local metro'),'Local results avoid third-party keystrokes');
    await end.fill('closed');
    await page.getByText(/Suggestions unavailable/).waitFor();
  }
  await activate(page.getByRole('button', { name: 'Find Routes' }));
  await page.getByText('Fixture route received').waitFor();
  assert.deepEqual(searches, mobile ? ['closed'] : []);
  assert.deepEqual(routes, [{
    preview: '1', startLat: '13.0941', startLng: '80.1923', endLat: mobile ? '13.1' : '13.08',
    endLng: mobile ? '80.2' : '80.27', destName: mobile ? 'closed' : 'Central Station'
  }]);
  assert.deepEqual(errors, []);
  console.log(mobile ? 'Mobile selection and fallback passed' : 'Desktop keyboard selection and routing passed');
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    await exercise(browser, false);
    await exercise(browser, true);
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
