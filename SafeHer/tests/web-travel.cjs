// Full local browser + server, in-memory accounts, no external navigation or messages.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { setTimeout: wait } = require('node:timers/promises');
const path = require('node:path');
const port = 5397;
const base = 'http://127.0.0.1:' + port;
const service = spawn(process.execPath,[path.join(__dirname,'../server/src/index.js')], {
  env:{PATH:process.env.PATH,PORT:String(port),APP_BASE_URL:base,NODE_ENV:'test',
    SUPABASE_URL:'',SUPABASE_SERVICE_ROLE_KEY:'',SUPABASE_ANON_KEY:'',SMTP_HOST:'',GOOGLE_CLIENT_ID:'',
    JWT_SECRET:randomUUID(),RENDER_GIT_COMMIT:'browser-fixture'},stdio:'ignore'
});
let browser;
async function run() {
  for(let i=0; i<120; i++) {
    if (service.exitCode!==null) throw Error('Local server unavailable');
    const ready=await fetch(base+'/api/ready').then(r=>r.json()).catch(()=>null);
    if(ready?.regionalRouting && ready.revision==='browser-fixt') break;
    if(i===119) throw Error('Regional graph unavailable');
    await wait(200);
  }
  const details={full_name:'Travel Test',email:'travel@example.invalid',phone:'+12025550101',
    password:'Example7!',gender:'woman',date_of_birth:'1994-03-05'};
  const post=async (route,body,token) => {
    const res=await fetch(base+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json',
      ...(token ? { Authorization:'Bearer '+token } : {})}, body:JSON.stringify(body)});
    assert.ok(res.ok,route);
    return res.json();
  };
  const {token}=await post('auth/register',details);
  for (const i of [1,2]) await post('contacts',{name:'Test '+i,phone:'+1202555012'+i,relationship:'Family'},token);
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const sender=await browser.newContext({viewport:{width:1366,height:840},
    permissions:['geolocation'],geolocation:{latitude:13.085,longitude:80.211,accuracy:8}});
  const target=await browser.newContext({viewport:{width:390,height:850}});
  const errors=[];
  for(const c of [sender,target]) {
    c.on('page',p=>p.on('pageerror',e=>errors.push(e.name)));
    await c.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(url.hostname==='tile.openstreetmap.org') return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'});
      if(url.origin!==base) return r.abort();
      if(url.pathname==='/api/geo/search') return r.fulfill({json:{success:true,results:[{name:'Central',lat:13.0827,lng:80.2707}]}});
      if(url.pathname==='/api/geo/reverse') return r.fulfill({json:{success:true,place:{city:'Chennai'}}});
      return r.continue();
    });
  }
  // Emulate an older mobile browser's cancellation API.
  await sender.addInitScript(()=>{Object.defineProperty(AbortSignal,'any',{value:undefined});});
  const page=await sender.newPage();
  const btn=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first();
  const tab=name=>page.getByRole('navigation',{name:'Main'}).getByRole('button',{name,exact:true}).click();
  page.setDefaultTimeout(20000);
  await page.goto(base);
  await btn(/Get Started/i).click();
  await page.locator('input[type=email]').fill(details.email);
  await page.locator('#password').fill(details.password);
  await btn('Sign In').click();
  await btn('Enable location').click();
  await page.getByText(/GPS ±8 m/).first().waitFor();
  await tab('Nearby');
  await btn('Pharmacies').click();
  await btn('Show Route').waitFor();
  assert.ok(await page.locator('article').count() > 0);
  await tab('Home');
  const dest=page.getByLabel('Destination address or place');
  await dest.fill('Central');
  await dest.press('Enter');
  for (const name of ['Car','Two-wheeler','Walk']) {
    if(name!=='Car') await page.getByRole('radio',{name,exact:true}).locator('..').click();
    await page.getByText(/Chennai streets/).first().waitFor();
    assert.equal(await page.locator('.trip-card').count(),3);
    assert.deepEqual(await page.locator('.trip-card h2').allTextContents(),['Safest Route','Fastest Route','Shortest Route']);
    for (const priority of ['Fastest','Shortest','Safest']) {
      await btn(new RegExp('View on Map · '+priority+' Route')).click();
      assert.equal(await page.locator('.trip-detail h2').innerText(), priority+' Route');
    }
    await page.locator('.leaflet-overlay-pane path.trip-trace').waitFor({state:'attached'});
    assert.equal(await page.locator('.leaflet-overlay-pane path[stroke-dasharray]').count(),2);
    if(name==='Car' && process.env.TRAVEL_SCREEN) await page.screenshot({path:process.env.TRAVEL_SCREEN,fullPage:true});
  }
  await tab('SOS');
  await page.getByText('Test 1', {exact:true}).first().waitFor();
  await page.getByText('Test 2', {exact:true}).first().waitFor();
  await sender.setGeolocation({latitude:13.085,longitude:80.211,accuracy:8});
  await require('./sos-sharing-ui.cjs')(page,btn);
  await btn('Share with All').click();
  const links=page.getByRole('link',{name:/Open WhatsApp for Test/});
  await links.nth(1).waitFor();
  const urls=await links.evaluateAll(items=>items.map(i=>new URL(i.href).searchParams.get('text').match(/http:\/\/[^\s]+/)[0]));
  assert.equal(urls.length,2);
  const [one,two]=urls.map(s=>new URL(s));
  assert.equal(one.origin,base);
  assert.equal(one.pathname,two.pathname);
  assert.notEqual(one.hash,two.hash);
  const recipient=await target.newPage();
  await recipient.goto(one.href);
  assert.equal(await recipient.locator('#root').count(),0);
  assert.ok((await recipient.title()).includes('SafeHer Route'));
  assert.equal(await page.locator('[data-delivery="acknowledged"]').count(),0);
  await recipient.getByRole('button',{name:'Confirm I received this link'}).click();
  await recipient.getByText('Receipt confirmed',{exact:true}).waitFor();
  await page.locator('article [data-delivery="acknowledged"],[data-delivery="acknowledged"]').first().waitFor();
  assert.ok(await page.locator('[data-delivery="queued"]').count()>=1);
  await btn('Stop Sharing').click();
  await page.getByText('You stopped sharing your live location.').waitFor();
  const ended=await fetch(base+'/api/share/'+one.pathname.split('/').at(-1));
  assert.ok(ended.status===410);
  await recipient.getByText('Sharing ended',{exact:true}).waitFor();
  assert.equal(await recipient.locator('#openMaps').getAttribute('href'),null);
  assert.equal(await recipient.locator('#receiptPanel').isVisible(),false);
  // A tab restart must leave the owner a way to revoke a lost link.
  await sender.setGeolocation({latitude:13.085,longitude:80.211,accuracy:8});
  const [created]=await Promise.all([page.waitForResponse(r=>r.url()===base+'/api/share' && r.request().method()==='POST'),btn('Share Location via WhatsApp').click()]);
  assert.equal(created.status(),201);
  await page.getByRole('link',{name:/Open WhatsApp for Test/}).waitFor();
  const draft=new URL(await page.getByRole('link',{name:/Open WhatsApp for Test/}).getAttribute('href'));
  assert.equal(draft.origin,'https://wa.me');
  assert.ok(draft.searchParams.get('text').includes((await created.json()).trackingUrl));
  const open = async () => {
    const r=await fetch(base+'/api/share/active',{headers:{Authorization:'Bearer '+token}});
    assert.equal(r.status,200);
    return (await r.json()).sessions;
  };
  assert.equal((await open()).length,1);
  await page.reload({waitUntil:'domcontentloaded'});
  await tab('SOS');
  await btn('Stop earlier link').click();
  await page.getByText('Tracking link stopped.').waitFor();
  assert.equal((await open()).length,0);
  const license = await fetch(base+'/map-data');
  assert.ok((await license.text()).includes('Open Database License'));
  for (const file of ['chennai.bin.gz','south-india.json.gz']) {
    const data = await fetch(base+'/map-data/'+file,{method:'HEAD'});
    assert.ok(data.ok && Number(data.headers.get('content-length'))>1000000);
  }
  assert.deepEqual(errors,[]);
  console.log('Login GPS, Nearby, three route previews in all modes, two private links, receipt and stop passed');
}
run().catch(e=>{console.error(e.message.replace(/[a-f0-9]{48}/g,'[private]'),e.stack?.split('\n').find(l=>l.includes('web-travel.cjs')));process.exitCode=1;})
  .finally(async()=>{await browser?.close();service.kill();});
