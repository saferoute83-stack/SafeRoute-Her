# Navigation UI integration

Home, Route Options and Nearby use the same travel mode for the current session. Changing the mode in Route Options requests a new route to the selected destination. Selecting a mode never changes the device location or starts location sharing.

## Routing contract

The client uses `GET /api/routes/calculate` with the existing start, end and destination parameters.

| Control | Request parameter | Expected response mode |
| --- | --- | --- |
| Car | Omitted for compatibility | `driving` or omitted |
| Two-wheeler | `mode=two_wheeler` | `two_wheeler` |
| Walk | `mode=walking` | `walking` |

- The current server only calculates driving routes. For other modes the routing service must use a matching provider profile and return the **actual** mode on the response or on each route. Never echo the requested mode onto a driving result. The client rejects mismatched or unconfirmed results.
- Return `routingAvailable: false` and a user-facing `error` when a mode is unavailable. The user can change modes without retyping the trip.
- Keep `distanceKm` and `durationMin` numeric and provide at least two `waypoints` in latitude, longitude order. Each route needs its own `id` within a response.
- Send numeric `score` and `coveragePct` from 0 to 100, or null for unknown. A recommendation requires multiple routes, complete scores, `safetyAvailable` on the response and every route, and `isRecommended` on the selected option. Individual scores stay visible with partial data.

## Directions

The preview reads `steps[].text` and `steps[].distance`. Distance describes that leg of the route. The ETA uses the navigation start time plus the original duration. Selecting or reading a step only changes the preview.

Live automatic directions need a reliable association between each maneuver and its position on the route, such as a waypoint index, plus current progress and a fresh device fix. Keep manual start pins separate from device fixes. The preview does not infer arrival, reroute, or announce turns automatically.

## Browser checks

With the production build served locally and Playwright available, run from the SafeHer directory.

```sh
APP=http://127.0.0.1:5000 node tests/navigation-ui.cjs
APP=http://127.0.0.1:5000 node tests/place-suggestions-ui.cjs
APP=http://127.0.0.1:5000 node tests/web-safety-ui.cjs
```

Set `CHROMIUM_PATH` for a system browser. These tests intercept API requests and use fixtures. They do not verify provider coverage or physical GPS accuracy.
