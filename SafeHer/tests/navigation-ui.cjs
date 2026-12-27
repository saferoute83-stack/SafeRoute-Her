// APP=http://127.0.0.1:5000 node tests/navigation-ui.cjs
// Playwright runs against the built client. No location, speech or network data leave the test.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const app = new URL(process.env.APP || 'http://127.0.0.1:5000');

const routes = [
  ['Safest Route', 5.8, 18, 82], ['Shortest Route', 4.9, 20, 0], ['Fastest Route', 6.2, 15, 64]
].map(([name, distanceKm, durationMin, score], i) => ({
  id: 'route-' + i, name, distanceKm, durationMin, isRecommended: i === 0,
  score, safetyAvailable: true, coveragePct: score, policeCount: 4 - i,
  hospitalCount: 3 - i, pharmacyCount: 5 - i, metroCount: 2 - i,
  nearestHospitalM: 400, nearestPoliceM: 230,
  waypoints: [[13.08,80.27],[13.09 + i * .008,80.26],[13.1,80.24],[13.09,80.21]],
  steps: [
    { text: 'depart straight onto Park Avenue', distance: '180 m' },
    { text: 'turn left onto Second Avenue', distance: '120 m' },
    { text: 'arrive at Tower Park', distance: '0 m' }
  ]
}));

async function exercise(browser, width, height, dark) {
  const page = await browser.newPage({viewport:{width,height}, reducedMotion:'reduce',
    isMobile: width < 600, hasTouch: width < 600, permissions:['geolocation'],
    geolocation: {latitude:13.08, longitude:80.27}});
  page.setDefaultTimeout(16000);
  const errors = [], queries = [];
  let walkingReady = false, incomplete = false, same = false, pair = false;
  let finishSlow;
  const slow = new Promise(resolve => { finishSlow = resolve; });
  const photo = async name => {
    if (process.env.SCREENSHOTS) await page.screenshot({
      path: process.env.SCREENSHOTS + '/' + width + '-' + name + '.png', fullPage: true
    });
  };
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(dark => {
    localStorage.setItem('safeher_user_session', JSON.stringify({ id: 'tester', role:'user' }));
    localStorage.setItem('safeher_token', 'fixture');
    if (dark) localStorage.setItem('safeher_theme','dark');
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    Object.defineProperty(window, 'speechSynthesis', {value:{cancel(){},speak(item){window.spoken=item.text;}}});
  },dark);

  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'tile.openstreetmap.org') {
      return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="100%" height="100%" fill="#e5eee6"/></svg>'});
    }
    const path = url.pathname;
    if (url.origin !== app.origin || path.startsWith('/socket.io')) return route.abort();
    if (!path.startsWith('/api/')) return route.continue();
    const json = {success:true,facilities:[],contacts:[],notifications:[]};
    if (path === '/api/profile') json.profile = {id:'tester',full_name:'Gowtham'};
    if (path === '/api/geo/reverse') json.place = {city:'Chennai'};
    if (path === '/api/geo/search') json.results = [{name:'Tower Park',lat:13.09,lng:80.21}];
    if (path === '/api/routes/calculate') {
      const {mode = 'car', destName} = Object.fromEntries(url.searchParams);
      queries.push({mode,destName});
      Object.assign(json, {routingAvailable:true, safetyAvailable:true, routes});
      if (mode === 'two_wheeler') {
        await slow;
        Object.assign(json, { mode, modeExact: true, modeApplied: 'motorcycle' });
        json.routes = [routes[0]];
      }
      // A legacy server silently returns driving geometry for a walking request.
      if (mode === 'walk') Object.assign(json, {mode, modeExact: walkingReady, modeApplied: walkingReady ? 'foot' : 'driving'});
      if (pair) json.routes = [{ ...routes[0], durationMin:14 },routes[1],routes[2]];
      if (same) json.routes = [{ ...routes[0], distanceKm:4.5, durationMin:14 },routes[1],routes[2]];
      if (incomplete) json.routes = [routes[0], { ...routes[1], score:null, safetyAvailable:false }];
    }
    return route.fulfill({json});
  });
  const button = name => page.getByRole('button', {name, exact:typeof name === 'string'}).first();
  const mode = name => page.getByRole('radio', {name, exact:true});
  const choose = name => mode(name).locator('..').click();
  const cards = page.locator('.trip-card');
  const noOverflow = async () => assert.ok(await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth), 'viewport width ' + width);

  await page.goto(app.href, {waitUntil:'domcontentloaded'});
  await button('Find Routes').waitFor();
  await photo('home');
  const cta = await button('Find Routes').boundingBox();
  const tabs = await page.getByRole('navigation',{name:'Main'}).boundingBox();
  if (width < 600) assert.ok(cta.y + cta.height <= tabs.y, 'Find Routes is above the bottom bar');
  await noOverflow();
  assert.ok(await mode('Car').isChecked());
  await choose('Walk');
  const dest = page.getByLabel('Destination address or place');
  await dest.fill('Tower Park');
  await dest.press('Enter');
  await page.getByText('Walking routes are unavailable').waitFor();
  await page.getByText(/couldn’t confirm a pedestrian route/).waitFor();
  assert.equal(await cards.count(),0);
  assert.equal(await button('Start Navigation').count(),0);
  await photo('unavailable');
  await choose('Two-wheeler');
  await page.getByText(/Finding two-wheeler/).waitFor();
  await mode('Two-wheeler').press('ArrowLeft');
  await button('Start Navigation').waitFor();
  finishSlow();
  await page.getByText('Recommended',{exact:true}).waitFor();
  const titles = ['Safest Route','Fastest Route','Shortest Route'];
  assert.deepEqual(await cards.locator('h2').allTextContents(), titles);
  assert.equal(await page.locator('.route-match').count(),0);
  assert.equal(await page.locator('.trip-stats').getByText('0/100',{exact:true}).count(),1);
  assert.ok(await mode('Car').isChecked());
  await noOverflow();
  await photo('compare');
  if (width < 768) assert.equal(await cards.getByText('Most Nearby Support').count(),1);
  await button(/View on Map · Shortest Route/).click();
  await page.locator('.trip-detail').getByText(/5 min vs fastest/).waitFor();
  assert.equal(await button(/View on Map · Shortest Route/).getAttribute('aria-pressed'),'true');
  await photo('selected');
  walkingReady = true;
  await choose('Walk');
  await page.locator('.trip-detail').getByText(/Walking/).waitFor();
  await button(/View on Map · Fastest Route/).click();
  await button('Start Navigation').click();
  await page.getByText(/Step 1 of 3/).waitFor();
  await page.getByText(/Walking · Fastest Route/).waitFor();
  assert.ok(await button('Previous step').isDisabled());
  await button('Next step').click();
  await page.getByText(/Step 2 of 3/).waitFor();
  await button('Read current direction aloud').click();
  assert.equal(await page.evaluate(() => window.spoken),'turn left onto Second Avenue');
  const bar = await page.locator('.trip-summary').boundingBox();
  const zoom = await button('Zoom out').boundingBox();
  assert.ok(zoom.y + zoom.height <= bar.y, 'zoom buttons remain reachable');
  assert.ok(bar.y + bar.height <= height, 'trip summary fits screen');
  await noOverflow();
  await photo('nav');
  await button('All directions').click();
  await photo('steps');
  await button(/arrive at Tower Park/i).click();
  await page.getByText(/Step 3 of 3/).waitFor();
  assert.ok(await button('Next step').isDisabled());
  await button('Previous step').click();
  await page.getByText(/Step 2 of 3/).waitFor();
  page.on('dialog', d => d.accept());
  await button('End Navigation').click();
  // This is a new trip. Supply a fresh fixture fix even on slow test machines.
  await page.context().setGeolocation({latitude:13.08,longitude:80.27,accuracy:8});
  await button('Find Routes').waitFor();
  assert.ok(await mode('Walk').isChecked());
  assert.equal(await dest.inputValue(),'Tower Park');
  assert.deepEqual(queries.map(q => q.mode), ['walk','two_wheeler','car','walk']);
  assert.ok(queries.every(q => q.destName === 'Tower Park'));
  same = true;
  await choose('Car');
  await button('Find Routes').click();
  const popup = page.locator('.route-match');
  await popup.getByText('Safest, Fastest and Shortest follow the same path.').waitFor();
  assert.deepEqual(await cards.locator('h2').allTextContents(), titles);
  assert.equal(await cards.getByText('All three share this path').count(),3);
  assert.equal(await page.getByRole('group',{name:'Other paths'}).getByRole('button').count(),2);
  await noOverflow();
  if (width < 768) {
    const box = await popup.boundingBox();
    const switcher = await page.locator('.trip-header .travel-modes').boundingBox();
    assert.ok(box.y + box.height <= switcher.y, 'Notice clears mode switcher and cards');
    assert.ok(box.x > 60 && box.x + box.width < width - 60, 'Back and map controls remain reachable');
  }
  await photo('match');
  await button('Close same route notice').click();
  await popup.waitFor({state:'hidden'});
  await button(/View on Map · Fastest Route/).click();
  await page.locator('.trip-detail h2').getByText('Fastest Route').waitFor();
  assert.equal(await cards.locator('button[aria-pressed=true]').count(),1);
  assert.equal(await popup.count(),0);
  await button(/Alternative 1/).click();
  await page.locator('.trip-detail').getByText(/4.9 km/).waitFor();
  await button(/View on Map · Shortest Route/).click();
  await button('Start Navigation').click();
  await page.getByText(/Driving · Shortest Route/).waitFor();
  same = false;
  pair = true;
  await button('End Navigation').click();
  // This is a new trip. Supply a fresh fixture fix even on slow test machines.
  await page.context().setGeolocation({latitude:13.08,longitude:80.27,accuracy:8});
  await button('Find Routes').click();
  await popup.getByText('Safest and Fastest follow the same path.').waitFor();
  assert.equal(await cards.nth(0).getByText('Same path as Fastest').count(),1);
  assert.equal(await cards.nth(1).getByText('Same path as Safest').count(),1);
  await photo('pair');
  await button(/View on Map · Fastest Route/).click();
  await popup.waitFor({state:'hidden'});
  pair = false;
  if (width === 1366) {
    await choose('Two-wheeler');
    await page.getByText('One route found for this trip').waitFor();
    assert.equal(await page.getByText('Recommended',{exact:true}).count(),0);
    assert.deepEqual(await cards.locator('h2').allTextContents(), titles);
    assert.equal(await button(/View on Map · Safest/).count(),0);
    await popup.getByText('Fastest and Shortest follow the same path.').waitFor();
    await page.keyboard.press('Escape');
    await popup.waitFor({state:'hidden'});
    await page.locator('.trip-detail').getByText(/Two-wheeler/).waitFor();
    incomplete = true;
    await choose('Car');
    await page.getByText(/Support data is incomplete/).waitFor();
    assert.equal(await page.getByText('Recommended',{exact:true}).count(),0);
    assert.deepEqual(await cards.locator('h2').allTextContents(), titles);
    assert.equal(await cards.filter({ hasText: 'Safest Route' }).getByText('Comparison unavailable').count(),1);
    assert.equal(await cards.filter({ hasText: 'Fastest Route' }).getByText('82/100').count(),1);
    assert.equal(await cards.filter({ hasText: 'Shortest Route' }).getByText('Facility counts unavailable').count(),1);
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Passed ' + width + 'x' + height + (dark ? ' dark' : ' light'));
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    for (const config of [[1366,768,false],[390,844,true],[320,540,false],[1024,768,true]]) {
      await exercise(browser,...config);
    }
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
