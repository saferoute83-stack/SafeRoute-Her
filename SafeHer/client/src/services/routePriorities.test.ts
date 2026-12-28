import test from 'node:test';
import assert from 'node:assert/strict';
import type { RouteOption, RouteResult } from '../types';
import { compareRoutes, finishScoring, navigationRoute } from './routePriorities.ts';

function result(support: number, fastest: number, shortest: number): RouteResult {
  return {
    safetyAvailable: true, routingAvailable: true, disclaimer: '', corridorMeters: 500,
    routes: [0, 1, 2].map(i => ({
      id: String(i), coordinates: [[13, 80], [13.01 + i / 100, 80.01], [13, 80.1]],
      is_recommended: i === support, fastest: i === fastest, shortest: i === shortest,
      safety_available: true, safety_score: i === support ? 80 : 50, data_complete: true,
      duration_min: 18, duration_sec: i === fastest ? 1050 : 1062,
      distance_km: i === shortest ? 7.354 : 7.355
    } as RouteOption))
  };
}

for (const [indices, label] of [
  [[0,1,2], ''], [[0,0,2], 'Safest and Fastest'], [[0,1,0], 'Safest and Shortest'],
  [[0,2,2], 'Fastest and Shortest'], [[0,0,0], 'Safest, Fastest and Shortest']
] as const) {
  test('display all priorities and identify ' + (label || 'distinct paths'), () => {
    const input = result(...indices);
    const { choices, notice, extras, paths } = compareRoutes(input);
    assert.deepEqual(choices.map(c => c.kind), ['support','fastest','shortest']);
    assert.deepEqual(choices.map(c => c.path?.id), indices.map(String));
    assert.equal(notice, label ? label + ' follow the same path.' : '');
    assert.equal(extras.length, paths.length - new Set(indices).size);
    for (const {kind, path} of choices) {
      const next = navigationRoute(input, kind);
      assert.equal(next?.priority,kind);
      assert.equal(next?.id,path?.id);
    }
  });
}

test('identical geometry from different IDs matches, equal displayed values alone do not', () => {
  const input = result(0,1,2);
  input.routes[0].coordinates = structuredClone(input.routes[1].coordinates);
  const comparison = compareRoutes(input);
  assert.equal(comparison.paths.length,2);
  assert.equal(comparison.notice, 'Safest and Fastest follow the same path.');
});

test('fall back to seconds for older responses and keep the selected priority after rerouting', () => {
  const input = result(0,2,1);
  for (const r of input.routes) { delete r.fastest; delete r.shortest; }
  assert.equal(navigationRoute(input,'fastest')?.id,'2');
  assert.equal(navigationRoute(input,'shortest')?.id,'1');
  assert.equal(navigationRoute(result(0,1,2),'shortest')?.id,'2');
});

test('single path and incomplete data cannot recommend a safest route', () => {
  const input = result(0,1,1);
  input.scoringPending = true;
  assert.equal(compareRoutes(input).notice,'');
  assert.equal(compareRoutes(input).winners.support,undefined);
  input.scoringPending = false;
  input.routes[1].data_complete = false;
  assert.equal(compareRoutes(input).winners.support,undefined);
  input.routes = input.routes.slice(0,1);
  const single = compareRoutes(input);
  assert.equal(single.winners.support,undefined);
  assert.equal(single.notice,'Fastest and Shortest follow the same path.');
  assert.equal(navigationRoute(input,'support')?.priority,'fastest');
});

test('late support data cannot change a preview to different streets of the same length', () => {
  const preview = { ...result(0,1,2), scoringPending:true, safetyAvailable:false };
  const scored = result(0,1,2);
  assert.equal(finishScoring(preview,scored),scored);
  scored.routes[1].coordinates[1] = [13.023,80.014];
  for (const next of [scored, { ...result(0,1,2), mode:'walk' as const },
    { ...result(0,1,2), routes:[] }, { ...result(0,1,2), scoringPending:true }]) {
    const kept = finishScoring(preview,next);
    assert.equal(kept.routes,preview.routes);
    assert.equal(kept.scoringPending,false);
    assert.equal(compareRoutes(kept).winners.support,undefined);
  }
});
