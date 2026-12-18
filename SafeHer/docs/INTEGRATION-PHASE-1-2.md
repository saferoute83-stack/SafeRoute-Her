# SafeHer Route — Phase 1 & 2 integration notes for Codex

Branch: `claude/feature-development` (not merged, not deployed).
Scope: backend routing/scoring + the navigation **logic** only. No UI was
redesigned. These notes tell the frontend how to consume the new logic.

Honesty rules still apply: every distance, time, ETA and facility count comes
from OSRM/Overpass/OSM. Nothing is fabricated. A support score is access to
nearby facilities, never a safety guarantee.

---

## 1. `GET /api/routes/calculate` — request

Unchanged params: `startLat, startLng, endLat, endLng, destName`.

**New (optional):** `mode` = `car` | `two_wheeler` | `walk` (default `car`).

Client helper already updated:

```ts
api.calculateRoutes(start, end, destName, mode /* optional TravelMode */)
```

- `car` and `two_wheeler` → the real driving road network (real distance; time
  is OSRM's driving estimate).
- `walk` → a pedestrian route **only if** the backend has `OSRM_WALK_URL`
  configured. The public demo OSRM server is driving-only, so by default walk
  **degrades to the driving route** and the response says so (see `modeExact`).
  We never fake a walking route.

## 2. `GET /api/routes/calculate` — response additions

Top level:

| field           | meaning |
|-----------------|---------|
| `mode`          | the travel mode interpreted from the request |
| `modeApplied`   | the OSRM profile that actually served it (e.g. `driving`, `foot`) |
| `modeExact`     | `false` when the router fell back to driving for a mode it can't route natively |
| `availableModes`| `["car","two_wheeler","walk"]` |

**UI cue:** when `modeExact === false` and the user picked Walk, show a small
honest note, e.g. *"Showing the driving route — walking directions aren't
available here yet."* (client `RouteResult.modeExact` is already mapped.)

Per route (mapped to `RouteOption`):

| field                 | meaning |
|-----------------------|---------|
| `facilities_available`| `false` = the facility source failed → score is **unknown, not zero**. Show "Support data unavailable", never "0 facilities". |
| `data_complete`       | `false` = facilities were assembled from sampled points (the corridor query failed); counts are a good lower bound but may miss a few. Optionally show a subtle "approx." marker. |
| `coverage_pct`        | % of the route with a support facility nearby (null = unknown). |
| `steps[].distance_m`  | numeric step length (metres) — used by the nav engine. |
| `steps[].location`    | `[lat,lng]` of the maneuver — used by the nav engine. |

Route naming is unchanged for the UI: the recommended route is still detected
by `is_recommended && safety_available && safety_score != null`
(`routePresentation` → "Most Nearby Support" / "Support-Facility-Based Route").
The backend label for that route is now "Support-Facility-Based Route" (was
"Safest Route"); "Shortest Route" and "Fastest Route" are unchanged.

### Scoring change (Phase 2.7) — nothing to wire, just so you know
The score is now length-normalised (facility **density per km** blended with
coverage), so a longer route no longer wins just by passing more facilities.
Same 0–100 range; `safety_score` is still `null` when unavailable.

---

## 3. Turn-by-turn navigation — wiring `useNavigation`

New, UI-free modules (no Leaflet/React coupling in the engine):

- `src/services/navEngine.ts` — pure math (tested).
- `src/hooks/useNavigation.ts` — GPS watch + engine + voice + recalc.

### Build a `NavRoute` from the selected `RouteOption`

```ts
import type { NavRoute } from '../services/navEngine';

const navRoute: NavRoute = {
  coordinates: route.coordinates,            // [lat,lng][]
  steps: (route.steps ?? []).map(s => ({
    text: s.text,
    distance: s.distance,
    distanceM: s.distance_m,
    location: s.location ?? null,
  })),
  durationMin: route.duration_min,
  distanceKm: route.distance_km,
};
```

### Use the hook in the navigation screen

```ts
const nav = useNavigation({
  route: navRoute,
  enabled: isNavigating,          // start/stop with the screen
  voice: true,                    // auto voice guidance
  onRecalculate: (from) => {      // user left the route → fetch a fresh route
    void recalcFrom(from);        // call api.calculateRoutes(from, dest, name, mode)
  },
  onArrive: () => { /* show "arrived", stop sharing if you want */ },
  // options: { offRouteThresholdM: 45, arriveThresholdM: 30 },
});
```

### What the hook gives the UI

`nav.state` (null until the first GPS fix):

| field                     | display |
|---------------------------|---------|
| `nextInstruction`         | the current maneuver text (replaces the static "first step") |
| `distanceToNextManeuverM` | "in 120 m" before the turn (`formatDistance`) |
| `remainingM`              | distance left (replaces total distance) |
| `etaMin`                  | minutes remaining (replaces total time) |
| `offRoute`                | show a subtle "off route — recalculating" state |
| `arrived`                 | arrival UI |

`nav.status`: `idle | acquiring | navigating | denied | unavailable | arrived`.
`nav.notice`: ready-to-show message for `denied`/`unavailable`/`acquiring`.
`nav.voiceReady`: whether to show the mute/unmute control.
`nav.stop()`: call when the user ends navigation.

The engine advances the step, remaining distance, ETA and voice automatically
as `watchPosition` fires — the screen only renders `nav.state`. Keep the
existing visual design; just bind these fields instead of the static route
totals. The old manual "read aloud" button can stay as a manual re-read.

### Notes
- ETA scales the **real** OSRM duration by the fraction of route remaining
  (`durationMin * remainingM / totalM`). No invented speed.
- Off-route recalculation fires after 3 consecutive off-route fixes (tunable
  via `recalcAfterOffRouteFixes`) and calls `onRecalculate(currentPos)`.
- If GPS is denied, `status === 'denied'` and `state` stays null — show
  `nav.notice`, don't fake a position.

---

## 4. Backend env (optional, ops)

| var | default | effect |
|-----|---------|--------|
| `OSRM_WALK_URL` | — | pedestrian OSRM server; enables real `walk` routing (`modeExact=true`). |
| `OSRM_WALK_PROFILE` | `foot` | profile name on that server. |
| `SAFETY_DENSITY_MIDPOINT` | `12` | weighted facilities/km scoring 50 on the density component. |
| `SAFETY_DENSITY_WEIGHT` / `SAFETY_COVERAGE_WEIGHT` | `0.6` / `0.4` | score blend. |

No secrets. RLS untouched. No destructive DB migrations.

## 5. Tests
- Server: `cd server && node --test` → 60/60.
- Client nav engine: `cd client && npm test` → 13/13.
- Client build: `npm --prefix client run build` → clean.
