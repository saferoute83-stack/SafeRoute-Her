import { test, after, before } from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import express from 'express';

// Real HTTP routes and Supabase SDK with an isolated store and no external calls.
process.env.SUPABASE_URL = 'https://write-confirmation.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
process.env.JWT_SECRET = randomUUID();
const localFetch = globalThis.fetch;
const shares = new Map();
const trips = new Map();
let rejectWrite = false;
let pauseWrite;
globalThis.fetch = async (input, init) => {
  const url = new URL(input);
  assert.equal(url.origin, process.env.SUPABASE_URL);
  const share = url.pathname.endsWith('/share_sessions');
  assert.ok(share || url.pathname.endsWith('/user_personalization'));
  if (init.method === 'GET') {
    const owner = url.searchParams.get('user_id').slice(3);
    return Response.json(trips.has(owner) ? [trips.get(owner)] : []);
  }
  assert.equal(init.method, 'POST');
  const body = JSON.parse(init.body);
  if (pauseWrite) await pauseWrite();
  if (rejectWrite) return Response.json({message:'Failed test write'}, {status:403});
  if (share) shares.set(body.token,body);
  else trips.set(body.user_id,body);
  return new Response(null, {status:201});
};
const { db, memoryStore } = await import('../src/supabase.js');
const { signToken, authenticate } = await import('../src/auth-middleware.js');
const { default: personalization } = await import('../src/routes/personalization.js');
const { createShareRouter } = await import('../src/routes/share.js');
const owner = {id:'confirmation-test',role:'user',status:'Active'};
const token = signToken(owner);
let server;
before(async () => {
  memoryStore.users.push(owner);
  const app = express();
  app.use(express.json());
  app.use('/trips',authenticate,personalization);
  app.use('/share',createShareRouter());
  server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
});
after(() => {
  server?.close();
  globalThis.fetch = localFetch;
});
async function post(path, body = {}) {
  const r = await localFetch('http://127.0.0.1:' + server.address().port + path, {
    method:'POST', headers:{authorization:'Bearer ' + token,'content-type':'application/json'},
    body:JSON.stringify(body)
  });
  return {code:r.status,...await r.json()};
}

test('a failed stop pauses locally and never confirms until a durable retry', async () => {
  const link = await post('/share',{drill:true});
  assert.equal(link.code,201);
  const path = '/share/' + link.token + '/stop';
  rejectWrite = true;
  const failed = await post(path);
  rejectWrite = false;
  assert.equal(failed.code,503);
  assert.equal(failed.confirmed,undefined);
  assert.equal(db.getPublicShareView(link.token).status,'ended');
  assert.equal(shares.get(link.token).active,true);
  const retry = await post(path);
  assert.equal(retry.confirmed,true);
  assert.equal(shares.get(link.token).active,false);
  assert.equal(db._deserializeShareRow(shares.get(link.token)).active,false);
});

test('a late GPS write cannot overwrite a confirmed stop', async () => {
  const link = await post('/share',{drill:true});
  const session = db.getShareSession(link.token);
  session._lastPersistedAt = 0;
  const started = Promise.withResolvers();
  const gate = Promise.withResolvers();
  pauseWrite = () => { pauseWrite = null; started.resolve(); return gate.promise; };
  db.updateShareLocation(link.token, owner.id, {lat:13,lng:80,accuracy:5});
  await started.promise;
  const stopping = db.stopShareSession(link.token,owner.id);
  const confirmed = db.confirmShareWrite(stopping.session);
  gate.resolve();
  assert.equal(await confirmed,true);
  assert.equal(shares.get(link.token).active,false);
});

test('failed trip saves leave no phantom items and retrying an acknowledged save is idempotent', async () => {
  const destination = {lat:13,lng:80,label:'Park'};
  for (const [name, payload, key] of [
    ['routes',{origin:{lat:13.1,lng:80.1},destination},'savedRoutes'],
    ['favorites',destination,'favoritePlaces']
  ]) {
    const body = {...payload,requestId:randomUUID()};
    rejectWrite = true;
    const failed = await post('/trips/' + name,body);
    rejectWrite = false;
    assert.equal(failed.code,503);
    assert.equal(db.getPersonalization(owner.id)[key].length,0);
    for (let n=0;n<2;n++) assert.equal((await post('/trips/' + name,body)).code,201);
    assert.equal(trips.get(owner.id).data[key].length,1);
    assert.equal(db.getPersonalization(owner.id)[key].length,1);
  }
});

test('overlapping edits preserve both changes and do not publish unconfirmed items', async () => {
  const wait = Promise.withResolvers();
  const gate = Promise.withResolvers();
  pauseWrite = () => { pauseWrite = null; wait.resolve(); return gate.promise; };
  const first = db.setPlace('other','home',{label:'Home',lat:13,lng:80});
  await wait.promise;
  const second = db.setPlace('other','work',{label:'Office',lat:12,lng:81});
  assert.equal(db.getPlaces('other').home,null);
  gate.resolve();
  assert.ok((await first).ok && (await second).ok);
  assert.ok(trips.get('other').data.places.home && trips.get('other').data.places.work);
});
