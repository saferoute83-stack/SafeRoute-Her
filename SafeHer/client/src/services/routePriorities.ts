import type { RouteOption, RoutePriority, RouteResult } from '../types';

export const priorities = ['support', 'fastest', 'shortest'] as const;
export const priorityNames = { support: 'Safest', fastest: 'Fastest', shortest: 'Shortest' };

// Priority and path are separate. The same path can win any combination of
// priorities. Only matching paths count, never a tie in displayed minutes or km.
export function samePath(a: RouteOption, b: RouteOption) {
  return a === b || (a.coordinates.length === b.coordinates.length &&
    a.coordinates.every(([y, x], i) => y === b.coordinates[i][0] && x === b.coordinates[i][1]));
}

// A second response can reuse a route ID and rounded distance for a
// different path. Never move a preview onto another street under a user.
export function finishScoring(preview: RouteResult, scored: RouteResult): RouteResult {
  if (!preview.scoringPending) return preview;
  const matches = scored.routingAvailable && !scored.scoringPending &&
    scored.mode === preview.mode && scored.routes.length === preview.routes.length &&
    scored.routes.every((route, index) => {
      const shown = preview.routes[index];
      return route.id === shown.id && route.distance_km === shown.distance_km && samePath(route, shown);
    });
  return matches ? scored : { ...preview, scoringPending: false, safetyAvailable: false };
}

function minimum(routes: RouteOption[], metric: (r: RouteOption) => number) {
  return routes.reduce<RouteOption | undefined>((best, r) =>
    !best || metric(r) < metric(best) ? r : best, undefined);
}

export function compareRoutes({routes, safetyAvailable, scoringPending}: RouteResult) {
  const paths = routes.filter((r, i) => !routes.slice(0, i).some(other => samePath(r, other)));
  const scored = !scoringPending && paths.length > 1 && safetyAvailable && routes.every(r =>
    r.safety_available && r.safety_score != null && r.data_complete !== false && r.facilities_available !== false);
  const winners = {
    support: scored ? routes.find(r => r.is_recommended) : undefined,
    fastest: routes.find(r => r.fastest) ?? minimum(routes, r => r.duration_sec ?? r.duration_min * 60),
    shortest: routes.find(r => r.shortest) ?? minimum(routes, r => r.distance_km)
  };
  const choices = priorities.map(kind => {
    const route = winners[kind];
    return { kind, route, path: route && paths.find(p => samePath(p, route)) };
  });
  const matches = choices.filter(c => c.path && choices.some(other => c !== other && c.path === other.path));
  const names = matches.map(c => priorityNames[c.kind]);
  const notice = names.length < 2 || scoringPending ? '' :
    (names.length === 3 ? 'Safest, Fastest and Shortest' : names.join(' and ')) + ' follow the same path.';
  const extras = paths.filter(p => !choices.some(c => c.path === p));
  return { paths, choices, extras, matches, notice, winners };
}

export function navigationRoute(result: RouteResult, priority?: RoutePriority) {
  const { winners } = compareRoutes(result);
  if (priority && winners[priority]) return { ...winners[priority], priority };
  if (winners.support) return { ...winners.support, priority: 'support' as const };
  return winners.fastest ? { ...winners.fastest, priority: 'fastest' as const } : null;
}
