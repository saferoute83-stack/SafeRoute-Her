import test from 'node:test';
import assert from 'node:assert/strict';
import {readFix, shareFix} from './gps.ts';

const now = Date.now();
const fix = (time:number, accuracy:number, latitude=13.1) => readFix({
  timestamp:time,coords:{latitude,longitude:80.1,accuracy}
} as GeolocationPosition,now);
test('fix age and valid coordinates are required even for cached callbacks', () => {
  assert.equal(fix(now-30000,1),null);
  assert.equal(fix(now+7000,1),null);
  assert.equal(fix(NaN,2),null);
  assert.equal(fix(now,1,91),null);
  assert.equal(fix(now,1,NaN),null);
  assert.equal(fix(now-100,2,0)?.lat,0);
});
test('unknown accuracy stays unknown and measured accuracy rounds up', () => {
  for (const radius of [0,-1,NaN,Infinity]) assert.equal(fix(now,radius)?.accuracy,undefined);
  assert.equal(fix(now,12.1)?.accuracy,13);
});
test('contact updates require a recent accurate fix even when an overview pin is valid', () => {
  const sample = (accuracy:number, age:number) => ({
    timestamp:now-age,coords:{latitude:13,longitude:80,accuracy}
  } as GeolocationPosition);
  assert.ok(readFix(sample(500,0),now));
  for (const r of [0,NaN,45.1,500]) assert.equal(shareFix(sample(r,0),now),null);
  assert.equal(shareFix(sample(8,10000),now),null);
  assert.equal(shareFix(sample(45,9999),now)?.accuracy,45);
});
