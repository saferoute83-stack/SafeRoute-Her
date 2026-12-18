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

// GET /api/routes/calculate — real road-network routing + real corridor safety.
router.get('/calculate', async (req, res) => {
  const { startLat, startLng, endLat, endLng, destName, mode } = req.query;
  const start = [parseFloat(startLat), parseFloat(startLng)];
  const end = [parseFloat(endLat), parseFloat(endLng)];
  if (start.some(Number.isNaN) || end.some(Number.isNaN)) {
    return res.status(400).json({ success: false, error: 'Valid start and end coordinates are required.' });
  }
  const targetName = (destName || 'your destination').toString().slice(0, 120);
  // Travel mode: 'car' | 'two_wheeler' | 'walk' (defaults to car). resolveMode
  // maps it to the OSRM profile actually used; modeApplied may differ from the
  // request when the configured router only offers driving — we never fake a
  // walking/two-wheeler route, we report which profile really served it.
  const travel = resolveMode(mode);

  // 1. Real routing (no fabrication). If this fails there is nothing to show.
  let alternatives;
  try {
    alternatives = await fetchRouteAlternatives(start, end, { alternatives: true, profile: travel.profile, url: travel.url });
  } catch (err) {
    return res.status(503).json({
      success: false,
      routingAvailable: false,
      error: 'Live routing is temporarily unavailable. Please try again shortly.'
    });
  }
  const candidates = alternatives.slice(0, 3);

  // 2. Real facilities along each route's corridor (best-effort; may degrade to
  //    sampled point queries). null = unknown source failure, NOT zero.
  const corridorFacilities = await Promise.all(candidates.map((r) =>
    facilitiesAlongRouteResilient(r.coordinates, CORRIDOR_M).catch(() => null)
  ));

  // 3. Score each route from real counts (null score when facilities unknown).
  const scored = candidates.map((r, i) => {
    const facs = corridorFacilities[i];
    if (facs === null) {
      return { ...r, score: null, counts: {}, facilities: [], facilitiesAvailable: false, dataComplete: false };
    }
    const s = scoreRoute({ polyline: r.coordinates, facilities: facs.facilities, corridorM: CORRIDOR_M });
    return { ...r, ...s, facilitiesAvailable: true, dataComplete: facs.complete };
  });

  // Only claim a safety comparison when EVERY route was scored — otherwise the
  // ranking would be unfair. Individual real scores are still returned.
  const safetyAvailable = scored.length > 0 && scored.every((r) => r.score !== null);

  // 4. Label routes. Recommended = safest (when all scored), else shortest.
  const byDistance = [...scored].sort((a, b) => a.distanceKm - b.distanceKm);
  const byDuration = [...scored].sort((a, b) => a.durationMin - b.durationMin);
  const shortestId = byDistance[0];
  const fastestId = byDuration[0];
  const recommended = safetyAvailable ? rankBySafety(scored)[0] : shortestId;

  const routes = scored.map((r, idx) => {
    const isRecommended = r === recommended;
    let name, tagline;
    if (isRecommended && safetyAvailable) {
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
      tag: isRecommended ? 'Recommended' : (r === fastestId ? 'Lowest Time' : (r === shortestId ? 'Shortest' : 'Alternative')),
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
    safetyAvailable,
    corridorMeters: CORRIDOR_M,
    weights: getWeights(),
    disclaimer: SAFETY_DISCLAIMER,
    targetName,
    mode: travel.mode,               // the travel mode interpreted from the request
    modeApplied: travel.profile,     // the OSRM profile that actually served it
    modeExact: travel.exact,         // false when the router fell back to driving
    availableModes: TRAVEL_MODES,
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
