import { test, after, before } from 'node:test';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import express from 'express';

// Exercise the real HTTP handlers and Supabase SDK against an isolated store.
// No user account, GPS provider, remote database or messaging service is used.
process.env.SUPABASE_URL = 'https://emergency-test.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
const localFetch = globalThis.fetch;
const rows = new Map();
const events = [];
const emitted = [];
let failedMethod;
globalThis.fetch = async (input, init) => {
  const url = new URL(input);
  assert.equal(url.origin, process.env.SUPABASE_URL);
  const method = init.method;
  if (method === failedMethod) return Response.json({ code: 'DB_ERROR', message: 'private fixture' }, {status:403});
  const body = init.body ? JSON.parse(init.body) : undefined;
  if (url.pathname.endsWith('/sos_events')) {
    assert.equal(method, 'POST');
    assert.equal(url.searchParams.has('select'), false);
    assert.equal('note' in body, false);
    events.push(body);
    return new Response(null, {status:201});
  }
  assert.ok(url.pathname.endsWith('/trusted_contacts'));
  if (method === 'POST') {
    rows.set(body.id, body);
    return Response.json(body, {status:201});
  }
  const owner = url.searchParams.get('user_id');
  assert.ok(owner?.startsWith('eq.'));
  const own = [...rows.values()].filter(row => owner === 'eq.' + row.user_id);
  if (method === 'GET') return Response.json(own);
  const row = own.find(item => 'eq.' + item.id === url.searchParams.get('id'));
  if (!row) return Response.json([]);
  if (method === 'PATCH') {
    assert.equal('updated_at' in body, false);
    assert.equal('user_id' in body, false);
    Object.assign(row, body);
  } else {
    assert.equal(method, 'DELETE');
    rows.delete(row.id);
  }
  const accept = new Headers(init.headers).get('accept') || '';
  return Response.json(accept.includes('object') ? row : [row]);
};

const { db, memoryStore } = await import('../src/supabase.js');
const { default: contacts } = await import('../src/routes/contacts.js');
const { createSosRouter } = await import('../src/routes/sos.js');
let server;
before(async () => {
  const app = express();
  app.use(express.json());
  // Fixed test identities in place of the outer authentication middleware.
  app.use('/:owner', (req, res, next) => { req.user = {sub: req.params.owner}; next(); });
  app.use('/:owner/contacts', contacts);
  app.use('/:owner/sos', createSosRouter({ emit: (...args) => emitted.push(args) }));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
after(() => {
  server?.close();
  globalThis.fetch = localFetch;
});
async function call(path, method='GET', data) {
  const response = await localFetch('http://127.0.0.1:' + server.address().port + path, {
    method, headers:{'content-type':'application/json'}, body: JSON.stringify(data)
  });
  return {status: response.status, ...await response.json()};
}

const person = {name:'Test contact', phone:'+12025550101', relationship:'Friend'};
test('saved contacts survive cache loss and cannot be edited or deleted by another owner', async () => {
  const added = await call('/first/contacts','POST', person);
  assert.equal(added.status,201);
  const id = added.contact.id;
  delete memoryStore.contactsByUser.first;
  assert.equal((await call('/first/contacts')).contacts[0].id, id);
  assert.deepEqual((await call('/second/contacts')).contacts, []);
  assert.equal((await call('/second/contacts/'+id,'PUT',{name:'Different'})).status,404);
  assert.equal((await call('/second/contacts/'+id,'DELETE')).status,404);
  const edit = await call('/first/contacts/'+id,'PUT',{name:'Edited'});
  assert.equal(edit.contact.name,'Edited');
  assert.equal((await call('/first/contacts/'+id,'DELETE')).status,200);
  memoryStore.contactsByUser.first = [person];
  assert.deepEqual((await call('/first/contacts')).contacts, []);
});

test('overlapping saves respect the five-contact limit on one server', async () => {
  const results = await Promise.all(Array.from({length:6}, () => call('/limit/contacts', 'POST', person)));
  assert.equal(results.filter(r => r.status === 201).length, 5);
  assert.equal(results.filter(r => r.status === 409).length, 1);
});

test('failed reads and writes return errors without leaking database details or claiming success', async () => {
  const record = await db.addContact('failure', person);
  const path = '/failure/contacts';
  for (const [verb,method] of [['GET','GET'],['POST','POST'],['PUT','PATCH'],['DELETE','DELETE']]) {
    failedMethod = method;
    try {
      const result = await call(verb === 'GET' || verb === 'POST' ? path : path+'/'+record.id,
        verb, verb === 'PUT' || verb === 'POST' ? person : undefined);
      assert.equal(result.status,503);
      assert.equal(result.success,false);
      assert.doesNotMatch(result.error,/private fixture/);
    } finally { failedMethod = undefined; }
  }
  assert.equal((await db.getContacts('failure')).length,1);
});

test('SOS is recorded privately with valid coordinates and never broadcast on activation or dismissal', async () => {
  const point = {lat:13.08,lng:80.27};
  assert.equal((await call('/first/sos','POST',{lat:null,lng:80})).status,400);
  assert.equal((await call('/first/sos','POST',point)).status,201);
  assert.equal(events.length,1);
  assert.equal(events[0].lat,point.lat);
  assert.deepEqual(Object.keys(memoryStore.sosEvents[0]),['timestamp']);
  assert.equal((await call('/first/sos/cancel','POST')).status,200);
  assert.deepEqual(emitted,[]);
  failedMethod = 'POST';
  try { assert.equal((await call('/first/sos','POST',point)).status,503); }
  finally { failedMethod = undefined; }
  assert.equal(memoryStore.sosEvents.length,1);
});
