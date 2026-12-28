import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { installSharingLimits } from '../src/sharing-limits.js';

test('GPS and creation quotas are independent of both stop APIs',async t=>{
  const app=express();
  installSharingLimits(app,true);
  // Stand-in for the next middleware only. No real users, writes, or messages.
  app.use((req,res)=>res.json({revoking:res.locals.revoking===true}));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>server.close());
  const get=async (path,method='POST',expected=200)=>{
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method});
    assert.equal(r.status,expected,path);
    return r.json();
  };
  for(let i=0;i<40;i++) await get('share');
  await get('live','POST',429);
  for(let i=0;i<41;i++) assert.equal((await get('share/test/location')).revoking,false);
  assert.equal((await get('live/test','PUT')).revoking,false);
  assert.equal((await get('share/test/stop')).revoking,true);
  assert.equal((await get('live/test','DELETE')).revoking,true);
  assert.equal((await get('sos/cancel')).revoking,true);
  assert.equal((await get('share/test/acknowledge')).revoking,false);
  for(let i=0;i<57;i++) await get('share/test/stop');
  await get('share/test/stop','POST',429);
});
