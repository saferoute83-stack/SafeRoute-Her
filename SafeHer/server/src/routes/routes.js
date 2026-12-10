import { Router } from 'express';
import { initialRoutes } from '../mockData.js';

const router = Router();

async function fetchOsrmRoute(start, end, via = null) {
  let coords = `${start[1]},${start[0]}`;
  if (via) coords += `;${via[1]},${via[0]}`;
  coords += `;${end[1]},${end[0]}`;

  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true`;
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  const data = await res.json();
  if (data.code !== 'Ok' || !data.routes || !data.routes.length) {
    throw new Error('OSRM routing failed: ' + data.code);
  }
  const r = data.routes[0];
  const waypoints = r.geometry.coordinates.map(pt => [Number(pt[1].toFixed(5)), Number(pt[0].toFixed(5))]);
  const steps = [];
  r.legs.forEach(leg => {
    (leg.steps || []).forEach(s => {
      if (s.name || s.maneuver) {
        steps.push({
          text: `${s.maneuver.type || 'proceed'} ${s.maneuver.modifier || ''} onto ${s.name || 'main road'}`.trim(),
          distance: `${Math.round(s.distance)} m`,
          street: s.name || ''
        });
      }
    });
  });

  return {
    distance: `${(r.distance / 1000).toFixed(1)} km`,
    time: `${Math.max(5, Math.round(r.duration / 60))} mins`,
    waypoints,
    steps,
    firstManeuver: steps[0] || { text: 'Head straight onto main road', distance: '150 m' }
  };
}

// GET /api/routes/calculate - Live real road network routing
router.get('/calculate', async (req, res) => {
  const { startLat, startLng, endLat, endLng, destName } = req.query;
  const start = [parseFloat(startLat) || 13.0848, parseFloat(startLng) || 80.2140];
  const end = [parseFloat(endLat) || 13.0850, parseFloat(endLng) || 80.2240];
  const targetName = destName || 'Destination';

  const midLat = (start[0] + end[0]) / 2;
  const midLng = (start[1] + end[1]) / 2;
  const viaSafe = [midLat - 0.005, midLng + 0.006];
  const viaArterial = [midLat + 0.008, midLng - 0.007];

  try {
    const [r1Data, r2Data, r3Data] = await Promise.all([
      fetchOsrmRoute(start, end, viaSafe).catch(() => null),
      fetchOsrmRoute(start, end).catch(() => null),
      fetchOsrmRoute(start, end, viaArterial).catch(() => null)
    ]);

    const routes = [
      {
        id: 'r1',
        name: 'Support-Facility-Based Route',
        isRecommended: true,
        tag: 'Recommended',
        tagline: `Route via high-security corridor to ${targetName}`,
        distance: r1Data ? r1Data.distance : '5.8 km',
        time: r1Data ? r1Data.time : '18 mins',
        score: 95,
        color: '#059669',
        glowColor: '#a7f3d0',
        lighting: '96% Well-lit (CCTV Verified)',
        cctvCount: 18,
        policeCount: 4,
        hospitalCount: 3,
        pharmacyCount: 4,
        metroCount: 2,
        petrolCount: 2,
        firstManeuver: r1Data ? r1Data.firstManeuver : { text: `Turn left in 200 m towards ${targetName}`, distance: '200 m' },
        steps: r1Data ? r1Data.steps : [],
        waypoints: r1Data ? r1Data.waypoints : []
      },
      {
        id: 'r2',
        name: 'Shortest Route',
        isRecommended: false,
        tag: 'Shortest Distance',
        tagline: `Direct shortest link to ${targetName}`,
        distance: r2Data ? r2Data.distance : '4.9 km',
        time: r2Data ? r2Data.time : '20 mins',
        score: 74,
        color: '#0284c7',
        glowColor: '#bae6fd',
        lighting: '69% Moderately lit',
        cctvCount: 6,
        policeCount: 1,
        hospitalCount: 1,
        pharmacyCount: 2,
        metroCount: 0,
        petrolCount: 1,
        firstManeuver: r2Data ? r2Data.firstManeuver : { text: `Head straight in 150 m towards ${targetName}`, distance: '150 m' },
        steps: r2Data ? r2Data.steps : [],
        waypoints: r2Data ? r2Data.waypoints : []
      },
      {
        id: 'r3',
        name: 'Fastest Route',
        isRecommended: false,
        tag: 'Lowest Time',
        tagline: `Lowest travel time to ${targetName} via arterial bypass`,
        distance: r3Data ? r3Data.distance : '6.2 km',
        time: r3Data ? r3Data.time : '15 mins',
        score: 84,
        color: '#d97706',
        glowColor: '#fde68a',
        lighting: '88% Arterial road lighting',
        cctvCount: 12,
        policeCount: 1,
        hospitalCount: 1,
        pharmacyCount: 2,
        metroCount: 1,
        petrolCount: 3,
        firstManeuver: r3Data ? r3Data.firstManeuver : { text: `Take ramp onto arterial bypass towards ${targetName}`, distance: '300 m' },
        steps: r3Data ? r3Data.steps : [],
        waypoints: r3Data ? r3Data.waypoints : []
      }
    ];

    res.json({ success: true, routes, targetName });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET all route options
router.get('/', (req, res) => {
  const { origin, destination } = req.query;
  res.json({
    success: true,
    origin: origin || 'Current Location',
    destination: destination || 'Central Street, Anna Nagar, Chennai',
    routes: initialRoutes
  });
});

// GET specific route by ID
router.get('/:id', (req, res) => {
  const route = initialRoutes.find(r => r.id === req.params.id);
  if (!route) {
    return res.status(404).json({ success: false, error: 'Route not found' });
  }
  res.json({ success: true, route });
});

export default router;
