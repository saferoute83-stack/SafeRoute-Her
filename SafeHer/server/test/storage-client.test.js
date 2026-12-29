import test from 'node:test';
import assert from 'node:assert/strict';

// Test REST and RPC transport in memory. Never connect to Supabase.
process.env.SUPABASE_URL='https://fixture.invalid/rest/v1/';
process.env.NODE_ENV='test';

for (const kind of ['legacy','opaque']) {
  test('REST and RPC retain service headers for '+kind+' credentials',async t=>{
    const key=kind==='opaque'?'sb_secret_local_fixture':'legacy_fixture';
    process.env.SUPABASE_SERVICE_ROLE_KEY=key;
    const calls=[];
    t.mock.method(globalThis,'fetch',async(url,opts)=>{
      calls.push({url:new URL(url),opts});
      return Response.json([]);
    });
    const {supabase}=await import('../src/supabase.js?'+kind);
    await supabase.from('users').select('id').limit(1);
    await supabase.rpc('fixture_read',{});
    assert.deepEqual(calls.map(c=>c.url.pathname),['/rest/v1/users','/rest/v1/rpc/fixture_read']);
    for(const {url,opts} of calls){
      assert.equal(url.origin,'https://fixture.invalid');
      assert.equal(url.href.includes(key),false);
      const headers=new Headers(opts.headers);
      assert.equal(headers.get('apikey'),key);
      assert.equal(headers.get('authorization'),kind==='opaque'?null:'Bearer '+key);
      assert.equal(opts.redirect,'error');
      assert.ok(opts.signal);
    }
  });
}
