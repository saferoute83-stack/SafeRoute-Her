// Isolated app in memory, no email/SMS providers and no database credentials.
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {setTimeout: delay} = require('node:timers/promises');
const port = Number(process.env.LOCAL_SMOKE_PORT || 5394);
const base = 'http://127.0.0.1:' + port;
const bundled = process.argv.includes('--bundle');
if (bundled) require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'../scripts/pack-web.mjs')]);
const entry = bundled ? 'release.mjs' : 'index.js';
const child = spawn(process.execPath,[path.resolve(__dirname,'../server/src',entry)], {
  env:{ PATH:process.env.PATH, PRECOMPRESSED_WEB:bundled ? '1' : '0', PREPARED_MAPS:bundled ? '1' : '0', NODE_ENV:'test', PORT:String(port), APP_BASE_URL:base,
    SUPABASE_URL:'',SUPABASE_ANON_KEY:'',SUPABASE_SERVICE_ROLE_KEY:'',GOOGLE_CLIENT_ID:'',
    SMTP_HOST:'',SMTP_USER:'',SMTP_PASS:'',JWT_SECRET:randomUUID(),RENDER_GIT_COMMIT:'smoke' },
  stdio:'ignore'
});
async function api(route,method='GET',body,token,status=200){
  const r=await fetch(base+'/api/'+route,{method,headers:{'Content-Type':'application/json',
    ...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  assert.equal(r.status,status,route.split('/')[0]+' expected '+status+' received '+r.status);
  return r.json();
}
// The standalone tracker depends on the Socket.IO client shipped by the
// server. Verify both the static file and a real local transport handshake.
async function checkTrackerTransport() {
  const response = await fetch(base+'/socket.io/socket.io.js');
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type') || '',/javascript/);
  assert.match((await response.text()).slice(0,150),/Socket.IO/i);
  const WebSocket = globalThis.WebSocket;
  const ws = new WebSocket(base.replace('http:', 'ws:')+'/socket.io/?EIO=4&transport=websocket');
  let timer;
  try {
    await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('Local socket timed out')),5000);
      ws.addEventListener('error',()=>reject(Error('Socket handshake failed')));
      ws.addEventListener('message',message=>{
        const frame=message.data;
        if (frame.startsWith('0{')) ws.send('40');
        if (frame.startsWith('40{')) resolve();
      });
    });
  } finally {
    clearTimeout(timer);
    ws.close();
  }
  console.log('Tracker script and local WebSocket handshake passed');
}
async function exercise(){
  for(let i=0;i<70;i++){
    if(child.exitCode!==null) throw Error('Local fixture failed to start');
    const ready = await fetch(base+'/api/ready').then(r=>r.json()).catch(()=>null);
    if(ready?.revision==='smoke') break;
    if(i===69) throw Error('Local fixture unavailable');
    await delay(150);
  }
  for (const [path, status] of [['/api/health',200],['/api/unmatched.js',404],['/api',404]]) {
    const response=await fetch(base+path);
    assert.equal(response.status,status);
    assert.match(response.headers.get('cache-control')||'',/no-store/);
    assert.match(response.headers.get('content-type')||'',/application\/json/);
    const body=await response.json();
    if(status===200) assert.equal(body.status,'ok');
    else assert.equal(body.success,false);
  }
  const entry=await fetch(base+'/');
  assert.equal(entry.status,200);
  assert.match(entry.headers.get('cache-control')||'',/no-cache/);
  const html = await entry.text();
  assert.match(html,/SafeHer Route/);
  if (bundled) {
    for (const ext of ['js','css']) {
      const url = html.match(new RegExp('/assets/index-[\\w-]+\\.'+ext))[0];
      const expected = require('node:fs').readFileSync(path.join(__dirname,'../client/dist',url));
      for (const encoding of ['gzip','br','identity']) {
        const response = await fetch(base+url,{headers:{'Accept-Encoding':encoding}});
        assert.equal(response.status,200);
        assert.equal(response.headers.get('content-encoding'),encoding==='identity'?null:encoding);
        assert.match(response.headers.get('content-type'),ext==='js'?/javascript/:/text\/css/);
        assert.match(response.headers.get('cache-control'),/immutable/);
        assert.match(response.headers.get('vary'),/Accept-Encoding/i);
        assert.deepEqual(Buffer.from(await response.arrayBuffer()),expected);
      }
      const head = await fetch(base+url,{method:'HEAD',headers:{'Accept-Encoding':'br;q=0, gzip'}});
      assert.equal(head.headers.get('content-encoding'),'gzip');
      assert.equal((await head.arrayBuffer()).byteLength,0);
    }
    for (const route of ['/recover.js','/verify-email','/api/health','/assets/missing-12345678.js']) {
      const response = await fetch(base+route);
      assert.doesNotMatch(response.headers.get('cache-control')||'',/immutable/);
    }
    console.log('Packed JS and CSS match source bytes for Brotli, gzip and identity');
  }
  await checkTrackerTransport();
  const p={full_name:'Browser fixture',email:'test1@example.invalid',gender:'woman',date_of_birth:'1994-03-05',phone:'+12025550101',password:'Example7!'};
  for(const patch of [{phone:'123'},{date_of_birth:'2020-02-31'},{gender:'invalid'},{password:'short'}])
    await api('auth/register','POST',{...p,...patch},null,400);
  const a=await api('auth/register','POST',p);
  const b=await api('auth/register','POST',{...p,email:'test2@example.invalid'});
  await api('auth/register','POST',{...p,email:p.email.toUpperCase()},null,400);
  const session=await api('auth/login','POST',p);
  const rotated=await api('auth/logout-all','POST',{},a.token);
  await api('profile','GET',undefined,session.token,401);
  const token=rotated.token || (await api('auth/login','POST',p)).token;
  await api('profile','GET',undefined,token);
  await api('admin/health','GET',undefined,token,403);
  const live=await api('live','POST',{current_lat:13,current_lng:80},token,201);
  const address='live/'+live.session.id;
  await api(address,'PUT',{current_lat:14,current_lng:81},b.token,403);
  await api(address,'DELETE',undefined,b.token,403);
  assert.equal((await api(address)).session.current_lat,13);
  await api(address,'DELETE',undefined,token);
  await api(address,'GET',undefined,null,410);
  const link=await api('share','POST',{drill:true,notifyOnArrival:true},token,201);
  await api('share/'+link.token+'/location','POST',{lat:91,lng:80},token,400);
  await api('share/'+link.token+'/location','POST',{lat:13,lng:80,accuracy:8},token);
  const view=await api('share/'+link.token);
  assert.ok(view.drill && !view.history && !view.ownerId);
  const page=await fetch(link.trackingUrl);
  assert.ok(page.headers.get('cache-control').includes('no-store'));
  assert.ok((await page.text()).includes('/tracker.js'));
  const timings=[];
  const start=performance.now();
  await Promise.all(Array.from({length:10},async()=>{
    for(let i=0;i<25;i++){
      const before=performance.now();
      await api(i%2?'profile':'personalization','GET',undefined,token);
      timings.push(performance.now()-before);
    }
  }));
  const elapsed=performance.now()-start;
  timings.sort((x,y)=>x-y);
  console.log('Local authenticated reads',timings.length,'concurrency 10, p50 ms',timings[124].toFixed(1),
    'p95 ms',timings[237].toFixed(1),'requests/s',Math.round(250000/elapsed));
  await api('auth/delete-account','POST',{},token,400);
  await api('auth/delete-account','POST',{confirmation:'DELETE'},token);
  await api('share/'+link.token,'GET',undefined,null,404);
  await api('profile','GET',undefined,token,401);
  await api('profile','GET',undefined,b.token);
  console.log('Registration, session revocation, owner isolation, legacy and current sharing, deletion passed');
}
exercise().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>child.kill());
