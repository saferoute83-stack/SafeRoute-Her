// When the optional hook is enabled, this runs inside unit-tests.yml after
// BOTH unit jobs. Do not wait for this workflow itself (it contains this job).
import {execFileSync} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

const required = ['all-tests.yml','security-review.yml','tests.yml'];
export function releaseStatus(runs, revision) {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw Error('Missing release revision');
  const matching = runs.filter(r => r.head_sha === revision && r.event === 'push' && r.head_branch === 'main');
  let waiting = false;
  for (const file of required) {
    const checks = matching.filter(r=>r.path === '.github/workflows/'+file);
    if (!checks.length) waiting = true;
    for (const r of checks) {
      if (r.status !== 'completed') waiting = true;
      else if (r.conclusion !== 'success') throw Error('Blocked by '+file);
    }
  }
  return waiting ? 'waiting' : 'ready';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const revision = process.env.GITHUB_SHA;
  if (!/^[a-f0-9]{40}$/.test(revision)) throw Error('Missing release revision');
  for (let attempt=0; ; attempt++) {
    const result = execFileSync('gh',['api','repos/{owner}/{repo}/actions/runs?event=push&branch=main&head_sha='+revision+'&per_page=100'],
      {encoding:'utf8', timeout:15000, maxBuffer:4*1024*1024});
    const {workflow_runs:runs,total_count:total} = JSON.parse(result);
    if (total !== runs.length) throw Error('Incomplete workflow response');
    if (releaseStatus(runs,revision) === 'ready') break;
    if (attempt >= 39) throw Error('Missing or unfinished release checks');
    await sleep(15000);
  }
  console.log('All three sibling workflows passed for the tested revision');
}
