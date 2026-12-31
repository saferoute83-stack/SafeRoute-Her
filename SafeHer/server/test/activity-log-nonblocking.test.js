import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Build the Supabase client against a fake origin and intercept its REST calls,
// so we can prove addActivityLog does NOT wait for the (best-effort) telemetry
// mirror insert before returning — that write must stay off the auth hot path.
process.env.SUPABASE_URL = 'https://activity-nonblocking.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
process.env.JWT_SECRET = randomUUID();

const realFetch = globalThis.fetch;
let onActivityInsert = null;      // set per-test
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (url.pathname.endsWith('/activity_logs') && (init.method || 'GET') === 'POST') {
    if (onActivityInsert) await onActivityInsert(JSON.parse(init.body));
    return new Response(null, { status: 201 });
  }
  // Any other call (e.g. startup reads) resolves empty so nothing else blocks.
  return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
};

const { db, memoryStore } = await import('../src/supabase.js');

after(() => { globalThis.fetch = realFetch; });

test('addActivityLog records in memory immediately and never blocks on the Supabase mirror', async () => {
  const started = Promise.withResolvers();
  const gate = Promise.withResolvers();
  let mirroredBody = null;
  onActivityInsert = async (body) => { mirroredBody = body; started.resolve(); await gate.promise; };

  // If addActivityLog still awaited the mirror, this would stay pending until we
  // open the gate — the race resolves to 'blocked' and the assertion fails
  // cleanly instead of hanging.
  const outcome = await Promise.race([
    db.addActivityLog({ category: 'PERF', message: 'nonblocking-check' }).then(() => 'resolved'),
    new Promise((r) => setTimeout(() => r('blocked'), 1000))
  ]);
  assert.equal(outcome, 'resolved', 'addActivityLog must return without waiting for the Supabase insert');

  // The in-memory store (admin view source of truth) has the entry synchronously.
  assert.equal(memoryStore.activityLogs[0].message, 'nonblocking-check');

  // The mirror still runs in the background: it has begun but is gated open now.
  await started.promise;
  gate.resolve();
  // Give the background insert a tick to settle, then confirm it carried the row.
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(mirroredBody.message, 'nonblocking-check', 'the telemetry row is still mirrored in the background');
});
