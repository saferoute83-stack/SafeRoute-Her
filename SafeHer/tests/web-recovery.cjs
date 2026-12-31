// Local-only recovery checks. Refuse external requests including WhatsApp.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.env.APP || 'http://127.0.0.1:5221');
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));
async function run(browser) {
  const page = await browser.newPage({viewport:{width:1366,height:860}, reducedMotion:'reduce'});
  page.setDefaultTimeout(15000);
  let contacts = 0, creates = 0, tiles = false, facilities = [], externalMessages=0, updates=0;
  const errors = [];
  page.on('pageerror',e=>errors.push(e.name));
  await page.addInitScript(()=>{
    localStorage.setItem('safeher_token','fixture');
    localStorage.setItem('safeher_user_session',JSON.stringify({id:'fixture',role:'user'}));
    const permission = new EventTarget();
    permission.state = 'denied';
    Object.defineProperty(navigator,'permissions',{value:{query:async()=>permission}});
    let mode = 'denied', watch, counter=0;
    window.suspend = hidden => {
      Object.defineProperty(document,'hidden',{value:hidden, configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      return [!!watch,counter];
    };
    window.change = next => { permission.state=mode=next; permission.dispatchEvent(new Event('change')); };
    window.gps = next => { mode=next; };
    window.move = (lat,accuracy=7) => watch?.({timestamp:Date.now(),coords:{latitude:lat,longitude:80.22229,accuracy}});
    Object.defineProperty(navigator,'geolocation',{value:{
      getCurrentPosition(cb,fail) {
        if (['timeout','denied','off'].includes(mode)) return fail({code:{denied:1,off:2,timeout:3}[mode]});
        cb({timestamp:Date.now()-(mode==='old'?60000:mode==='cached'?5000:0),
          coords:{latitude:13.12349,longitude:80.22229,accuracy:mode==='weak'?500:7}});
      },
      watchPosition(cb){watch=cb;return ++counter;},
      clearWatch(){watch=null;}
    }});
    // Prevent even a navigation to the provider. The handler still runs.
    document.addEventListener('click',e=>{
      if(e.target.closest('a[href^="https://wa.me/"]')) e.preventDefault();
    },true);
  });
  await page.context().route('**/*', async route=>{
    const u=new URL(route.request().url()), p=u.pathname;
    if(u.hostname==='wa.me') externalMessages++;
    if(tiles && u.hostname==='tile.openstreetmap.org') return route.fulfill({
      contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'});
    if(u.origin!==base.origin || p.startsWith('/socket.io')) return route.abort();
    if(!p.startsWith('/api/')) return route.continue();
    const json={success:true,notifications:[],sessions:[],receipts:[],facilities:[],profile:{id:'fixture',full_name:'Check'}};
    if(p==='/api/contacts'){
      if(++contacts===1)return route.fulfill({status:502,body:'Waking up'});
      if(contacts===2)return route.fulfill({status:503,headers:{'Retry-After':'0'},json:{success:false}});
      json.contacts=['a','b','c'].map(id=>({id,name:'Person '+id,phone:id==='b'?'+12025550111':'+12025550112',is_active:true}));
    }
    if(p==='/api/geo/reverse')json.place={area:'Local',city:'Test'};
    if(p==='/api/geo/search')json.results=[{name:'Library',lat:13.14,lng:80.23}];
    if(p==='/api/routes/calculate')Object.assign(json,{
      routingAvailable:true,safetyAvailable:false,
      routes:[{id:'manual',name:'Route',distanceKm:2,durationMin:5,
        waypoints:[[13.12349,80.22229],[13.14,80.23]],
        steps:[{text:'Depart',distance:'2 km'},{text:'Arrive',distance:'0 m'}]}]
    });
    if(p==='/api/facilities')facilities.push(+u.searchParams.get('lat'));
    if(p==='/api/share'){
      if(++creates===1)return route.fulfill({status:502,body:'Waking up'});
      const body=route.request().postDataJSON();
      assert.equal(body.contactIds.length,2);
      const token='a'.repeat(48);
      Object.assign(json,{token,trackingUrl:base.origin+'/t/'+token,expiresAt:Date.now()+60000,drill:false,
        receipts:body.contactIds.map(contactId=>({contactId,code:contactId.repeat(48)}))});
    }
    if(p.endsWith('/location')){ updates++; json.active=true; }
    if(p.endsWith('/stop'))json.confirmed=true;
    return route.fulfill({json});
  });
  const button = name=>page.getByRole('button',{name,exact:true}).first();
  const see = text=>page.getByText(text).first().waitFor();
  const change = name=>page.evaluate(v=>window.change(v),name);
  await page.goto(base.href,{waitUntil:'domcontentloaded'});
  await see(/Location blocked/);
  await see(/Map tiles unavailable/);
  assert.deepEqual(facilities,[]);
  tiles=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.getByText(/Map tiles unavailable/).waitFor({state:'hidden'});
  await change('granted');
  await see(/GPS ±7 m/);
  await see(/Local, Test/);
  assert.equal(facilities.at(-1),13.12349);
  const [active, count] = await page.evaluate(()=>window.suspend(true));
  assert.equal(active,false);
  assert.deepEqual(await page.evaluate(()=>window.suspend(false)), [true,count+1]);
  assert.deepEqual(await page.evaluate(()=>window.suspend(false)), [true,count+1]);
  await page.evaluate(()=>window.move(13.13));
  await page.waitForResponse(r=>r.url().includes('/api/geo/reverse?lat=13.13'));
  assert.equal(facilities.at(-1),13.13);
  await change('denied');
  await see(/Location blocked/);
  assert.equal(await page.locator('.custom-user-marker').count(),0);
  for (const [mode,notice] of [['timeout',/Location timed out/],['off',/Location unavailable/],['old',/No fresh GPS fix/],['weak',/Approximate location/]]) {
    await page.evaluate(m=>window.gps(m),mode);
    await button('Locate me').click();
    await see(notice);
  }
  const pin=page.locator('.custom-user-marker').first();
  await pin.waitFor();
  const box=await pin.boundingBox();
  await page.mouse.move(box.x+24,box.y+24);
  await page.mouse.down();
  await page.mouse.move(box.x+124,box.y+94,{steps:8});
  await page.mouse.up();
  await page.locator('.custom-user-marker[title="Selected starting point"]').waitFor();
  // A manual start stays manual even if OS permission changes.
  await change('granted');
  assert.equal((await page.evaluate(()=>window.suspend(false)))[0],false);
  const dest = page.getByLabel('Destination address or place');
  await dest.fill('Library');
  await dest.press('Enter');
  await button('Start Navigation').click();
  await page.getByRole('button',{name:/Preview from selected start.*Use GPS/}).click();
  await see(/GPS ±7 m/);
  const [running, watches] = await page.evaluate(()=>window.suspend(true));
  assert.equal(running,false);
  // The time is recent enough for the usual age check, but predates the pause.
  await page.evaluate(()=>window.gps('cached'));
  assert.deepEqual(await page.evaluate(()=>window.suspend(false)),[true,watches+1]);
  await see(/No fresh GPS fix/);
  await page.evaluate(()=>{window.gps('granted');window.move(13.12349);});
  await see(/GPS ±7 m/);
  await button('End Navigation').waitFor();
  await change('denied');
  await see(/Location blocked/);
  assert.equal((await page.evaluate(()=>window.suspend(false)))[0],false);
  page.once('dialog',dialog=>dialog.accept());
  await button('End Navigation').click();
  await button('Recenter current location').waitFor();
  await page.evaluate(()=>window.gps('granted'));
  await button('Recenter current location').click();
  await see(/GPS ±7 m/);
  await page.getByRole('navigation',{name:'Main'}).getByRole('button',{name:'SOS',exact:true}).click();
  await page.evaluate(()=>window.gps('weak'));
  await button('Share with All').click();
  await see(/fresh, accurate location is unavailable/);
  assert.equal(creates,0);
  assert.equal(updates,0);
  await page.evaluate(()=>window.gps('granted'));
  await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/api/share') && r.status()===502),
    button('Share with All').click()
  ]);
  await page.locator('[data-delivery=failed]').first().waitFor();
  assert.equal(creates,1);
  assert.equal(await page.locator('a[href^="https://wa.me"]').count(),0);
  await button('Share with All').click();
  const links=page.getByRole('link',{name:/Open WhatsApp for Person/});
  await links.nth(1).waitFor();
  assert.equal(await links.count(),2);
  assert.equal(updates,1);
  await page.evaluate(()=>window.move(13.12349,500));
  await see(/Location updates paused/);
  assert.equal(await links.count(),0);
  assert.equal(updates,1);
  await button('Retry GPS').click();
  await links.nth(1).waitFor();
  assert.equal(updates,2);
  assert.equal(await page.locator('[data-delivery=failed]').count(),0);
  await links.first().click();
  await button('WhatsApp opened').click();
  await page.locator('[data-delivery=opened]').first().waitFor();
  await button('Couldn’t send').click();
  await page.locator('[data-delivery=unsent]').first().waitFor();
  await links.first().click();
  await page.getByRole('button',{name:/I sent it to Person/}).first().click();
  await page.locator('[data-delivery=sent]').first().waitFor();
  assert.equal(await page.locator('[data-delivery=acknowledged]').count(),0);
  await page.evaluate(()=>dispatchEvent(new Event('offline')));
  await see(/Location updates paused/);
  await button('Retry GPS').click();
  await see(/Live location sharing is on/);
  await button('Stop Sharing').click();
  await see(/You stopped sharing/);
  assert.equal(creates,2);
  assert.equal(contacts,3);
  assert.equal(externalMessages,0);
  assert.deepEqual(errors,[]);
  console.log('Recovery passed: gateway, offline map, permission, stale and weak GPS, drag, Nearby, sharing and retry.');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try { await run(browser); } finally { await browser.close(); }
})().catch(e=>{ console.error(e.message.slice(0,400),e.stack?.split('\n').find(l=>l.includes('web-recovery.cjs')));process.exitCode=1; });
