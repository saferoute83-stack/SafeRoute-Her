const {chromium}=require('playwright'),http=require('http'),assert=require('node:assert/strict');
const worker=require('fs').readFileSync('client/dist/recover.js');
let count=0,mode='first',posts=0,asset=0;
const server=http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.url==='/recover.js'){res.setHeader('Content-Type','application/javascript');return res.end(worker)}
 if(req.method==='POST'){posts++;res.statusCode=502;return res.end()}
 if(req.url==='/assets/chunk-12345678.js'){
   if(++asset===1){res.statusCode=503;return res.end()}
   res.setHeader('Content-Type','application/javascript');return res.end('window.ok=true;')
 }
 if(req.url==='/?recovered=1'){res.setHeader('Content-Type','text/html');return res.end('<p>Service is back</p>')}
 if(req.url!=='/'){res.statusCode=404;return res.end()}
 count++;res.setHeader('Content-Type','text/html');
 if(mode==='idle' && count<3){
   res.statusCode=502;res.setHeader('X-Render-Routing','no-deploy');
   return res.end('<p>Gateway unavailable</p>');
 }
 if(mode==='first'||mode==='outage'||(mode==='reconnect'&&count<3)){res.statusCode=502;return res.end('<p>Gateway unavailable</p>')}
 if(mode==='slowWake')return setTimeout(()=>res.end('<p>Connected</p>'),49000);
 if(mode==='reconnect')return setTimeout(()=>res.end('<p>Service is back</p>'),3000);
 return res.end('<p>Connected</p>')
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage();
  assert.equal((await page.goto(url)).status(),502);assert.equal(count,1);
  console.log('First visit with no worker reproduces single gateway error');
  mode='setup';await page.goto(url);
  await page.evaluate(async()=>{await navigator.serviceWorker.register('/recover.js');await navigator.serviceWorker.ready});
  await page.reload();
  assert.ok(await page.evaluate(()=>!!navigator.serviceWorker.controller));
  count=0; mode='reconnect';
  const began=Date.now();
  const result=await page.reload({waitUntil:'commit'});
  assert.ok(result.fromServiceWorker());assert.equal(result.status(),200);const call=page.getByRole('link',{name:'Call 112'});
  await call.waitFor({timeout:4500});
  assert.equal(await call.getAttribute('href'),'tel:112');
  console.log('Emergency link visible while still connecting',Date.now()-began,'ms');
  await page.getByText('Service is back').waitFor({timeout:10000});
  assert.equal(count,3);
  console.log('2 gateway errors and delayed recovery',Date.now()-began,'ms, requests',count);
  assert.equal(await page.evaluate(()=>fetch('/api/share',{method:'POST'}).then(r=>r.status)),502);
  assert.equal(posts,1);console.log('Failed simulated private POST never replayed');
  await page.addScriptTag({url:'/assets/chunk-12345678.js'});assert.ok(await page.evaluate(()=>window.ok));assert.equal(asset,2);
  console.log('Asset recovered after 1 retry');
  count=0;mode='idle';
  const idleStart=Date.now();
  await page.goto(url,{waitUntil:'commit'});
  await call.waitFor({timeout:4500});
  console.log('Call link available after confirmed idle response in',Date.now()-idleStart,'ms');
  assert.equal(await call.getAttribute('href'),'tel:112');
  await page.getByText('Service is back').waitFor({timeout:24000});
  assert.equal(count,3);
  assert.ok(Date.now()-idleStart>=16500);
  assert.equal(posts,1);
  console.log('Cold gateway kept the emergency call link and allowed one delayed final attempt');
  if (process.env.TEST_SLOW_WAKE==='1') {
    count=0;mode='slowWake';
    const wake=Date.now();
    await page.goto(url,{waitUntil:'commit'});
    await call.waitFor({timeout:4500});
    assert.equal(await call.getAttribute('href'),'tel:112');
    await page.getByText('Service is back').waitFor({timeout:58000});
    assert.equal(count,1);
    assert.equal(posts,1);
    console.log('Recovered after a long first response in',Date.now()-wake,'ms');
  }
  count=0;mode='outage';
  const failed=await page.goto(url);
  assert.ok(failed.fromServiceWorker());await page.getByText(/Still unable/).waitFor();assert.equal(count,3);
  await page.getByText(/call local emergency services/).waitFor();
  mode='ok';await page.getByRole('link',{name:'Try again'}).click();
  await page.getByText('Connected').waitFor();
  console.log('Prolonged failure offers explicit retry and emergency warning');
 } finally{await browser.close()}
})().catch(e=>{process.exitCode=1;console.error(e.message.slice(0,130))}).finally(()=>server.close())
