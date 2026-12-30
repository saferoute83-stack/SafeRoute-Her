// Signed local identities and a local key set only. No Google account needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomUUID} from 'node:crypto';
import jwt from 'jsonwebtoken';
import express from 'express';

Object.assign(process.env, {NODE_ENV:'test', GOOGLE_CLIENT_ID:'local.apps.googleusercontent.com',
  JWT_SECRET:randomUUID(),SUPABASE_URL:'',SUPABASE_SERVICE_ROLE_KEY:'',SUPABASE_ANON_KEY:''});
const {verifyGoogleIdToken} = await import('../src/google-auth.js');
const {default:router} = await import('../src/routes/auth.js');
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const key = {...publicKey.export({format:'jwk'}),kid:'fixture',alg:'RS256',use:'sig'};
const fixture = {aud:process.env.GOOGLE_CLIENT_ID,iss:'https://accounts.google.com',
  sub:'subject-01',email:'Valid@Example.invalid',name:'Web user',email_verified:true};
const sign = (claims={}) => jwt.sign({...fixture,exp:Math.floor(Date.now()/1000)+300,...claims},privateKey,
  {keyid:'fixture',algorithm:'RS256'});
const actual = globalThis.fetch;
let calls=0;
globalThis.fetch=async(url,opts)=>{
  assert.equal(String(url),'https://www.googleapis.com/oauth2/v3/certs');
  assert.equal(opts.method,'GET');
  assert.ok(opts.signal);
  calls++;
  return Response.json({keys:[key]});
};

test('verified Google profiles normalize email and share a single signing key fetch',async()=>{
  const [profile] = await Promise.all([verifyGoogleIdToken(sign()),verifyGoogleIdToken(sign())]);
  assert.deepEqual(profile,{email:'valid@example.invalid',full_name:'Web user',google_sub:'subject-01',picture:null});
  assert.equal(calls,1);
});

test('invalid Google claims fail before provisioning',async()=>{
  await assert.rejects(verifyGoogleIdToken(sign({aud:'another-client'})),/different application/);
  for (const claims of [{iss:'https://example.invalid'},{email_verified:false},{sub:''},
    {exp:0},{iat:Math.floor(Date.now()/1000)+900},{email:'invalid'}]) {
    await assert.rejects(verifyGoogleIdToken(sign(claims)));
  }
  assert.equal(calls,1);
});

test('Google registration, repeat login, account separation and profile completion gate',async t=>{
  const app=express();
  app.use(express.json(),router);
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>server.close());
  const submit = async claims => {
    const r=await actual('http://127.0.0.1:'+server.address().port+'/google',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({credential:sign(claims)})});
    return r.json();
  };
  const first=await submit();
  assert.equal(first.success,true);
  assert.equal(first.user.role,'user');
  assert.equal(first.user.profile_complete,false);
  assert.equal((await submit()).user.id,first.user.id);
  assert.equal((await submit({sub:'other'})).success,false);
  assert.equal((await submit({email:'other@example.invalid'})).success,false);
  assert.equal(calls,1);
});

test('key service outage fails closed without forwarding provider details',async t=>{
  const {verifyGoogleIdToken:verify} = await import('../src/google-auth.js?outage');
  t.mock.method(globalThis,'fetch',async()=>new Response('provider details',{status:503}));
  await assert.rejects(verify(sign()),{code:'GOOGLE_UNAVAILABLE'});
});
