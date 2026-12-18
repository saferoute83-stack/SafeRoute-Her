import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  nextCheckInAt,
  msUntilNextCheckIn,
  isCheckInDue,
  intervalMsFromMinutes
} from './checkIn.ts';

const MIN = 60 * 1000;

test('nextCheckInAt is one interval after the start when there is no prior check-in', () => {
  assert.equal(nextCheckInAt({ startMs: 1000, intervalMs: 10 * MIN }), 1000 + 10 * MIN);
});

test('nextCheckInAt counts from the last check-in once one exists', () => {
  const at = nextCheckInAt({ startMs: 0, intervalMs: 10 * MIN, lastCheckInMs: 5 * MIN });
  assert.equal(at, 15 * MIN);
});

test('isCheckInDue flips exactly at the interval boundary', () => {
  const cfg = { startMs: 0, intervalMs: 10 * MIN };
  assert.equal(isCheckInDue(9 * MIN, cfg), false);
  assert.equal(isCheckInDue(10 * MIN, cfg), true);
});

test('acknowledging (a later lastCheckInMs) pushes the next reminder out', () => {
  const now = 12 * MIN;
  const before = { startMs: 0, intervalMs: 10 * MIN };
  assert.equal(isCheckInDue(now, before), true, 'overdue before acknowledging');
  const after = { ...before, lastCheckInMs: now };
  assert.equal(isCheckInDue(now, after), false, 'not due again right after acknowledging');
  assert.equal(msUntilNextCheckIn(now, after), 10 * MIN);
});

test('intervalMsFromMinutes guards against zero/negative/NaN', () => {
  assert.equal(intervalMsFromMinutes(5), 5 * MIN);
  assert.equal(intervalMsFromMinutes(0), 10 * MIN, 'falls back to 10 min');
  assert.equal(intervalMsFromMinutes(-3), 10 * MIN);
  assert.equal(intervalMsFromMinutes(Number.NaN), 10 * MIN);
  assert.equal(intervalMsFromMinutes(0.4), 1 * MIN, 'floors at 1 min');
});
