// APP=http://127.0.0.1:5221 BROWSER=firefox node tests/web-journey.cjs
// All devices, profiles and messaging endpoints are local fixtures. Set AXE=1 to audit each view.
const assert = require('node:assert/strict');
const engine = process.env.BROWSER || 'chromium';
const app = new URL(process.env.APP || 'http://127.0.0.1:5000');
const dark = !!process.env.DARK;
const audit = !!process.env.AXE;
const findings = [];
const line = [[13,80],[13,80.01],[13,80.02]];
const base = {
  id: 'route-0', name: 'Fastest Route', distanceKm: 2.17, durationMin: 10, score: null,
  waypoints: line, steps: [
    {text:'depart straight',distance:'1084 m',distanceM:1084,location:line[0]},
    {text:'turn left onto Station Road',distance:'1084 m',distanceM:1084,location:line[1]},
    {text:'arrive at Tower Park',distance:'0 m',distanceM:0,location:line[2]}
  ]
};

async function exercise(browser) {
  const width = Number(process.env.WIDTH || 1366);
  const page = await browser.newPage({ viewport:{width,height:width < 600 ? 780 : 850},reducedMotion:'reduce' });
  const errors = [], queries = [], shares = [], fixes = [], sessions = [];
  const saved={savedRoutes:[],favoritePlaces:[],places:{home:null,work:null},recentSearches:[],journeyHistory:[],
    preferences:{privacy:{saveJourneyHistory:false,saveRecentSearches:false},notifications:{announcements:true,checkInReminders:false},emergencyContacts:{priorityOrder:[]}}};
  let expired=false, failRefresh=false;
  const saveRequests = [];
  const mapReady = Promise.withResolvers();
  const placesReady = Promise.withResolvers();
  const rerouteReady = Promise.withResolvers();
  page.setDefaultTimeout(30000);
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(dark => {
    if (dark) localStorage.setItem('safeher_theme','dark');
    const watchers = new Map();
    let id = 0, clock = Date.now();
    window.events = [];
    window.open = url => { window.events.push(url); return {location:{},close(){}}; };
    window.SpeechSynthesisUtterance = class { constructor(text) {this.text=text;} };
    window.spoken = [];
    Object.defineProperty(window,'speechSynthesis',{value:{speak(u){window.spoken.push(u.text);},cancel(){}}});
    const fix = (latitude=13,longitude=80,accuracy=6) => ({coords:{latitude,longitude,accuracy},timestamp: clock = Math.max(clock+1, Date.now())});
    window.moveDevice = (...coords) => watchers.forEach(cb=>cb(fix(...coords)));
    Object.defineProperty(navigator,'geolocation',{value:{
      getCurrentPosition(cb){setTimeout(()=>cb(fix()),1);},
      watchPosition(cb){watchers.set(++id,cb);return id;}, clearWatch(n){watchers.delete(n);}
    }});
  },dark);
  await page.route('**/*', async route => {
    const url=new URL(route.request().url()), path=url.pathname;
    if (url.hostname==='tile.openstreetmap.org') await mapReady.promise;
    if (url.hostname==='tile.openstreetmap.org') return route.fulfill({contentType:'image/svg+xml',
      body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'});
    if (url.origin !== app.origin || path.startsWith('/socket.io')) return route.abort();
    if (!path.startsWith('/api/')) return route.continue();
    const json={success:true,sessions:[],facilities:[],notifications:[],contacts:[{id:'1',name:'Test Contact',phone:'+12025550123',is_active:true}]};
    if (path==='/api/auth/config') Object.assign(json,{emailEnabled:true,googleEnabled:false,googleClientId:''});
    if (path==='/api/auth/complete-profile') json.user={...route.request().postDataJSON(),id:'demo',role:'user',profile_complete:true};
    if (path==='/api/auth/change-password'||path==='/api/auth/logout-all') {
      sessions.push(route.request().headers().authorization);
      json.token='updated-'+sessions.length;
    }
    if (path==='/api/facilities') await placesReady.promise;
    if (path==='/api/personalization' && failRefresh) {
      failRefresh=false;
      return route.fulfill({status:503,json:{success:false}});
    }
    if (path==='/api/personalization') json.personalization=saved;
    if (path==='/api/personalization/preferences/privacy') {
      Object.assign(saved.preferences.privacy,route.request().postDataJSON()); json.preferences=saved.preferences.privacy;
    }
    if (path==='/api/personalization/routes') {
      saveRequests.push(route.request().postDataJSON().requestId);
      if (saveRequests.length===1) return route.fulfill({status:503,json:{success:false}});
      json.route={...route.request().postDataJSON(),id:'route-id'}; saved.savedRoutes.push(json.route);
    }
    if (path==='/api/personalization/favorites') {
      json.place={...route.request().postDataJSON(),id:'place-id'};
      saved.favoritePlaces.push(json.place);
      failRefresh=true;
    }
    if(path==='/api/personalization/journeys') {
      json.journey={...route.request().postDataJSON(),id:'trip-id'}; saved.journeyHistory.push(json.journey);
    }
    if (path==='/api/profile' && expired) return route.fulfill({status:401,json:{success:false}});
    if (path==='/api/profile') json.profile={id:'demo',full_name:'Test User',email:'test@example.org',phone:'+12025550121'};
    if (path==='/api/geo/reverse') json.place={city:'Chennai'};
    if (path==='/api/geo/search') json.results=[{name:'Tower Park',lat:13,lng:80.02}];
    if (path==='/api/routes/calculate') {
      const q = Object.fromEntries(url.searchParams);
      queries.push(q);
      if (queries.length===2) {
        await rerouteReady.promise;
        return route.fulfill({status:503,json:{success:false,error:'Route unavailable'}});
      }
      const waypoints = [[+q.startLat,+q.startLng],...line.slice(1)];
      Object.assign(json,{routes:[{...base,waypoints}],mode:'car',modeExact:true,modeApplied:'driving',routingAvailable:true});
    }
    if (path.endsWith('/stop')) json.confirmed = true;
    if (path==='/api/share') {
      const body=route.request().postDataJSON();
      shares.push(body);
      Object.assign(json,{token:'fixture',expiresAt:Date.now()+600000,trackingUrl:'https://example.invalid/t/fixture',drill:body.drill,notifyOnArrival:body.notifyOnArrival});
    }
    if (path.endsWith('/location')) {fixes.push(route.request().postDataJSON()); json.active=true;}
    return route.fulfill({json});
  });
  const button = name => page.getByRole('button',{name,exact:typeof name==='string'}).first();
  async function dismissScrollableDialog(name) {
    const modal=page.locator('dialog[open]');
    await modal.locator('[data-dialog-body]').evaluate(el=>{el.scrollTop=el.scrollHeight;});
    await page.waitForFunction(label=>{
      const el=document.querySelector('dialog[open] button[aria-label="'+label+'"]');
      if (!el) return false;
      const box=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    },name);
    await button(name).click();
    await modal.waitFor({state:'hidden'});
  }
  const tab = async name => page.getByRole('navigation',{name:'Main'}).getByRole('button',{name,exact:true}).click();
  async function check(name) {
    if (await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth+1)) throw Error('Overflow on '+name);
    if (process.env.SCREENSHOTS) await page.screenshot({
      path:process.env.SCREENSHOTS + '/' + width + '-' + name + '.png',fullPage:true
    });
    if (!audit) return;
    if (!await page.evaluate(()=>!!window.axe)) await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    const result = await page.evaluate(async () => {
      const r=await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
      return r.violations.map(v=>[v.id,v.nodes.map(n=>[n.target.join(' '),n.failureSummary.slice(0,165)])]);
    });
    console.log(name,JSON.stringify(result));
    if (result.length) findings.push([name,result]);
  }

  await page.goto(app.href,{waitUntil:'domcontentloaded'});
  await button(/Get Started/i).waitFor();
  await check('intro');
  await button(/Get Started/i).click();
  await button('Create Account').waitFor();
  await check('login');
  await button('Create Account').click();
  await page.locator('#password-checks').waitFor();
  await check('signup');

  await page.evaluate(()=>{
    localStorage.setItem('safeher_user_session',JSON.stringify({id:'demo',role:'user',profile_complete:false}));
    localStorage.setItem('safeher_token','demo');
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await button('Find Routes').waitFor();
  await page.getByText('Loading map…').first().waitFor();
  await page.getByText('Finding nearby support…').waitFor({state:'attached'});
  await page.getByText(/GPS ±6 m/).first().waitFor();
  await page.locator('time[datetime]').first().waitFor();
  await check('loading');
  mapReady.resolve();
  placesReady.resolve();
  await page.getByText('Loading map…').first().waitFor({state:'hidden'});
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', {value:false,configurable:true});
    dispatchEvent(new Event('offline'));
  });
  await page.getByText(/You’re offline/).waitFor();
  await check('offline');
  await page.evaluate(() => {
    delete navigator.onLine;
    dispatchEvent(new Event('online'));
  });
  await page.getByText(/You’re offline/).waitFor({state:'hidden'});
  await check('home');
  await button('Complete your profile').click();
  const dialog=page.getByRole('dialog');
  await dialog.locator('input[type=tel]').waitFor();
  await check('complete-profile');
  await dialog.locator('input[type=tel]').fill('+12025550121');
  await dialog.locator('input[type=date]').fill('1998-08-08');
  await dialog.locator('select').selectOption('prefer_not_to_say');
  await button('Save details').click();
  await dialog.waitFor({state:'hidden'});
  assert.equal(await button('Complete your profile').count(),0);
  await button('My routes & places').click();
  await dialog.getByRole('heading',{name:'History & reminders'}).waitFor();
  await check('my-routes');
  await dialog.getByLabel('Save completed journeys').click();
  await page.getByText('Preference saved.').waitFor();
  assert.equal(await dialog.getByLabel('Save completed journeys').isChecked(), true);
  await dismissScrollableDialog('Close saved trips');
  await tab('Nearby');
  await page.getByText('Nearby Facilities',{exact:true}).waitFor();
  await check('nearby');
  await tab('Profile');
  await button(/Edit Profile/).waitFor();
  await check('profile');
  await button(/Edit Profile/).click();
  await page.getByText(/Edit Profile & Details/).waitFor();
  await check('edit-profile');
  await button('Cancel').click();
  await button('Account security').click();
  await dialog.getByText('Change email address',{exact:true}).click();
  await check('account-security');
  await dialog.locator('input[autocomplete=current-password]').fill('Original1!');
  await dialog.locator('#password').fill('weak');
  assert.equal(await button('Change password').isDisabled(),true);
  await dialog.locator('#password').fill('Different2!');
  await dialog.locator('#confirm-password').fill('Different2!');
  await button('Change password').click();
  await dialog.getByText(/Password changed/).waitFor();
  await button('Sign out other devices').click();
  await dialog.getByText('Other devices signed out.',{exact:true}).waitFor();
  assert.deepEqual(sessions,['Bearer demo','Bearer updated-1']);
  assert.equal(await page.evaluate(()=>localStorage.getItem('safeher_token')),'updated-2');
  await dismissScrollableDialog('Close account dialog');
  await button(/Trusted Contacts/).click();
  await button(/Add Contact/).waitFor();
  await check('contacts');
  await button(/Add Contact/).click();
  await page.locator('#contact-name').waitFor();
  await check('add-contact');
  await button('Cancel').click();
  await page.getByTitle('Edit',{exact:true}).first().click();
  await page.getByText('Edit Trusted Contact').waitFor();
  await check('edit-contact');
  await button('Cancel').click();
  if(width>=1024) {
    await button('Settings').click();
    await button('Close settings').waitFor();
    await check('settings');
    await page.keyboard.press('Escape');
  }
  await tab('SOS');
  await button('Trigger Emergency SOS').waitFor();
  await check('sos');
  await button('Trigger Emergency SOS').click();
  await button('Open Actions Now').click();
  await button(/Dismiss/).waitFor();
  await check('emergency');
  await button(/Dismiss/).click();
  {
    await button('Start practice').click();
    await button('End practice').waitFor();
    assert.equal(shares[0].drill,true);
    assert.deepEqual(shares[0].contactIds,[]);
    assert.equal(fixes.length,1);
    await button('End practice').click();
    await button('Start practice').waitFor();
  }
  assert.deepEqual(await page.evaluate(()=>window.events),[]);
  await tab('Home');
  const dest=page.getByLabel('Destination address or place');
  await dest.fill('Tower Park');
  await dest.press('Enter');
  await button('Start Navigation').waitFor();
  await check('routes');
  await button('Save route or place').click();
  await button('Save route').click();
  await button('Retry save').waitFor();
  assert.equal(await page.getByText('Route saved.').count(),0);
  await check('save-failure');
  await button('Retry save').click();
  await page.getByText('Route saved.').waitFor();
  assert.ok(saveRequests[0]);
  assert.equal(saveRequests[0], saveRequests[1]);
  await button('Add favourite').click();
  await button('Refresh list').click();
  await page.getByText('Favourite added.').waitFor();
  assert.equal(saved.favoritePlaces.length,1);
  assert.equal(saved.savedRoutes[0].destination.lng,80.02);
  await check('save-trip');
  await dismissScrollableDialog('Close saved trips');
  await button('Start Navigation').click();
  await button('End Navigation').waitFor();
  await check('guidance');
  await button('All directions').click();
  await check('steps');
  await button('Close directions').click();
  await page.evaluate(()=>window.moveDevice(13,80,6));
  await button('Automatic voice guidance').click();
  const move = async (...fix)=>page.evaluate(args=>window.moveDevice(...args),fix);
  await move(13,80.0095);
  await page.waitForFunction(()=>window.spoken.some(text=>/In .*turn left onto Station Road/i.test(text)));
  await move(13,80.0101);
  await page.getByText('5 min',{exact:true}).waitFor();
  await move(13.02,80.011,450);
  await page.getByText(/GPS accuracy is too low/).waitFor();
  assert.equal(queries.length,1);
  await move(13.02,80.011);
  await page.getByText(/Off route/).first().waitFor();
  await move(13.02,80.011);
  await page.waitForTimeout(100);
  assert.equal(queries.length,1);
  await move(13.02,80.011);
  await page.getByText(/Off route. Recalculating/).waitFor();
  assert.equal(await page.getByText('Time left',{exact:true}).count(),0);
  await check('rerouting');
  rerouteReady.resolve();
  await page.getByText(/Couldn’t recalculate/).first().waitFor();
  await page.evaluate(()=>{dispatchEvent(new Event('online')); dispatchEvent(new Event('online'));});
  await page.getByText('Time left',{exact:true}).waitFor();
  assert.equal(queries.length,3);
  assert.equal(queries[2].startLat,'13.02');
  assert.equal(queries[1].startLat,'13.02');
  assert.equal(queries[1].destName,'Tower Park');
  await move(13,80.02,100);
  await page.getByText(/GPS accuracy is too low/).waitFor();
  assert.equal(await page.locator('.arrival-check').count(),0);
  const journeyPosted = page.waitForResponse(r=>r.url().endsWith('/api/personalization/journeys'));
  await move(13,80.02);
  await page.getByText('Arrived',{exact:true}).waitFor();
  await page.locator('.arrival-check').waitFor();
  await check('arrival');
  await journeyPosted;
  assert.equal(saved.journeyHistory.length,1);
  expired=true;
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByText(/Your session expired/).waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('safeher_token')),null);
  assert.deepEqual(errors,[]);
  assert.equal(findings.length,0,'See WCAG violations above');
  console.log(engine,width,dark?'dark':'light','passed');
}

(async()=>{
  const browser=await require('playwright')[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH}: {});
  try {await exercise(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e); process.exitCode=1;});
