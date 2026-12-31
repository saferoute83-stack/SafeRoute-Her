import test from 'node:test';
import assert from 'node:assert/strict';

// Separate module instances represent fresh processes. Only this file's local
// PostgREST fixture is reachable. The production database is never touched.
Object.assign(process.env,{NODE_ENV:'production', SUPABASE_URL:'https://saved.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture'});
const rows = {users:[],account_links:[],share_sessions:[],user_personalization:[]};
const key = {activity_logs:'id',audit_logs:'id',users:'id',account_links:'purpose',share_sessions:'token',user_personalization:'user_id'};
let fail = '';
const historyReads = {audit_logs:0,activity_logs:0};
globalThis.fetch = async (url, options) => {
  const u = new URL(url);
  assert.equal(u.origin,process.env.SUPABASE_URL);
  const table = u.pathname.split('/').pop();
  if (Object.hasOwn(historyReads,table) && options.method === 'GET') historyReads[table]++;
  const data = rows[table] || [];
  if (table === fail) return Response.json({message:'fixture failure'},{status:403});
  if (options.method === 'HEAD') return new Response(null,{headers:{'Content-Range':'0-0/1'}});
  if (options.method === 'POST') {
    const row = JSON.parse(options.body);
    const index = data.findIndex(item => item[key[table]] === row[key[table]]);
    if (index !== -1) data[index] = row; else data.push(row);
    return new Response(null,{status:201});
  }
  const matches = data.filter(row => [...u.searchParams].every(([k,v]) =>
    !v.startsWith('eq.') || String(row[k]) === v.slice(3)));
  if (options.method === 'DELETE') {
    rows[table] = data.filter(r=>!matches.includes(r));
  }
  if (options.method === 'PATCH') {
    for (const row of matches) Object.assign(row,JSON.parse(options.body));
  }
  return Response.json(options.headers?.get?.('accept')?.includes('object') || options.method==='PATCH'
    ? matches[0]??null : matches);
};
async function boot(counter) {
  const module = await import('../src/supabase.js?restart=' + counter);
  const result = await module.hydrateFromSupabase();
  assert.ok(result.hydrated);
  return module.db;
}
const details = {full_name:'Fixture',email:'restart@example.invalid',password:'Temporary7!',phone:'+12025550121',gender:'woman',date_of_birth:'1997-10-04'};

test('startup skips admin reads, coalesces first requests and retries an unavailable history', async () => {
  rows.activity_logs = [{id:'older'}];
  rows.audit_logs = [{id:'review'}];
  const db = await boot('history');
  assert.deepEqual(historyReads,{activity_logs:0,audit_logs:0});
  try {
    fail = 'audit_logs';
    await assert.rejects(db.getAuditLogs(),/temporarily unavailable/);
    fail = '';
    assert.deepEqual((await db.getAuditLogs()).map(x=>x.id),['review']);
    await db.addActivityLog({message:'first write'});
    const [a,b] = await Promise.all([db.getActivityLogs(),db.getActivityLogs()]);
    assert.equal(a,b);
    assert.equal(a.length,2);
    assert.equal(a[0].message,'first write');
    assert.equal(a[1].id,'older');
    assert.deepEqual(historyReads,{activity_logs:1,audit_logs:2});
  } finally {
    fail = '';
    delete rows.activity_logs;
    delete rows.audit_logs;
  }
});

test('failed registration and deletion never publish false account changes', async () => {
  const db = await boot(0);
  assert.equal((await db.getUsers()).length,0);
  fail = 'users';
  await assert.rejects(db.registerUser(details),/storage unavailable/);
  assert.equal((await db.getUsers()).length,0);
  fail = '';
  const u = await db.registerUser(details);
  fail = 'safeher_delete_account';
  await assert.rejects(db.deleteAccount(u.id));
  assert.ok(db.getAuthUser(u.id));
  fail = '';
});

test('account links, trips, and first GPS fix survive restart, stopped link stays ended', async () => {
  const a = await boot(1);
  const {user} = await a.loginUser(details.email,details.password);
  const verify = await a.createEmailVerifyToken(user.id);
  const reset = await a.createPasswordResetToken(details.email);
  assert.equal(JSON.stringify(rows.account_links).includes(verify.token),false);
  const session = a.createShareSession(user.id,{drill:true,notifyOnArrival:true});
  const fix = a.updateShareLocation(session.token,user.id,{lat:13.08,lng:80.26,accuracy:8});
  assert.ok(await a.confirmShareWrite(fix.session));
  assert.equal(fix.notifyOnArrival,false);
  assert.ok((await a.addFavoritePlace(user.id,{lat:13,lng:80,label:'Station'})).ok);
  const b = await boot(2);
  assert.equal(b.getPublicShareView(session.token).current.lat,13.08);
  assert.equal(b.getPersonalization(user.id).favoritePlaces[0].label,'Station');
  assert.ok((await b.verifyEmailToken(verify.token)).ok);
  assert.equal((await a.verifyEmailToken(verify.token)).ok,false);
  assert.ok((await b.resetPassword(reset.token,'fixture-hash')).ok);
  assert.equal((await b.resetPassword(reset.token,'duplicate')).ok,false);
  assert.ok(await b.confirmShareWrite(b.stopShareSession(session.token,user.id).session));
  const c = await boot(3);
  assert.equal(c.getPublicShareView(session.token).status,'not_found');
  assert.equal(c.getAuthUser(user.id).token_version,1);
  assert.equal(c.getAuthUser(user.id).email_verified,true);
});

test('a production administrator without an enrolled identity cannot be claimed by password recovery', async () => {
  const email = 'unclaimed@example.invalid';
  rows.users.push({id:'unclaimed',role:'admin',email,status:'Active'});
  const db = await boot(4);
  assert.ok(db.getAuthUser('unclaimed'));
  assert.equal(await db.createPasswordResetToken(email), null);
  await assert.rejects(db.loginWithGoogle({email, google_sub:'unlinked'}), /original method/);
});

test('failed restore never publishes partial accounts or links, retries replace the snapshot', async () => {
  const isolated = await import('../src/supabase.js?atomic');
  fail = 'user_personalization';
  await assert.rejects(isolated.hydrateFromSupabase());
  assert.equal((await isolated.db.getUsers()).length,0);
  fail = '';
  const r = await isolated.hydrateFromSupabase();
  assert.equal(r.users,rows.users.length);
  assert.ok(isolated.db.getAuthUser('unclaimed'));
  const tmp = rows.users.pop();
  await isolated.hydrateFromSupabase();
  assert.ok(!isolated.db.getAuthUser(tmp.id));
  rows.users.push(tmp);
});
