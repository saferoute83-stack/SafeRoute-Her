import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeNavState,
  formatDistance,
  type LatLng,
  type NavRoute,
  type NavState,
  type NavOptions
} from '../services/navEngine';

// Live turn-by-turn navigation hook.
//
// It owns the NAVIGATION LOGIC only (GPS watch → engine → announcements,
// off-route recalculation, arrival). It renders nothing: a screen reads
// `state`/`status` and draws them however the finalized UI wants. This keeps
// the feature out of shared visual components.
//
// Honesty: distances and ETA come from computeNavState (real geometry + real
// OSRM duration). The hook never invents a position; if GPS is denied or
// unavailable it reports that plainly and stops.

export type NavStatus =
  | 'idle'          // not navigating
  | 'acquiring'     // waiting for the first GPS fix
  | 'navigating'    // live
  | 'denied'        // user blocked location permission
  | 'unavailable'   // GPS/position unavailable
  | 'arrived';      // reached the destination

export interface UseNavigationArgs {
  route: NavRoute | null;
  enabled: boolean;
  voice?: boolean;                         // speak directions aloud (default true)
  options?: NavOptions;                    // off-route / arrival thresholds
  recalcAfterOffRouteFixes?: number;       // consecutive off-route fixes before recalculating (default 3)
  onRecalculate?: (from: LatLng) => void;  // called when the user has clearly left the route
  onArrive?: () => void;                   // called once when the destination is reached
}

export interface UseNavigationResult {
  state: NavState | null;
  status: NavStatus;
  notice: string;        // human-readable status/error for the UI
  voiceReady: boolean;   // speech synthesis is usable
  recalcCount: number;   // how many times a recalculation was requested
  stop: () => void;      // explicitly end navigation (also clears the GPS watch)
}

const APPROACH_CUE_M = 120; // announce the upcoming turn within this distance

export function useNavigation({
  route,
  enabled,
  voice = true,
  options,
  recalcAfterOffRouteFixes = 3,
  onRecalculate,
  onArrive
}: UseNavigationArgs): UseNavigationResult {
  const [state, setState] = useState<NavState | null>(null);
  const [status, setStatus] = useState<NavStatus>('idle');
  const [notice, setNotice] = useState('');
  const [recalcCount, setRecalcCount] = useState(0);

  const watchId = useRef<number | null>(null);
  const offRouteStreak = useRef(0);
  const spokenStep = useRef<number>(-1);      // last step index we announced
  const approachSpoken = useRef<boolean>(false); // approach cue said for current step
  const arrivedOnce = useRef(false);

  const voiceReady = typeof window !== 'undefined'
    && typeof window.SpeechSynthesisUtterance === 'function'
    && !!window.speechSynthesis;

  const speak = useCallback((text: string) => {
    if (!voice || !voiceReady || !text) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch { /* speech unavailable — the on-screen instruction still shows */ }
  }, [voice, voiceReady]);

  const stop = useCallback(() => {
    if (watchId.current !== null) {
      navigator.geolocation?.clearWatch(watchId.current);
      watchId.current = null;
    }
    try { window.speechSynthesis?.cancel(); } catch { /* no-op */ }
    setStatus((s) => (s === 'arrived' ? s : 'idle'));
  }, []);

  useEffect(() => {
    if (!enabled || !route || route.coordinates.length === 0) {
      stop();
      setState(null);
      setStatus('idle');
      return;
    }
    // Reset per-journey announcement/recalc state.
    offRouteStreak.current = 0;
    spokenStep.current = -1;
    approachSpoken.current = false;
    arrivedOnce.current = false;

    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    if (!geo) {
      setStatus('unavailable');
      setNotice('Location is not available on this device.');
      return;
    }

    setStatus('acquiring');
    setNotice('Finding your location…');

    const onFix = (pos: GeolocationPosition) => {
      const here: LatLng = [pos.coords.latitude, pos.coords.longitude];
      const next = computeNavState(route, here, options);
      setState(next);

      if (next.arrived) {
        if (!arrivedOnce.current) {
          arrivedOnce.current = true;
          setStatus('arrived');
          setNotice('You have arrived at your destination.');
          speak('You have arrived at your destination.');
          if (watchId.current !== null) { geo.clearWatch(watchId.current); watchId.current = null; }
          onArrive?.();
        }
        return;
      }

      setStatus('navigating');
      setNotice('');

      // --- Off-route detection + automatic recalculation -------------------
      if (next.offRoute) {
        offRouteStreak.current += 1;
        if (offRouteStreak.current === recalcAfterOffRouteFixes) {
          speak('Recalculating route.');
          setRecalcCount((c) => c + 1);
          onRecalculate?.(here);
        }
      } else {
        offRouteStreak.current = 0;
      }

      // --- Automatic voice guidance ----------------------------------------
      // Announce each new maneuver once, then an "approaching" cue as the turn
      // nears. Both derive from real distances, never a timer.
      if (next.stepIndex !== spokenStep.current && next.stepIndex >= 0) {
        spokenStep.current = next.stepIndex;
        approachSpoken.current = false;
        if (!next.offRoute) speak(next.nextInstruction);
      } else if (
        !approachSpoken.current &&
        next.distanceToNextManeuverM > 0 &&
        next.distanceToNextManeuverM <= APPROACH_CUE_M &&
        !next.offRoute
      ) {
        approachSpoken.current = true;
        speak(`In ${formatDistance(next.distanceToNextManeuverM)}, ${next.nextInstruction}`);
      }
    };

    const onError = (err: GeolocationPositionError) => {
      if (err.code === 1) { setStatus('denied'); setNotice('Location blocked. Allow location access to navigate.'); }
      else if (err.code === 3) { setNotice('Still finding your location…'); } // timeout — keep trying
      else { setStatus('unavailable'); setNotice('Location unavailable. Check your GPS and try again.'); }
    };

    watchId.current = geo.watchPosition(onFix, onError, {
      enableHighAccuracy: true,
      maximumAge: 2000,
      timeout: 15000
    });

    return () => {
      if (watchId.current !== null) { geo.clearWatch(watchId.current); watchId.current = null; }
      try { window.speechSynthesis?.cancel(); } catch { /* no-op */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, route, recalcAfterOffRouteFixes]);

  return { state, status, notice, voiceReady, recalcCount, stop };
}
