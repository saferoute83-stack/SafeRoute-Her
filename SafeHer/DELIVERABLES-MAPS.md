# Checkpoint 2 — Maps & Routing on the free OpenStreetMap stack

This checkpoint replaces every simulated route, fabricated facility list, and the
hardcoded Google Maps key with **real data from free, open services**. Nothing in
the routing or facilities flow is invented anymore: when a service is unavailable,
the app says so instead of showing made-up numbers.

## What changed

### Removed (fabricated / paid)
- **Hardcoded Google Maps API key** and its `<script>` loader, alert‑suppression
  shim, and `gm_authFailure`/`onGoogleMapsInit` globals in `client/index.html`.
  The app now loads **no** Google Maps JS and ships no map key.
- **Fake route generator** in the client (`generateRoadGridWaypoints`,
  `generateRoadWaypoints`) and the **hardcoded Chennai area coordinate map** +
  hash‑based coordinate fallback in `App.tsx`.
- **Invented facility lists** — the client‑side `getFacilitiesForGps` generator
  (fake phone numbers, fake ★ ratings, fake "24/7"), the server's
  `generateFacilitiesForLocation`, and the static fake routes in `api.ts`.
- **Third‑party IP‑geolocation** calls (`ipwho.is`, `bigdatacloud`,
  `/api/location/current`) that guessed the user's position and sent it off‑device.
- Fabricated nav details: "Turn left in 200 m", fixed "2.8 km / 12 min",
  "Map Coverage 78%", and hardcoded police/hospital/hazard markers in
  `LiveNavigation.tsx`.
- The placeholder "Priya" profile fallback.

### Added (real, free)
Server OSM module (`server/src/osm/`):
- `osrm.js` — real road routing with alternatives (OSRM, `router.project-osrm.org`).
- `nominatim.js` — forward/reverse geocoding (Nominatim).
- `overpass.js` — real POIs (police, hospitals, clinics, pharmacies, metro,
  railway, bus, fuel) from Overpass, with mirror fallback. Phone and 24/7 are
  parsed **only** from real OSM tags (null when absent — never invented).
- `safety.js` — a weighted 0–100 safety score computed from the **real** count of
  support facilities within a 500 m corridor of each route. Score is `null` when
  the facility data can't be fetched.
- `geo.js`, `http.js`, `cache.js` — geometry helpers, a User‑Agent'd fetch, and a
  TTL cache (geocoding/POIs cached to respect usage policies).

Endpoints:
- `GET /api/routes/calculate` — real OSRM alternatives + real corridor scoring.
  Returns `routingAvailable`/`safetyAvailable` flags and an honest `503` when
  routing is down.
- `GET /api/geo/search`, `GET /api/geo/reverse` — geocoding.
- `GET /api/facilities?lat&lng` — real nearby POIs; honest `503 {degraded:true}`
  on failure (never fabricated).

Client:
- `api.ts` — `calculateRoutes`, `searchPlaces`, `reverseGeocode`, and a
  location‑aware `getFacilities`, all returning real data + honest
  unavailable/degraded states.
- `RouteOptions.tsx` — real distance/time, real facility counts, real score (or a
  clear "Unavailable"), loading + "routing unavailable" + "no destination" states,
  and the safety disclaimer.
- `NearbyFacilities.tsx` — live OSM results with debounced search/category,
  phone shown only when present, "24/7" only when tagged, no ratings, honest
  empty/degraded notices.
- `LiveNavigation.tsx` — real route distance/time, first OSRM maneuver, real score.
- All maps render with **Leaflet + OpenStreetMap tiles** (`LeafletMap`).

## Honesty guarantees
- No fabricated routes, facility counts, phone numbers, ratings, or coverage %.
- Safety score is shown only when computed from real corridor facilities;
  otherwise the UI shows "Unavailable" and recommends the shortest route.
- Reverse geocoding falls back to raw coordinates, never an invented place name.
- Location comes from the device GPS or a manual map tap — never guessed from IP.

## Configuration (all optional; sensible free defaults)
`server/.env` (see `.env.example`): `OSRM_URL`, `OSRM_PROFILE`, `NOMINATIM_URL`,
`OVERPASS_URLS`, `SAFETY_CORRIDOR_M`, `SAFETY_WEIGHTS`, `OSM_USER_AGENT`,
`FACILITIES_RADIUS_M`. Defaults use the public community servers, which are free
but rate‑limited; set self‑hosted URLs for production load. **No API key or paid
service is required.**

## Verification performed
- `tsc && vite build` — clean; bundle `client/dist` rebuilt.
- Server test suite: **26/26 pass** (`node --test`), including 9 new OSM unit
  tests (geometry, POI parsing, corridor scoring, ranking, weights).
- Live checks against the public OSM servers: Nominatim returned real Chennai
  results; OSRM returned a real route with 207 geometry points; when Overpass was
  rate‑limited, `/calculate` and `/facilities` correctly returned honest
  `score:null` / `degraded:true` instead of fabricating data.
- Asset serving verified (200, correct MIME) for the rebuilt bundle.

> Note: a headless‑browser screenshot could not be captured in this sandbox
> because its egress proxy intercepts the browser's localhost traffic. The client
> builds cleanly, references the correct bundle, and was verified at the API level.
