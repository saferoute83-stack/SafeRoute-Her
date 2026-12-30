# SafeHer web navigation and live links

## What is covered

The web app asks about device location after a fresh login. Choosing a starting point manually does not enable live sharing. On a secure origin, the browser controls consent and accuracy. Sharing needs a fresh device fix. A restored session can resume GPS with the browser's existing permission.

The 100 regional networks use walking, motorcycle and car access rules. The [public sample pairs and facility counts](../tests/regional-trips.mjs) cover all three modes in each area. The server first checks whether both endpoints are within one mapped region. Bounds are defined in [regions.json](../server/src/osm/regions.json). A city name does not imply full coverage of its suburbs or intercity travel.

| Local street network | Latitude N | Longitude E |
|---|---|---|
| Chennai | 12.76–13.31 | 79.99–80.36 |
| Bengaluru | 12.82–13.15 | 77.43–77.78 |
| Hyderabad | 17.28–17.59 | 78.27–78.63 |
| Coimbatore | 10.91–11.13 | 76.84–77.11 |
| Madurai | 9.82–10.02 | 78.02–78.23 |
| Kochi | 9.88–10.11 | 76.21–76.46 |
| Tiruchirappalli | 10.71–10.92 | 78.58–78.81 |
| Salem | 11.55–11.75 | 78.03–78.25 |
| Tiruppur | 11.02–11.2 | 77.24–77.46 |
| Erode | 11.24–11.46 | 77.62–77.84 |
| Vellore | 12.82–13.02 | 79.04–79.25 |
| Thanjavur | 10.71–10.88 | 79.04–79.23 |
| Tirunelveli | 8.62–8.81 | 77.59–77.84 |
| Thoothukudi | 8.68–8.88 | 78.04–78.22 |
| Dindigul | 10.28–10.45 | 77.89–78.08 |
| Nagercoil | 8.05–8.28 | 77.33–77.6 |
| Kanchipuram | 12.75–12.92 | 79.61–79.81 |
| Puducherry | 11.72–12.04 | 79.66–79.89 |
| Thiruvananthapuram | 8.39–8.62 | 76.83–77.06 |
| Kozhikode | 11.17–11.38 | 75.7–75.91 |
| Thrissur | 10.43–10.64 | 76.1–76.33 |
| Mysuru | 12.2–12.42 | 76.51–76.77 |
| Mangaluru | 12.8–13.0 | 74.79–74.97 |
| Hubballi-Dharwad | 15.28–15.54 | 74.92–75.23 |
| Tirupati | 13.54–13.76 | 79.27–79.57 |
| Vijayawada-Guntur | 16.19–16.61 | 80.34–80.76 |
| Visakhapatnam | 17.62–17.86 | 83.11–83.43 |
| Warangal | 17.89–18.11 | 79.45–79.69 |
| Chengalpattu | 12.625–12.755 | 79.915–80.045 |
| Tiruvallur | 13.075–13.205 | 79.845–79.975 |
| Hosur | 12.675–12.805 | 77.765–77.895 |
| Krishnagiri | 12.415–12.625 | 78.105–78.315 |
| Dharmapuri | 12.025–12.235 | 78.055–78.265 |
| Tiruvannamalai | 12.125–12.335 | 78.965–79.175 |
| Villupuram | 11.835–12.045 | 79.385–79.595 |
| Kallakurichi | 11.635–11.845 | 78.855–79.065 |
| Chidambaram | 11.295–11.505 | 79.585–79.795 |
| Kumbakonam | 10.875–11.045 | 79.305–79.475 |
| Mayiladuthurai | 11.015–11.185 | 79.565–79.735 |
| Nagapattinam | 10.665–10.875 | 79.735–79.945 |
| Tiruvarur | 10.685–10.855 | 79.545–79.715 |
| Karur | 10.855–11.065 | 77.975–78.185 |
| Namakkal | 11.115–11.325 | 78.065–78.275 |
| Pudukkottai | 10.275–10.485 | 78.715–78.925 |
| Karaikudi | 9.965–10.175 | 78.675–78.885 |
| Sivaganga | 9.745–9.955 | 78.375–78.585 |
| Ramanathapuram | 9.265–9.475 | 78.725–78.935 |
| Rameswaram | 9.185–9.395 | 79.205–79.415 |
| Virudhunagar | 9.525–9.655 | 77.895–78.025 |
| Sivakasi | 9.385–9.515 | 77.735–77.865 |
| Kovilpatti | 9.065–9.275 | 77.765–77.975 |
| Tenkasi | 8.855–9.065 | 77.205–77.415 |
| Theni | 9.905–10.115 | 77.375–77.585 |
| Pollachi | 10.555–10.765 | 76.905–77.115 |
| Ooty | 11.305–11.515 | 76.595–76.805 |
| Tirupattur | 12.395–12.605 | 78.455–78.665 |
| Ranipet | 12.865–12.995 | 79.265–79.395 |
| Perambalur | 11.125–11.335 | 78.775–78.985 |
| Ariyalur | 11.075–11.205 | 79.015–79.145 |
| Palani | 10.345–10.555 | 77.415–77.625 |
| Belagavi | 15.745–15.955 | 74.405–74.615 |
| Kalaburagi | 17.225–17.435 | 76.725–76.935 |
| Davanagere | 14.355–14.565 | 75.815–76.025 |
| Shivamogga | 13.825–14.035 | 75.465–75.675 |
| Ballari | 15.045–15.255 | 76.815–77.025 |
| Udupi | 13.235–13.445 | 74.645–74.855 |
| Tumakuru | 13.235–13.445 | 76.995–77.205 |
| Hassan | 12.905–13.115 | 75.995–76.205 |
| Mandya | 12.415–12.625 | 76.795–77.005 |
| Vijayapura | 16.725–16.935 | 75.605–75.815 |
| Raichur | 16.105–16.315 | 77.255–77.465 |
| Kolar | 13.035–13.245 | 78.025–78.235 |
| Kollam | 8.785–8.995 | 76.485–76.695 |
| Alappuzha | 9.41–9.59 | 76.25–76.43 |
| Kottayam | 9.5–9.68 | 76.43–76.61 |
| Palakkad | 10.665–10.875 | 76.545–76.755 |
| Kannur | 11.765–11.975 | 75.265–75.475 |
| Malappuram | 10.945–11.155 | 75.965–76.175 |
| Kasaragod | 12.395–12.605 | 74.885–75.095 |
| Pathanamthitta | 9.155–9.365 | 76.675–76.885 |
| Nellore | 14.335–14.545 | 79.885–80.095 |
| Kurnool | 15.725–15.935 | 77.935–78.145 |
| Kadapa | 14.365–14.575 | 78.715–78.925 |
| Anantapur | 14.575–14.785 | 77.495–77.705 |
| Rajamahendravaram | 16.895–17.105 | 81.685–81.895 |
| Kakinada | 16.855–17.065 | 82.135–82.345 |
| Ongole | 15.395–15.605 | 79.945–80.155 |
| Eluru | 16.605–16.815 | 80.995–81.205 |
| Chittoor | 13.115–13.325 | 78.995–79.205 |
| Vizianagaram | 18.005–18.215 | 83.295–83.505 |
| Nizamabad | 18.565–18.775 | 77.995–78.205 |
| Karimnagar | 18.335–18.545 | 79.025–79.235 |
| Khammam | 17.145–17.355 | 80.045–80.255 |
| Mahbubnagar | 16.645–16.855 | 77.895–78.105 |
| Nalgonda | 16.945–17.155 | 79.165–79.375 |
| Ramagundam | 18.655–18.865 | 79.365–79.575 |
| Siddipet | 17.995–18.205 | 78.745–78.955 |
| Suryapet | 17.035–17.245 | 79.515–79.725 |
| Tiruchengode | 11.335–11.425 | 77.845–77.935 |
| Dharmavaram | 14.31–14.52 | 77.615–77.825 |

The street graph stores mapped intersections and direction and turn restrictions. It uses separate pedestrian, motorcycle and car access masks. Endpoints must connect to mapped streets within 110 m on foot or 175 m by vehicle. Only complete ways inside the bounds are included. Routes follow the mapped endpoints. Check the gap to the actual entrance, especially at large sites. Estimates use road class, speeds and signals without live traffic, detailed lane guidance or temporary closures. Always follow local signs.

The worker checks outgoing access at the start and incoming access at the end. A small spatial grid limits endpoint searches to nearby cells. The search compares travel time and distance, then searches for additional paths near support facilities while penalizing reused streets. If needed it tries a smaller reuse penalty and up to four short sections of the fastest path. If two paths remain, up to three extra searches penalize pairs of sections from both paths. This lets routes share an unavoidable approach street. Section alternatives must differ over at least 60 metres and 10% of every earlier path. Both distance and estimated time must stay within 1.5 times the first route. The algorithm keeps the original mapped endpoints, road access and turn rules. Shortest and fastest describe the returned options. A priority can select the same street path as another priority. The cards keep Safest, Fastest and Shortest in that order. A notice identifies shared paths. When the comparison is incomplete the support recommendation is unavailable. Ties in support score use estimated seconds then distance. A disconnected network, a short trip or a lack of suitable alternatives can mean fewer. The recommendation uses mapped support density and coverage. It cannot establish that a street is safe. Facility data can be incomplete or out of date, including hours and contact details.

The southern India index includes tagged nodes and way centres. Outside coverage, SafeHer can use its configured external routing and facility providers. Public driving OSRM is never used as a walking or two-wheeler substitute. Unsupported modes show an explanation and a user-initiated external directions option. Map tiles, address search, reverse geocoding and remote fallbacks can still send map regions or coordinates to external providers. No additional public operator email is required for the local graph.

## Operating the service

- Verify the running revision, modes and dated regionalRouting object in GET /api/ready. Check a real journey in each mode after every update. A mode listed here may have regional coverage only.
- CITY_ROUTING=false disables the local routing worker. REGIONAL_SUPPORT=false or explicit OVERPASS_URLS bypasses the regional facility index. Set flags on the server and restart. No additional credentials or runtime Python dependency are required.
- The graph runs on a worker with a bounded request queue. Coordinates and route results may be cached in process for up to ten minutes. The facility and road databases contain public map data only.
- Review and refresh the roads, places and facilities together each month. The current snapshot is 2026-12-27. Refresh before 2027-03-27. Each index has a 90-day age limit. After expiration local coverage is unavailable until refreshed. Check the extract date after any rollback. The browser integration test checks that coverage is available.
- Use the source and database downloads at [/map-data](https://safeher-route.onrender.com/map-data). Derived databases are © OpenStreetMap contributors, licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Source extracts are provided by [Geofabrik](https://download.geofabrik.de/asia/india/southern-zone.html). Retain attribution and the database offer.

## Refresh on a development machine

Use a little-endian Linux machine with Python 3.10+, free disk space for the PBF and sufficient RAM for pyosmium. Run from SafeHer on a development branch. Keep the download and temporary files outside Git.

```bash
set -euo pipefail
cache=$(mktemp -d)
python3 -m venv "$cache/env"
source "$cache/env/bin/activate"
python -m pip install osmium==4.4.0
src=https://download.geofabrik.de/asia/india
curl -fL "$src/southern-zone-latest.osm.pbf" -o "$cache/south.osm.pbf"
curl -fL "$src/southern-zone.poly" -o "$cache/south.poly"
python tests/road-access.py
python scripts/index-support.py "$cache/south.osm.pbf" "$cache/south.poly"
python scripts/index-places.py "$cache/south.osm.pbf"
python scripts/extract-streets.py "$cache/south.osm.pbf" "$cache"
for city in $(python -c 'import json; print(*json.load(open("server/src/osm/regions.json")))')
do
  python scripts/build-streets.py "$city" < "$cache/${city,,}.ndjson"
done
node server/src/osm/prepare.js
PREPARED_MAPS=1 node tests/regional-routing.mjs
npm --prefix server test
npm --prefix client run build
node tests/web-travel.cjs
```

Install the server, client and tests dependencies first. Set CHROMIUM_PATH to a local Chrome or Chromium executable if Playwright's browser is unavailable. Review counts, date and sample routes before committing all compressed files in server/src/osm/data together. Deploy through the standard tested release process. For a bad extract restore the previous files together or switch off the affected index and restart.

### Checking the extract

Keep an independent copy of the previous release. Compare the resulting source date, number of regions, names, node and access totals and download sizes before deployment. The build rejects mismatched place and street dates. For each public start in tests/regional-trips.mjs, compare the returned categories within 2,500 m and investigate changes against the source. Update the dated regression counts and their date guards together after review. Include every new region in the downloads at server/public/map-data.html. Update the snapshot assertions in tests/regional-routing.mjs and scripts/verify-coverage.mjs. Rebuild the Docker image, then verify the revision and source dates after deployment. Expired snapshots require a new build.

### Search and recommendations

The December 27 snapshot includes 259,323 named features across 100 areas. The separate support extract contains 84,757 map features before per-request filtering and deduplication. Complete Tamil category terms such as காவல் நிலையம் and மருத்துவமனை work even when the feature only has an English name. Search recognizes common misspellings and regional aliases. For category-only queries, the nearest matching place ranks first. Street positions are representative mapped points. A matching postcode can suggest a place tagged with that postcode, without asserting that it identifies the user's house. A name in Tamil, Kannada, Malayalam, Telugu or Hindi is available only if mapped. The browser asks the same-origin server first using a rounded search centre. If no match is available or the request exceeds 850 ms, the browser can send the typed prefix and rounded centre to Photon. Public Nominatim is reserved for submitted and reverse lookups.

Route counts use distinct mapped facilities inside the corridor. Each contributes its category weight multiplied by a factor that decreases linearly from 1 at the road to 0.5 at the corridor edge. The density component normalizes by route length. The coverage component samples evenly spaced points along the path, with at most 96 samples, and checks for help within 400 m. The default blend is 60% density and 40% coverage. Missing comparisons stay unavailable. All times are estimates without live traffic.

Within one box, longer test trips include Nagercoil toward Kanyakumari, Puducherry toward Cuddalore, Hubballi toward Dharwad and Vijayawada toward Guntur. Routing across independent boxes needs a dedicated provider. The local graph does not model every conditional access rule, closure, complex turn or road hazard. Consult posted restrictions.

## Provider limits

The production image prepares city files, a facility grid and a place prefix index at build time. Posting lists point to byte offsets in individual UTF-8 records, allowing the server to decode matching places without parsing every address in a city on the first request. The process keeps a single worker and only the current city graph. The queue accepts eight jobs. A busy, stale or disconnected graph can return no path. Check regionalRouting.regions and regionalSupport on the readiness endpoint. Dated facility data is a map snapshot. A blank area is not proof that help is absent.

Use the [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) and [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/). Keep visible attribution. Do not prefetch or bulk download public tiles. Use Nominatim only for submitted or reverse lookups, cached and limited to one per second across this instance. [Photon](https://github.com/komoot/photon) supplies prefix matches under fair use. A failed or empty search can fall back to mapped facilities within 8 km of an approximate search centre. This fallback covers indexed names and tagged address components only. Remote providers have no service guarantee. Review capacity and operator terms before scaling. No new hosted routing provider was activated.

### Options for broader coverage

| Approach | Trade-offs and deployment constraints |
| --- | --- |
| Bounded local OSM extracts | ODbL attribution and database redistribution apply. The 100-region release has about 90 MiB of compressed maps, including places and facilities. Preparation takes about 310 MiB on disk. The route worker holds one graph at a time. Local calculations avoid sending endpoints to an external routing service. |
| [Valhalla](https://valhalla.github.io/valhalla/) | MIT engine with pedestrian and motorcycle costing. A privately operated regional tiled graph is the preferred expansion to test. Benchmark tile storage, memory, import time and concurrency separately from this small web service. Use an approved HTTPS service and confirm each costing profile. |
| [OSRM](https://project-osrm.org/) | BSD-licensed engine. Prepare separate datasets per access profile, including a reviewed motorcycle profile. The memory and refresh burden multiplies with profiles. Public demos have limited capacity and no uptime commitment. |
| [GraphHopper](https://github.com/graphhopper/graphhopper) | Apache 2.0 routing engine. A custom profile, access checks and an adapter would be necessary. Hosted usage has credit limits and requires a key. Verify current plan terms before testing. |

Keep the existing engine for now. In a local comparison on the same refreshed extract and 300 fixed trips, the original search returned 269 triples. The revised search returned 278, with identical fastest durations. The first city load now includes constructing the street grid. The extra work bought more options, with a median worker time of 6 ms compared to 5 ms on this run. These exclude HTTP, scoring and device rendering.

For other Indian cities, first obtain a licensed extract and validate profile access, storage and a local sample set. Do not treat the southern extract as national coverage. For cross-region travel, trial a separately hosted Valhalla instance only after approval. Valhalla can request alternatives for one costing profile, GraphHopper offers alternative routing using configured profiles and OSRM supports alternatives where available. Verify directed turns, mode restrictions, route quality and cross-boundary continuity against the same trips. Record peak import RAM, storage, peak serving RAM and cold and warm P95 latency at expected concurrency. None of these external engines has been benchmarked on this deployment. A free software licence does not cover the cost of hosting a national graph.

Open source engine licences do not replace OSM data obligations or hosted usage rules. Each hosted provider can receive journey endpoints. Establish logging, retention, traffic limits and commercial permission before enabling one. No new public routing endpoint, hosting plan or billing was activated.

## Live link confirmations

On the SOS screen, Share with All prepares a list of active contacts, deduplicated by number. Open each chat and press Send. A browser cannot silently send to WhatsApp or read WhatsApp delivery ticks. A manual sent status records the sender's statement. A confirmed link means somebody with the recipient-specific link pressed the confirmation button. Forwarding a link can allow another person to confirm. It does not prove identity, provider delivery or assistance. Keep links private.

The sender should keep the web page open. The browser can suspend GPS in the background. Stop Sharing ends every link for that live session. If the stop cannot be confirmed, retry it. Do not rely on live tracking during an emergency. The automated test runs on loopback with fake users and simulated GPS. It checks confirmations without contacting WhatsApp, an SMS gateway or any real recipient.

## Reading the regional release check

Run `node scripts/verify-coverage.mjs <full-live-commit>` from SafeHer once after release. It verifies one public trip in each network for each mode and one public Nearby point per network. It checks the live revision before and after sampling. The latency summaries exclude deliberate request spacing and include the network round trip.

Read the two histograms separately. One counts different street geometries. The other counts which paths actually win the three priorities. For example, three geometries with one winner means the same path earned all three labels. A missing support comparison belongs in the unavailable group. Investigate a drop in the number of distinct geometries on fixed samples before blaming the card selection logic.

The facility grid reads only the required cells from the immutable release file. A short read fails the lookup instead of returning an incomplete count. Location search retains only public category records for the most recent city and ranks them again for each position. The category index supports unambiguous Tamil prefixes. Test partial words as well as named places whenever the regional snapshot changes.
