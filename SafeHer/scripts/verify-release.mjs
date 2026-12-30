// Read-only smoke check for this service. No credentials, user data or messages.
import { regions } from '../server/src/osm/regions.js';
import { execFileSync } from 'node:child_process';
import { setTimeout as pause } from 'node:timers/promises';
import { strict as assert } from 'node:assert';

const revision = (process.argv[2] || execFileSync('git', ['rev-parse','HEAD'], { encoding:'utf8' }).trim()).toLowerCase();
assert.match(revision, /^[0-9a-f]{40}$/, 'Pass the full tested Git SHA.');
const base = 'https://safeher-route.onrender.com';
async function request(path) {
  const response = await fetch(base + path, { redirect:'error', cache:'no-store', signal:AbortSignal.timeout(45000) });
  assert.equal(response.status, 200, path + ' unavailable');
  return response;
}
const deadline = Date.now() + (process.argv.includes('--wait') ? 420000 : 0);
while (true) {
  try {
    const result = await request('/api/ready');
    assert.match(result.headers.get('cache-control') || '',/no-store/);
    const ready = await result.json();
    assert.equal(ready.commit, revision, 'Live commit differs');
    for (const mode of ['walk','two_wheeler','car']) assert.ok(ready.modes.includes(mode),mode+' unavailable');
    assert.equal(ready.status, 'ready');
    assert.deepEqual(ready.regionalRouting?.regions,Object.keys(regions),'Regional street catalog incomplete');
    assert.ok(ready.regionalSupport,'Local support index unavailable');
    assert.equal((await (await request('/api/messaging/config')).json()).realMessagingEnabled,false);
    assert.equal((await (await request('/api/auth/config')).json()).verificationRequired,false);
    assert.equal(ready.revision, revision.slice(0, 12), 'Live revision differs');
    assert.equal((await (await request('/api/health')).json()).status, 'ok');
    const home = await request('/');
    assert.match(home.headers.get('content-security-policy') || '',/object-src 'none'/);
    assert.equal(home.headers.get('x-content-type-options'),'nosniff');
    assert.ok(home.headers.has('strict-transport-security'));
    assert.match((await request('/recover.js')).headers.get('content-type'),/javascript/);
    const socketClient = await request('/socket.io/socket.io.js');
    assert.match(socketClient.headers.get('content-type') || '', /javascript/);
    assert.match((await socketClient.text()).slice(0,256), /Socket.IO/i);
    const entry = (await home.text()).match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
    assert.ok(entry, 'No web entry point');
    assert.match((await request(entry)).headers.get('content-type'), /javascript/);
    console.log('Ready', ready.revision, entry, 'Configured modes', ready.modes.join(', '));
    break;
  } catch (error) {
    if (Date.now() >= deadline) throw error;
    await pause(15000);
  }
}
