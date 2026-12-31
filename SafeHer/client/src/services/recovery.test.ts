import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {readRequest} from './readRequest.ts';

test('repeat visits recover gateway errors with bounded attempts and no private traffic', async () => {
  let listener, attempts=0, status=502;
  const origin='https://site.invalid';
  vm.runInNewContext(readFileSync(new URL('../../public/recover.js',import.meta.url),'utf8'),{
    self:{location:{origin},navigator:{onLine:true},addEventListener:(_,fn)=>{listener=fn;}},
    URL, Response, AbortController, performance, clearTimeout, setTimeout:(fn,ms)=>{if(ms===900 || ms===2500)queueMicrotask(fn);}, fetch:async()=>{attempts++;return new Response('ok',{status});}
  });
  const visit=async(path,method='GET',mode='navigate')=>{
    let answer;
    listener({request:{url:origin+path,mode,method,signal:new AbortController().signal},respondWith(p){answer=p;}});
    return answer;
  };
  for(const path of ['/api/share','/t/private','/verify-email','/?token=private']) assert.equal(await visit(path),undefined);
  assert.equal(await visit('/','POST'),undefined);
  assert.equal(await visit('/','GET','same-origin'),undefined);
  assert.equal(attempts,0);
  const r=await visit('/');
  assert.equal(r.status,503);
  assert.equal(attempts,3);
  assert.equal(r.headers.get('cache-control'),'no-store');
  const html = await r.text();
  assert.match(html,/Try again/);
  assert.match(html,/href="tel:112"/);
  assert.doesNotMatch(html,/http-equiv="refresh"/);
  status=200;
  assert.equal((await visit('/')).status,200);
  assert.equal(attempts,4);
});
test('cancellation prevents a second fetch and explicit provider outages do not loop', async t=>{
  const saved=globalThis.fetch;
  t.after(()=>{globalThis.fetch=saved;});
  const stop=new AbortController();
  let attempts=0;
  globalThis.fetch=async (_,opts)=>{
    attempts++; assert.equal(opts?.method,'GET');
    return new Response(null,{status:502});
  };
  const res=readRequest('/api/routes',{signal:stop.signal});
  setTimeout(()=>stop.abort(),5);
  await assert.rejects(res);
  assert.equal(attempts,1);
  globalThis.fetch=async()=>{attempts++;return Response.json({error:'No router'},{status:503});};
  assert.equal((await readRequest('/api/routes')).status,503);
  assert.equal(attempts,2);
});

test('only same-origin hashed scripts and styles get one gateway retry', async () => {
  let listener, attempts=0;
  const origin='https://site.invalid';
  vm.runInNewContext(readFileSync(new URL('../../public/recover.js',import.meta.url),'utf8'),{
    self:{location:{origin},navigator:{onLine:true},addEventListener:(_,fn)=>{listener=fn;}},
    URL, Response, setTimeout:fn=>fn(), fetch:async()=>new Response('',{status:++attempts%2 ? 504 : 200})
  });
  function request(url,destination='script') {
    let answer;
    listener({request:{url,destination,method:'GET',signal:new AbortController().signal},respondWith(p){answer=p;}});
    return answer;
  }
  assert.equal(await request('https://other.invalid/assets/App-12345678.js'),undefined);
  assert.equal(await request(origin+'/assets/App-12345678.js?secret'),undefined);
  assert.equal(await request(origin+'/api/abc-12345678.js'),undefined);
  assert.equal((await request(origin+'/assets/App-12345678.js')).status,200);
  assert.equal((await request(origin+'/assets/index-1xyz56_8.css','style')).status,200);
  assert.equal(attempts,4);
});

test('a slow homepage offers emergency calling before the network resolves, without replaying a write', async () => {
  const origin = 'https://site.invalid';
  for (const status of [200,403]) {
    let listener, startHelp, finish, calls=0;
    const pending = new Promise(resolve=>{finish=resolve;});
    vm.runInNewContext(readFileSync(new URL('../../public/recover.js',import.meta.url),'utf8'),{
      self:{location:{origin},navigator:{onLine:true},addEventListener:(_,fn)=>{listener=fn;}},
      URL, Response, TextEncoder, ReadableStream, AbortController, performance, clearTimeout,
      setTimeout(fn,ms){if(ms===75000)return; assert.equal(ms,1400);startHelp=fn;},
      fetch(){calls++;return pending;}
    });
    let response;
    listener({request:{method:'GET',mode:'navigate',signal:new AbortController().signal,url:origin+'/'},respondWith(r){response=r;}});
    startHelp();
    const help=await response;
    assert.equal(help.headers.get('cache-control'),'no-store');
    const reader=help.body.getReader();
    const text=async()=>new TextDecoder().decode((await reader.read()).value);
    assert.match(await text(),/href="tel:112"/);
    finish(new Response('private page',{status,headers:{'Content-Type':'text/html'}}));
    const end=await text();
    assert.ok(!end.includes('private page'));
    assert.equal(end.includes('url=/?recovered=1'),status===200);
    assert.equal(calls,1);
  }
});

test('Render wake-up delays only the final home retry and cancels on navigation away',async()=>{
  const origin='https://site.invalid';
  for (const cancel of [false,true]) {
    const navigation=new AbortController();
    let listener, response, elapsed=0;
    const times:number[]=[];
    vm.runInNewContext(readFileSync(new URL('../../public/recover.js',import.meta.url),'utf8'),{
      self:{location:{origin},navigator:{onLine:true},addEventListener:(_,fn)=>{listener=fn;}},
      URL, Response, AbortController, TextEncoder, ReadableStream, performance:{now:()=>elapsed}, clearTimeout,
      setTimeout(fn,ms){
        if (ms===75000 || ms===1400) return;
        queueMicrotask(()=>{
          if(cancel && times.length===2) return navigation.abort();
          elapsed+=ms;
          fn();
        });
      },
      async fetch(){
        times.push(elapsed);
        return new Response('gateway',{status:502,headers:{'X-Render-Routing':'no-deploy'}});
      }
    });
    listener({request:{method:'GET',mode:'navigate',signal:navigation.signal,url:origin+'/'},respondWith(p){response=p;}});
    // A known idle response streams the local emergency screen immediately,
    // even though the simulated slow-response timer above never fires.
    const help = await response;
    assert.equal(help.status,200);
    assert.equal(help.headers.get('cache-control'),'no-store');
    const body = await help.text();
    assert.match(body,/tel:112/);
    assert.match(body,/Still unable to connect/);
    assert.doesNotMatch(body,/url=\/\?recovered=1/);
    assert.deepEqual(times,cancel?[0,900]:[0,900,17000]);
  }
});
