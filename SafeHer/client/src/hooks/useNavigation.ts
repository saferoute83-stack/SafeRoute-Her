import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Origin } from '../useDeviceLocation';
import type { RouteOption, RouteResult, TravelMode } from '../types';
import { api } from '../services/api';
import { MAX_GUIDANCE_ERROR_M } from '../services/gps';
import { computeNavState, formatDistance } from '../services/navEngine';

interface NavigationInput {
  route: RouteOption;
  mode: TravelMode;
  destination?: { name: string; coords: [number, number] };
  origin: Origin | null;
  locationNotice: string;
  onReroute: (result: RouteResult) => void;
}

// Use the app's existing GPS watch. Reverse geocoding and screen changes are
// not new fixes. A typed origin or a stale GPS marker must never advance a trip.
export function useNavigation({route, mode, destination, origin, locationNotice, onReroute}: NavigationInput) {
  const [expired, setExpired] = useState<number>();
  const [reroute, setReroute] = useState<'idle' | 'loading' | 'failed'>('idle');
  const pending = useRef<AbortController | null>(null);
  const last = useRef({timestamp: 0, misses: 0});
  const [finished, setFinished] = useState<RouteOption>();
  const time = origin?.timestamp ?? 0;
  useEffect(() => {
    if (!time) return;
    const timer = window.setTimeout(() => setExpired(time), Math.max(0, time + 30000 - Date.now()));
    return () => clearTimeout(timer);
  }, [time]);

  const problem = locationNotice || (origin?.source !== 'device' ? 'Preview from selected start' :
    !time || expired === time || Date.now() - time > 30000 ? 'Waiting for a fresh GPS fix' :
    !origin.accuracy || origin.accuracy > MAX_GUIDANCE_ERROR_M ? 'GPS accuracy is too low for guidance' : '');
  const path = useMemo(() => ({
    coordinates: route.coordinates, distanceKm: route.distance_km, durationMin: route.duration_min,
    steps: (route.steps ?? []).map(step => ({ ...step, distanceM: step.distance_m }))
  }), [route]);
  const state = useMemo(() => !problem && origin ? computeNavState(path, origin.coords, {
    requestedDestination: destination?.coords,
    arriveThresholdM: Math.min(30, Math.max(1, 60 - origin.accuracy!))
  }) : null, [path, problem, origin?.coords, origin?.accuracy, destination?.coords]);
  const arrived = finished === route || !!state?.arrived;
  const offRoute = !arrived && !!state?.offRoute;

  const cancel = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
  }, []);
  useEffect(() => {
    last.current = { timestamp: time - 1, misses: 0 };
    setReroute('idle');
    return cancel;
  }, [route, cancel]);

  const recalculate = useCallback(async () => {
    if (!destination || !origin || !offRoute || pending.current || !origin.timestamp ||
        Date.now() - origin.timestamp >= 30000) return;
    if (!navigator.onLine) { setReroute('failed'); return; }
    const controller = new AbortController();
    pending.current = controller;
    setReroute('loading');
    const timeout = window.setTimeout(() => controller.abort(), 25000);
    const result = await api.calculateRoutes(origin.coords, destination.coords, destination.name, mode, controller.signal);
    clearTimeout(timeout);
    if (pending.current !== controller) return;
    pending.current = null;
    if (!result.routes.length || controller.signal.aborted) { setReroute('failed'); return; }
    setReroute('idle');
    onReroute(result);
  }, [destination, origin, offRoute, mode, onReroute]);

  // Recover one confirmed deviation on reconnect. Never restart a cancelled
  // trip or replay a share, and ignore another online event while in flight.
  // Install before paint. A reconnect immediately after the failure notice
  // appears must see the new state, even before passive effects run.
  useLayoutEffect(() => {
    if (!offRoute) return;
    const reconnect = () => {
      if (reroute === 'failed' && last.current.misses >= 3) void recalculate();
    };
    const offline = () => {
      if (pending.current) { cancel(); setReroute('failed'); }
    };
    window.addEventListener('online',reconnect);
    window.addEventListener('offline',offline);
    return () => {
      window.removeEventListener('online',reconnect);
      window.removeEventListener('offline',offline);
    };
  }, [offRoute,reroute,recalculate,cancel]);

  useEffect(() => {
    if (state?.arrived) setFinished(route);
    if (!offRoute) {
      last.current = { timestamp: time, misses: 0 };
      cancel();
      setReroute('idle');
    } else if (last.current.timestamp < time) {
      // Mobile browsers can combine multiple GPS callbacks into one render.
      // Count each distinct fix once, never a re-render or an address lookup.
      const before = last.current.misses;
      for (const fix of origin?.previousFixes ?? []) {
        if (fix.timestamp <= last.current.timestamp) continue;
        const accurate = fix.accuracy && fix.accuracy <= MAX_GUIDANCE_ERROR_M && Date.now() - fix.timestamp < 30000;
        last.current.misses = accurate && computeNavState(path, fix.coords).offRoute
          ? last.current.misses + 1 : 0;
      }
      last.current.timestamp = time;
      last.current.misses++;
      if (before < 3 && last.current.misses >= 3) void recalculate();
    }
  }, [time, state, route, origin, path, offRoute, cancel, recalculate]);

  // An OSRM step describes the road entered at its START. The distance to the
  // next maneuver belongs to the following turn, never to the previous one.
  const live = !arrived && !offRoute ? state : null;
  const current = live?.stepIndex ?? 0;
  const hasLengths = path.steps.slice(0, -1).every(s => s.distanceM != null);
  const upcoming = live && hasLengths && current >= 0 && current + 1 < path.steps.length &&
    live.distanceToNextManeuverM <= 120 && !/^arriv/i.test(path.steps[current + 1].text);
  const stepIndex = !hasLengths || current < 0 ? 0 : current + (upcoming ? 1 : 0);
  const turnDistance = upcoming ? formatDistance(live!.distanceToNextManeuverM) : '';
  const mappedEndOnly = !arrived && !!state?.mappedEndOnly;
  const notice = mappedEndOnly ? 'Mapped route ends here. Check the destination pin for the remaining distance.' : arrived ? 'You have arrived at your destination.' : problem || (offRoute ?
    (reroute === 'loading' ? 'Off route. Recalculating…' : reroute === 'failed' ?
      'Couldn’t recalculate the route.' : 'Off route. Checking your position…') : '');
  return { live, arrived, mappedEndOnly, offRoute, stepIndex, turnDistance, notice, problem,
    recalculating: offRoute && reroute === 'loading',
    canRetry: offRoute && reroute === 'failed', recalculate, hasLengths };
}
