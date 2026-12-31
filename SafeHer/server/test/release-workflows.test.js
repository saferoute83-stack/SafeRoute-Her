import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseStatus} from '../../scripts/check-release-workflows.mjs';

const sha = 'b'.repeat(40);
const runs = ['tests.yml','all-tests.yml','security-review.yml'].map(file=>({
  path:'.github/workflows/'+file,event:'push',head_branch:'main',head_sha:sha,
  status:'completed',conclusion:'success'
}));
test('deployment gate requires all three other workflows on this exact push to main',()=>{
  assert.equal(releaseStatus(runs,sha),'ready');
  assert.equal(releaseStatus(runs.slice(0,2),sha),'waiting');
  for (const change of [{head_sha:'d'.repeat(40)},{head_branch:'other'},{event:'pull_request'},
    {status:'in_progress',conclusion:null}]) {
    assert.equal(releaseStatus([{...runs[0],...change},...runs.slice(1)],sha),'waiting');
  }
  for (const conclusion of ['failure','skipped','cancelled']) {
    assert.throws(()=>releaseStatus([...runs,{...runs[1],conclusion}],sha),/Blocked/);
  }
});
