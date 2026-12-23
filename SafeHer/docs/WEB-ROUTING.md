# SafeHer web navigation and live links

## What is covered

The web app asks about device location after a fresh login. Choosing a starting point manually does not enable live sharing. On a secure origin, the browser controls consent and accuracy. Sharing needs a fresh device fix. A restored session can resume GPS with the browser's existing permission.

The server first checks the Chennai graph (12.76–13.31 N, 79.99–80.36 E). It uses separate pedestrian, motorcycle and car access masks. Endpoints must connect to mapped streets within 110 m on foot or 175 m by vehicle. Only complete ways inside the bounds are included. Routes follow the mapped endpoints. Check the gap to the actual entrance, especially at large sites. Estimates use road class, speeds and signals without live traffic, detailed lane guidance or temporary closures. Always follow local signs.

The search compares travel time and distance, then searches for additional paths near support facilities while penalizing reused streets. Shortest and fastest describe the returned options. A priority can select the same street path as another priority. Up to three distinct routes are shown. A disconnected network, a short trip or a lack of suitable alternatives can mean fewer. The recommendation uses mapped support density and coverage. It cannot establish that a street is safe. Facility data can be incomplete or out of date, including hours and contact details.

The southern India index includes tagged nodes and way centres. Outside coverage, SafeHer can use its configured external routing and facility providers. Public driving OSRM is never used as a walking or two-wheeler substitute. Unsupported modes show an explanation and a user-initiated external directions option. Map tiles, address search, reverse geocoding and remote fallbacks can still send map regions or coordinates to external providers. No additional public operator email is required for the local graph.

## Operating the service

- Verify the running revision, modes and dated regionalRouting object in GET /api/ready. Check a real journey in each mode after every update. A mode listed here may have regional coverage only.
- CITY_ROUTING=false disables the Chennai worker. REGIONAL_SUPPORT=false or explicit OVERPASS_URLS bypasses the regional facility index. Set flags on the server and restart. No additional credentials or runtime Python dependency are required.
- The graph runs on a worker with a bounded request queue. Coordinates and route results may be cached in process for up to ten minutes. The facility and road databases contain public map data only.
- Review and refresh both datasets monthly. The initial snapshot is 2026-12-19. Refresh before 2027-03-19. Each index has a 90-day age limit. After expiration and restart local coverage is unavailable until refreshed. Check the extract date after any rollback. The browser integration test checks that coverage is available.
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
python scripts/extract-streets.py "$cache/south.osm.pbf" | python scripts/build-streets.py
npm --prefix server test
npm --prefix client run build
node tests/web-travel.cjs
```

Install the server, client and tests dependencies first. Set CHROMIUM_PATH to a local Chrome or Chromium executable if Playwright's browser is unavailable. Review counts, date and sample routes before committing the two compressed files in server/src/osm/data together. Deploy through the standard tested release process. For a bad extract restore both previous files together or switch off the affected index and restart.

## Live link confirmations

On the SOS screen, Share with All prepares a list of active contacts, deduplicated by number. Open each chat and press Send. A browser cannot silently send to WhatsApp or read WhatsApp delivery ticks. A manual sent status records the sender's statement. A confirmed link means somebody with the recipient-specific link pressed the confirmation button. Forwarding a link can allow another person to confirm. It does not prove identity, provider delivery or assistance. Keep links private.

The sender should keep the web page open. The browser can suspend GPS in the background. Stop Sharing ends every link for that live session. If the stop cannot be confirmed, retry it. Do not rely on live tracking during an emergency. The automated test runs on loopback with fake users and simulated GPS. It checks confirmations without contacting WhatsApp, an SMS gateway or any real recipient.
