// Geospatial helpers for routing/safety. All lat/lng in degrees, distances in metres.

const R = 6371000; // Earth radius (m)
const toRad = (d) => (d * Math.PI) / 180;

export function haversineMeters(aLat, aLng, bLat, bLng) {
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Local equirectangular projection to metres around a reference latitude.
// Good enough for short-range (city) corridor maths and much cheaper than
// repeated haversine inside tight loops.
function project(lat, lng, refLat) {
  const x = toRad(lng) * Math.cos(toRad(refLat)) * R;
  const y = toRad(lat) * R;
  return [x, y];
}

// Shortest distance (m) from point P to segment AB, using a local projection.
export function pointToSegmentMeters(pLat, pLng, aLat, aLng, bLat, bLng) {
  const refLat = (aLat + bLat) / 2;
  const [px, py] = project(pLat, pLng, refLat);
  const [ax, ay] = project(aLat, aLng, refLat);
  const [bx, by] = project(bLat, bLng, refLat);
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const abLen2 = abx * abx + aby * aby;
  let t = abLen2 === 0 ? 0 : (apx * abx + apy * aby) / abLen2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  return Math.hypot(px - cx, py - cy);
}

// Shortest distance (m) from a point to a polyline (array of [lat,lng]).
export function pointToPolylineMeters(pLat, pLng, polyline, maxDistance = Infinity) {
  if (!polyline || polyline.length === 0) return Infinity;
  if (polyline.length === 1) return haversineMeters(pLat, pLng, polyline[0][0], polyline[0][1]);
  let min = Infinity;
  const dy = maxDistance / 110000;
  const dx = dy / Math.max(0.001,Math.cos(toRad(Math.min(90, Math.abs(pLat)+dy))));
  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i], b = polyline[i+1];
    // Avoid trigonometry for segments clearly outside a facility's corridor.
    if ((a[0] < pLat-dy && b[0] < pLat-dy) || (a[0] > pLat+dy && b[0] > pLat+dy) ||
        (a[1] < pLng-dx && b[1] < pLng-dx) || (a[1] > pLng+dx && b[1] > pLng+dx)) continue;
    const d = pointToSegmentMeters(pLat, pLng, polyline[i][0], polyline[i][1], polyline[i + 1][0], polyline[i + 1][1]);
    if (d < min) min = d;
    if (min === 0) break;
  }
  return min;
}

// Total length of a polyline in metres (sum of consecutive great-circle hops).
// Used to normalise facility counts by route length so a longer route does not
// score higher merely by sweeping a bigger corridor.
export function polylineLengthMeters(polyline) {
  if (!Array.isArray(polyline) || polyline.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < polyline.length - 1; i++) {
    total += haversineMeters(polyline[i][0], polyline[i][1], polyline[i + 1][0], polyline[i + 1][1]);
  }
  return total;
}

// Axis-aligned bounding box of a polyline, expanded by paddingMeters on all sides.
export function polylineBBox(polyline, paddingMeters = 0) {
  let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
  for (const [lat, lng] of polyline) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  const latPad = paddingMeters / 111320;
  const midLat = (minLat + maxLat) / 2;
  const lngPad = paddingMeters / (111320 * Math.max(0.1, Math.cos(toRad(midLat))));
  return { minLat: minLat - latPad, minLng: minLng - lngPad, maxLat: maxLat + latPad, maxLng: maxLng + lngPad };
}

// Down-sample a polyline so consecutive kept points are at least minGapMeters
// apart. Overpass `around:` with a huge vertex list is slow or rejected, so we
// thin dense OSRM geometry before building the query.
export function downsamplePolyline(polyline, minGapMeters = 60) {
  if (!polyline || polyline.length <= 2) return polyline || [];
  const out = [polyline[0]];
  let last = polyline[0];
  for (let i = 1; i < polyline.length - 1; i++) {
    if (haversineMeters(last[0], last[1], polyline[i][0], polyline[i][1]) >= minGapMeters) {
      out.push(polyline[i]);
      last = polyline[i];
    }
  }
  out.push(polyline[polyline.length - 1]);
  return out;
}
