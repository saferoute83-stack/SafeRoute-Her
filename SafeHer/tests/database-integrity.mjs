// Isolated PostgreSQL in WebAssembly. Never points at a live database.
// Install @electric-sql/pglite in a scratch directory and run with PGLITE_PATH.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {PGlite} = await import(process.env.PGLITE_PATH || '@electric-sql/pglite');
const db = new PGlite();
try {
  const schema = readFileSync(new URL('../server/supabase_schema.sql',import.meta.url),'utf8');
  const migration = readFileSync(new URL('../server/migrations/20261219101040_production_integrity.sql',import.meta.url),'utf8');
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  for(const m of schema.matchAll(/CREATE TABLE IF NOT EXISTS public\.\w+\s*\([\s\S]+?\n\);/gi)) await db.exec(m[0]);
  await db.exec('grant select, insert, update, delete on all tables in schema public to service_role');
  await db.exec(migration);
  await db.exec(migration);
  await db.exec(readFileSync(new URL('../server/migrations/20261219101445_validate_account_ownership.sql',import.meta.url),'utf8'));
  const messaging = readFileSync(new URL('../docs/migrations/messaging.sql',import.meta.url),'utf8');
  await db.exec(messaging);
  await db.exec(messaging);
  const scalar = async sql => Object.values((await db.query(sql)).rows[0])[0];
  assert.equal(await scalar("select has_function_privilege('anon','public.safeher_delete_account(text)','execute')"),false);
  assert.equal(await scalar("select has_table_privilege('authenticated','public.account_links','SELECT')"),false);
  for (const name of ['message_consent','message_deliveries']) {
    for(const role of ['anon','authenticated']) {
      assert.equal(await scalar(`select has_table_privilege('${role}','public.${name}','SELECT,INSERT,UPDATE,DELETE')`),false);
    }
  }
  await db.exec(`set role service_role;
    insert into users(id,full_name,email) values ('a','Owner','a@example.invalid'),('b','Other','b@example.invalid');
    insert into profiles(id,full_name,email) values ('a','Owner','a@example.invalid');
    update users set email='new@example.invalid' where id='a';
    insert into trusted_contacts(id,user_id,name,phone) values ('test','a','Other','000000000');
    insert into message_consent(user_id,contact_id) values ('a','test');
    insert into message_deliveries(user_id,contact_id,session_id,idempotency_key) values ('a','test','s1','unique');
    insert into user_personalization(user_id,data) values ('a','{}');
    insert into sos_events(id,lat,lng,user_id) values ('event',0,0,'a'),('kept',1,1,'b');
    insert into account_links values ('a','reset','fixture','new@example.invalid',0,now()+interval '1 hour');
    insert into share_sessions(token,owner_id,data,expires_at) values ('fixture','a','{}',now()+interval '1 hour');
    update share_sessions set active=false where token='fixture'`);
  assert.equal(await scalar("select email from profiles where id='a'"),'new@example.invalid');
  await assert.rejects(db.exec("update share_sessions set active=true where token='fixture'"),/ended/);
  await assert.rejects(db.exec("update users set email='NEW@example.invalid' where id='b'"),/unique/);
  await db.exec("begin; select safeher_delete_account('a'); rollback;");
  assert.equal(await scalar("select count(*)::int from account_links"),1);
  assert.equal(await scalar("select safeher_delete_account('a')"),true);
  for (const name of ['message_consent','message_deliveries','trusted_contacts','profiles','account_links','share_sessions','user_personalization'])
    assert.equal(await scalar('select count(*)::int from '+name),0,name);
  assert.equal(await scalar("select user_id from sos_events"),'b');
  assert.equal(await scalar("select id from users"),'b');
  console.log('Isolated Postgres migration, privileges, duplicate prevention, link finality, rollback and owner-only cleanup passed');
} finally {await db.close();}
