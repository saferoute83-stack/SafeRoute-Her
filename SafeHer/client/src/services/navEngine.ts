// Turn-by-turn navigation engine — pure, framework-agnostic math.
//
// This module holds the LOGIC for live navigation (snap-to-route, remaining
// distance, ETA, current maneuver, off-route and arrival detection). It has no
// React, Leaflet or browser dependencies so it can be unit-tested directly and
// reused by any UI. The useNavigation hook wraps it around the Geolocation API;
// the visual presentation stays entirely in the UI layer.
//
// Honesty: every number here is derived from the REAL route geometry and the
// REAL OSRM-reported duration. Nothing (distance, ETA, step) is fabricated.

export type LatLng = [number, number];

export interface NavStep {
  text: string;
  distance?: string;      // human string, e.g. "120 m"
  distanceM?: number;     // numeric length of this step in metres
  location?: LatLng | null; // [lat,lng] of the maneuver point
  street?: string;
}

export interface NavRoute {
  coordinates: LatLng[];  // ordered [lat,lng] vertices
  steps: NavStep[];
  durationMin: number;    // OSRM-reported total duration (minutes)
  distanceKm: number;     // OSRM-reported total distance (km)
}

export interface NavState {
  snappedIndex: number;           // index of the segment start the user is on
  distanceToRouteM: number;       // perpendicular distance from the route
  alongM: number;                 // distance travelled from route start to the snap point
  remainingM: number;             // distance left to the destination
  totalM: number;                 // total geometric route length
  etaMin: number;                 // estimated minutes remaining (proportional to OSRM duration)
  stepIndex: number;              // current maneuver index
  nextInstruction: string;        // text of the current/next maneuver
  distanceToNextManeuverM: number;// distance to the next maneuver point
  offRoute: boolean;              // user is further than the threshold from the route
  mappedEndOnly: boolean;
  arrived: boolean;               // user is within the arrival radius of the destination
}

export interface NavOptions {
  offRouteThresholdM?: number;    // default 45 m
  requestedDestination?: LatLng; // may be beyond the endpoint of the mapped road
  arriveThresholdM?: number;      // default 30 m
}

const R = 6371000; // Earth radius (m)
const toRad = (d: number) => (d * Math.PI) / 180;

export function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Project a point onto a segment using a local equirectangular approximation
// (accurate at city scale). Returns the perpendicular distance in metres and
// t, the clamped position along the segment in [0,1].
function projectToSegment(
  pLat: number, pLng: number,
  aLat: number, aLng: number,
  bLat: number, bLng: number
): { distM: number; t: number } {
  const latRef = toRad((aLat + bLat) / 2);
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos(latRef);
  const ax = 0, ay = 0;
  const bx = (bLng - aLng) * mPerDegLng, by = (bLat - aLat) * mPerDegLat;
  const px = (pLng - aLng) * mPerDegLng, py = (pLat - aLat) * mPerDegLat;
  const dx = bx - ax, dy = by - ay;
  const segLen2 = dx * dx + dy * dy;
  let t = segLen2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / segLen2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  const distM = Math.hypot(px - cx, py - cy);
  return { distM, t };
}

// Cumulative distance from the route start to each vertex (metres).
export function cumulativeDistances(coords: LatLng[]): number[] {
  const cum: number[] = [0];
  for (let i = 1; i < coords.length; i++) {
    cum[i] = cum[i - 1] + haversineMeters(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  }
  return cum;
}

// Snap a position to the route. Returns the nearest segment index, the
// perpendicular distance to the route, and alongM (how far along the route the
// snapped foot point is).
export function snapToRoute(
  pos: LatLng, coords: LatLng[], cum?: number[]
): { index: number; distanceToRouteM: number; alongM: number } {
  if (!coords || coords.length === 0) {
    return { index: 0, distanceToRouteM: Infinity, alongM: 0 };
  }
  if (coords.length === 1) {
    return { index: 0, distanceToRouteM: haversineMeters(pos[0], pos[1], coords[0][0], coords[0][1]), alongM: 0 };
  }
  const cumDist = cum || cumulativeDistances(coords);
  let best = { index: 0, distanceToRouteM: Infinity, alongM: 0 };
  for (let i = 0; i < coords.length - 1; i++) {
    const { distM, t } = projectToSegment(
      pos[0], pos[1], coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1]
    );
    if (distM < best.distanceToRouteM) {
      const segLen = cumDist[i + 1] - cumDist[i];
      best = { index: i, distanceToRouteM: distM, alongM: cumDist[i] + t * segLen };
    }
  }
  return best;
}

// The distance (from route start) at which each maneuver begins. Derived from
// each step's own length so it always sums to the route; falls back to parsing
// the "123 m" string when a numeric length is absent.
export function stepStartDistances(steps: NavStep[]): number[] {
  const starts: number[] = [];
  let acc = 0;
  for (const s of steps) {
    starts.push(acc);
    const len = typeof s.distanceM === 'number'
      ? s.distanceM
      : parseFloat(String(s.distance || '0')) || 0;
    acc += len;
  }
  return starts;
}

// The current maneuver is the last one the user has reached (its start distance
// is at or before how far they are along the route). A small lookahead keeps the
// instruction on the upcoming turn rather than the one just passed.
export function currentStepIndex(steps: NavStep[], alongM: number, starts?: number[]): number {
  if (!steps || steps.length === 0) return -1;
  const s = starts || stepStartDistances(steps);
  let idx = 0;
  for (let i = 0; i < s.length; i++) {
    if (alongM >= s[i] - 1) idx = i; else break;
  }
  return idx;
}

// Compute the full navigation state for a position against a route.
export function computeNavState(route: NavRoute, pos: LatLng, opts: NavOptions = {}): NavState {
  const offRouteThresholdM = opts.offRouteThresholdM ?? 45;
  const arriveThresholdM = opts.arriveThresholdM ?? 30;
  const coords = route.coordinates || [];
  const cum = cumulativeDistances(coords);
  const totalM = cum.length ? cum[cum.length - 1] : 0;

  const snap = snapToRoute(pos, coords, cum);
  const alongM = Math.min(snap.alongM, totalM);
  const remainingM = Math.max(0, totalM - alongM);

  // ETA scales the REAL OSRM duration by the fraction of the route remaining —
  // no invented speed. When total length is unknown, ETA is the full duration.
  const etaMin = totalM > 0
    ? Math.max(0, Math.round(route.durationMin * (remainingM / totalM)))
    : route.durationMin;

  const steps = route.steps || [];
  const starts = stepStartDistances(steps);
  const stepIndex = currentStepIndex(steps, alongM, starts);
  const nextStart = stepIndex >= 0 && stepIndex + 1 < starts.length ? starts[stepIndex + 1] : totalM;
  const distanceToNextManeuverM = Math.max(0, nextStart - alongM);
  const nextInstruction = stepIndex >= 0 && steps[stepIndex] ? steps[stepIndex].text : '';

  const destination = coords.length ? coords[coords.length - 1] : pos;
  const distanceToDestM = haversineMeters(pos[0], pos[1], destination[0], destination[1]);
  const requested = opts.requestedDestination ?? destination;
  const arrived = coords.length > 0 && haversineMeters(...pos,...requested) <= arriveThresholdM;
  const mappedEndOnly = !arrived && coords.length > 0 && distanceToDestM <= arriveThresholdM;

  // Off-route only when genuinely far from the geometry and not already there.
  const offRoute = !arrived && snap.distanceToRouteM > offRouteThresholdM;

  return {
    snappedIndex: snap.index,
    distanceToRouteM: Math.round(snap.distanceToRouteM),
    alongM: Math.round(alongM),
    remainingM: Math.round(remainingM),
    totalM: Math.round(totalM),
    etaMin,
    stepIndex,
    nextInstruction,
    distanceToNextManeuverM: Math.round(distanceToNextManeuverM),
    offRoute,
    mappedEndOnly,
    arrived
  };
}

// Format a distance for a spoken or on-screen cue (metres under 1 km, else km).
export function formatDistance(m: number): string {
  if (!Number.isFinite(m)) return '';
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(1)} km`;
}
