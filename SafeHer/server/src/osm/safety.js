// Route safety scoring from REAL facility data found along a route's corridor.
//
// This is a transparent heuristic, not a guarantee: it rewards proximity to
// safety infrastructure (police and hospitals weighted highest, then clinics,
// pharmacies, transit and fuel stops that tend to be staffed/lit/busy). The
// score is derived only from counts of real OpenStreetMap facilities within the
// corridor — never from invented numbers.

import { pointToPolylineMeters, haversineMeters, polylineLengthMeters } from './geo.js';

// Default weights (configurable via SAFETY_WEIGHTS env as JSON).
const DEFAULT_WEIGHTS = {
  Police: 10,
  Hospitals: 8,
  Clinics: 4,
  Pharmacies: 3,
  Metro: 3,
  Railway: 2,
  'Bus Stops': 1,
  'Petrol Stations': 2
};

// Saturation constant for facility DENSITY (weighted points per kilometre) at
// which the density component scores 50/100. Density — not an absolute count —
// is used so a longer route is not rewarded simply for sweeping more facilities.
const DENSITY_MIDPOINT = Number(process.env.SAFETY_DENSITY_MIDPOINT || 12);

// How the final 0-100 score blends the two length-normalised signals:
//   densityScore  — weighted facilities per km (quality/amount of support)
//   coveragePct   — share of the route that actually has support nearby
// Both are already independent of route length. Weights sum to 1.
const DENSITY_WEIGHT = Number(process.env.SAFETY_DENSITY_WEIGHT || 0.6);
const COVERAGE_WEIGHT = Number(process.env.SAFETY_COVERAGE_WEIGHT || 0.4);

// Coverage radius: a point on the route is "covered" when a real support
// facility sits within this many metres of it.
const COVERAGE_RADIUS_M = Number(process.env.SAFETY_COVERAGE_RADIUS_M || 400);

export function getWeights() {
  if (process.env.SAFETY_WEIGHTS) {
    try { return { ...DEFAULT_WEIGHTS, ...JSON.parse(process.env.SAFETY_WEIGHTS) }; }
    catch { /* fall through to defaults */ }
  }
  return { ...DEFAULT_WEIGHTS };
}

// Keep only facilities actually within corridorM of the route, and annotate each
// with its distance to the route. (Overpass already filters by the corridor, but
// re-checking makes the function usable with any facility list and gives us the
// real distance for display.)
export function facilitiesInCorridor(polyline, facilities, corridorM = 500) {
  const out = [];
  for (const f of facilities || []) {
    const d = pointToPolylineMeters(f.lat, f.lng, polyline, corridorM);
    if (d <= corridorM) out.push({ ...f, corridor_distance_m: Math.round(d) });
  }
  return out;
}

export function countByCategory(facilities) {
  const counts = {};
  for (const f of facilities || []) {
    counts[f.category] = (counts[f.category] || 0) + 1;
  }
  return counts;
}

// Real "map coverage": the share of sampled points along the route that have at
// least one support facility within COVERAGE_RADIUS_M. 0-100, never fabricated —
// it is 0 only when genuinely no facility is near any sampled point.
export function routeCoveragePct(polyline, inCorridor, radiusM = COVERAGE_RADIUS_M) {
  if (!Array.isArray(polyline) || polyline.length === 0 || !inCorridor || inCorridor.length === 0) {
    return 0;
  }
  const MAX_SAMPLES = 24;
  const step = Math.max(1, Math.floor(polyline.length / MAX_SAMPLES));
  let total = 0;
  let covered = 0;
  for (let i = 0; i < polyline.length; i += step) {
    const [lat, lng] = polyline[i];
    total++;
    for (const f of inCorridor) {
      if (haversineMeters(lat, lng, f.lat, f.lng) <= radiusM) { covered++; break; }
    }
  }
  return total === 0 ? 0 : Math.round((100 * covered) / total);
}

// Compute the 0-100 safety score and a breakdown for a route.
//
// The score is length-normalised: it blends facility DENSITY (weighted support
// per km) with coverage (share of the route that has support nearby). This is
// deliberate — ranking on an absolute count would hand a better score to any
// route that is simply longer and therefore passes more facilities.
export function scoreRoute({ polyline, facilities, corridorM = 500, weights = getWeights() }) {
  const inCorridor = facilitiesInCorridor(polyline, facilities, corridorM);
  // Guard against the same real facility being counted twice (e.g. unioned from
  // a corridor query and a point-fallback query); dedup by stable OSM id.
  const deduped = dedupeById(inCorridor);
  const counts = countByCategory(deduped);

  let weighted = 0;
  for (const [cat, n] of Object.entries(counts)) {
    weighted += (weights[cat] || 0) * n;
  }

  // Length in km (floor at 100 m so a degenerate/near-zero route can't blow the
  // density up). Density = weighted support points per km.
  const lengthKm = Math.max(0.1, polylineLengthMeters(polyline) / 1000);
  const density = weighted / lengthKm;
  const densityScore = 100 * density / (density + DENSITY_MIDPOINT);

  const coveragePct = routeCoveragePct(polyline, deduped);
  const score = Math.round(DENSITY_WEIGHT * densityScore + COVERAGE_WEIGHT * coveragePct);

  const nearest = (cat) => {
    let best = null;
    for (const f of deduped) {
      if (f.category !== cat) continue;
      if (best === null || f.corridor_distance_m < best) best = f.corridor_distance_m;
    }
    return best; // metres, or null if none on this route
  };

  return {
    score,
    coveragePct,
    lengthKm: Number(lengthKm.toFixed(2)),
    density: Number(density.toFixed(2)),
    densityScore: Math.round(densityScore),
    weightedPoints: Number(weighted.toFixed(1)),
    counts,
    policeCount: counts['Police'] || 0,
    hospitalCount: counts['Hospitals'] || 0,
    clinicCount: counts['Clinics'] || 0,
    pharmacyCount: counts['Pharmacies'] || 0,
    metroCount: counts['Metro'] || 0,
    railwayCount: counts['Railway'] || 0,
    busCount: counts['Bus Stops'] || 0,
    petrolCount: counts['Petrol Stations'] || 0,
    nearestPoliceM: nearest('Police'),
    nearestHospitalM: nearest('Hospitals'),
    facilities: deduped
  };
}

// Remove repeated facilities by stable OSM id — the same real place returned by
// both the corridor query and a point-fallback query. Items without an id are
// kept as-is: every real OSM element carries a unique `type/id`, so collapsing
// id-less items (or ones that merely share rounded coordinates, e.g. a pharmacy
// inside a hospital) would under-count genuinely distinct facilities.
export function dedupeById(facilities) {
  const seen = new Set();
  const out = [];
  for (const f of facilities || []) {
    if (f.id != null) {
      if (seen.has(f.id)) continue;
      seen.add(f.id);
    }
    out.push(f);
  }
  return out;
}

// Pick the safest route (highest score; ties broken by shorter duration).
export function rankBySafety(scored) {
  return [...scored].sort((a, b) => (b.score - a.score) ||
    ((a.durationSec ?? a.durationMin * 60) - (b.durationSec ?? b.durationMin * 60)) ||
    ((a.distanceKm ?? 0) - (b.distanceKm ?? 0)));
}

export { haversineMeters };
