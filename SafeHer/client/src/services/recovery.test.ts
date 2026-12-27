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
    URL, Response, setTimeout:fn=>fn(), fetch:async()=>{attempts++;return new Response('ok',{status});}
  });
  const visit=async(path,method='GET',mode='navigate')=>{
    let answer;
    listener({request:{url:origin+path,mode,method,signal:{aborted:false}},respondWith(p){answer=p;}});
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
  assert.match(await r.text(),/Try again/);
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
    listener({request:{url,destination,method:'GET',signal:{aborted:false}},respondWith(p){answer=p;}});
    return answer;
  }
  assert.equal(await request('https://other.invalid/assets/App-12345678.js'),undefined);
  assert.equal(await request(origin+'/assets/App-12345678.js?secret'),undefined);
  assert.equal(await request(origin+'/api/abc-12345678.js'),undefined);
  assert.equal((await request(origin+'/assets/App-12345678.js')).status,200);
  assert.equal((await request(origin+'/assets/index-1xyz56_8.css','style')).status,200);
  assert.equal(attempts,4);
});
