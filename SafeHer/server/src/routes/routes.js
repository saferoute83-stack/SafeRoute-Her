import { cityCoverage, cityRoutes } from '../osm/city-router.js';
import { haversineMeters } from '../osm/geo.js';
import { fetchValhalla } from '../osm/valhalla.js';
import { Router } from 'express';
import { fetchRouteAlternatives, resolveMode, TRAVEL_MODES } from '../osm/osrm.js';
import { facilitiesAlongRouteResilient } from '../osm/overpass.js';
import { scoreRoute, rankBySafety, getWeights } from '../osm/safety.js';

const router = Router();

const CORRIDOR_M = Number(process.env.SAFETY_CORRIDOR_M || 500);
const SAFETY_DISCLAIMER =
  'Safety scores are a guide based on the number of nearby police stations, ' +
  'hospitals, pharmacies, transit and fuel stops along each route (OpenStreetMap ' +
  'data). They do not guarantee safety — always stay alert and trust your judgment.';

const PALETTE = [
  { color: '#059669', glowColor: '#a7f3d0' }, // recommended / green
  { color: '#0284c7', glowColor: '#bae6fd' }, // blue
  { color: '#d97706', glowColor: '#fde68a' }  // amber
];

function fmtKm(km) { return `${km.toFixed(1)} km`; }
function fmtMin(min) { return `${min} min${min === 1 ? '' : 's'}`; }

// Local geometry objects live in the bounded, mode-specific graph cache.
// Reuse only complete scores from the dated extract. Remote failures and
// previews must not poison the next full comparison. Never cache trip labels.
const regionalScores = new WeakMap();
async function scoreCandidate(route, skip, regional) {
  const unknown = { ...route, score:null, counts:{}, facilitiesAvailable:false, dataComplete:false };
  if (skip) return unknown;
  if (regional && regionalScores.has(route)) return regionalScores.get(route);
  const data = await facilitiesAlongRouteResilient(route.coordinates, CORRIDOR_M).catch(() => null);
  if (!data) return unknown;
  const { facilities, ...score } = scoreRoute({
    polyline:route.coordinates, facilities:data.facilities, corridorM:CORRIDOR_M
  });
  const result = { ...route, ...score, asOf:data.asOf, facilitiesAvailable:true, dataComplete:data.complete };
  if (regional && data.complete && data.asOf) regionalScores.set(route, result);
  return result;
}

// GET /api/routes/calculate — real road-network routing + real corridor safety.
router.get('/calculate', async (req, res) => {
  const { startLat, startLng, endLat, endLng, destName, mode } = req.query;
  const number = v => typeof v === 'string' && v.trim() ? Number(v) : NaN;
  const start = [number(startLat), number(startLng)];
  const end = [number(endLat), number(endLng)];
  if (mode != null && !TRAVEL_MODES.includes(mode))
    return res.status(400).json({ success: false, error: 'Unsupported travel mode.' });
  if ([start, end].some(([lat, lng]) => !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180))) {
    return res.status(400).json({ success: false, error: 'Valid start and end coordinates are required.' });
  }
  const targetName = (destName || 'your destination').toString().slice(0, 120);
  const provider = resolveMode(mode);
  const local = await cityRoutes(start, end, provider.mode);
  const travel = local.length ? {mode:provider.mode, exact:true,
    profile:{car:'driving', two_wheeler:'motorcycle', walk:'pedestrian'}[provider.mode]} : provider;
  if (!travel.exact) return res.status(503).json({
    success: false, routingAvailable: false, mode: travel.mode, modeExact: false,
    modeApplied: null, routes: [], regionalRouting: cityCoverage(),
    error: cityCoverage() ? 'No connected path found in the Chennai street network for these points.' :
      'No dedicated router configured for this travel mode.'
  });

  // 1. Real routing (no fabrication). If this fails there is nothing to show.
  let alternatives;
  try {
    alternatives = local.length ? local : travel.valhalla ? await fetchValhalla(start, end, travel)
      : await fetchRouteAlternatives(start, end, { alternatives: true, profile: travel.profile, url: travel.url });
  } catch (err) {
    return res.status(503).json({
      success: false,
      routingAvailable: false,
      error: 'Live routing is temporarily unavailable. Please try again shortly.'
    });
  }
  const unique = new Set();
  const candidates = alternatives.filter(r => {
    const key = JSON.stringify(r.coordinates);
    if (unique.has(key)) return false;
    unique.add(key);
    return true;
  }).slice(0, 3);

  // 2. Real facilities along each route's corridor (best-effort; may degrade to
  //    sampled point queries). null = unknown source failure, NOT zero.
  // Let the browser display directions immediately on a slow remote lookup.
  const preview = req.query.preview === '1' && !local.length;
  const skip = preview || req.query.preview === 'directions';
  const scored = await Promise.all(candidates.map(route => scoreCandidate(route, skip, local.length > 0)));

  // Only claim a safety comparison when EVERY route was scored — otherwise the
  // ranking would be unfair. Individual real scores are still returned.
  const safetyAvailable = scored.length > 1 && scored.every(r => r.dataComplete && r.score !== null) && scored.some(r => r.score > 0);

  // Compare support only with complete corridor data across distinct choices.
  const byDistance = [...scored].sort((a, b) => a.distanceKm - b.distanceKm);
  const byDuration = [...scored].sort((a, b) => a.durationSec - b.durationSec);
  const shortestId = byDistance[0];
  const fastestId = byDuration[0];
  const recommended = safetyAvailable ? rankBySafety(scored)[0] : null;

  const routes = scored.map((r, idx) => {
    const isRecommended = r === recommended;
    let name, tagline;
    if (scored.length === 1) {
      name = 'Route overview';
      tagline = 'One route found for this trip';
    } else if (isRecommended && safetyAvailable) {
      name = 'Support-Facility-Based Route';
      tagline = `Best access to nearby support facilities on the way to ${targetName}`;
    } else if (r === fastestId) {
      name = 'Fastest Route';
      tagline = `Lowest travel time to ${targetName}`;
    } else if (r === shortestId) {
      name = 'Shortest Route';
      tagline = `Shortest distance to ${targetName}`;
    } else {
      name = 'Alternative Route';
      tagline = `Another way to ${targetName}`;
    }
    const pal = isRecommended ? PALETTE[0] : PALETTE[1 + (idx % 2)];

    return {
      id: `route-${idx}`,
      name,
      isRecommended,
      fastest: r === fastestId,
      shortest: r === shortestId,
      durationSec: r.durationSec,
      asOf: r.asOf,
      snapMeters: Math.round(Math.max(haversineMeters(...start,...r.coordinates[0]), haversineMeters(...end,...r.coordinates.at(-1)))),
      tag: scored.length === 1 ? 'Only route' : isRecommended ? 'Recommended' : (r === fastestId ? 'Lowest Time' : (r === shortestId ? 'Shortest' : 'Alternative')),
      tagline,
      distance: fmtKm(r.distanceKm),
      distanceKm: r.distanceKm,
      time: fmtMin(r.durationMin),
      durationMin: r.durationMin,
      score: r.score,                       // null when safety data unavailable
      coveragePct: r.coveragePct ?? null,   // % of route with support nearby (null if unknown)
      facilitiesAvailable: r.facilitiesAvailable,  // false = source failed (unknown), not "zero"
      dataComplete: r.dataComplete,         // false = assembled from point samples (gaps possible)
      safetyAvailable,
      color: pal.color,
      glowColor: pal.glowColor,
      policeCount: r.policeCount || 0,
      hospitalCount: r.hospitalCount || 0,
      clinicCount: r.clinicCount || 0,
      pharmacyCount: r.pharmacyCount || 0,
      metroCount: r.metroCount || 0,
      railwayCount: r.railwayCount || 0,
      petrolCount: r.petrolCount || 0,
      nearestPoliceM: r.nearestPoliceM ?? null,
      nearestHospitalM: r.nearestHospitalM ?? null,
      firstManeuver: r.firstManeuver,
      steps: r.steps,
      waypoints: r.coordinates
    };
  });

  res.json({
    success: true,
    routingAvailable: true,
    safetyAvailable, scoringPending:preview, regionalRouting:local.length ? cityCoverage() : null,
    corridorMeters: CORRIDOR_M,
    weights: getWeights(),
    disclaimer: SAFETY_DISCLAIMER,
    targetName,
    mode: travel.mode,               // the travel mode interpreted from the request
    modeApplied: travel.profile,     // routing profile used
    modeExact: travel.exact,         // never substitute another mode
    availableModes: TRAVEL_MODES.filter(m => resolveMode(m).exact || cityCoverage()),
    routes
  });
});

// Routing is computed on demand from live coordinates; there is no static list.
router.get('/', (req, res) => {
  res.json({
    success: true,
    routes: [],
    message: 'Use GET /api/routes/calculate with start/end coordinates for live routing.'
  });
});

export default router;
