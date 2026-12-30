import { MAX_FIX_AGE, readFix } from './services/gps';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './services/api';

export type Point = [number, number];
type Fix = { coords: Point; timestamp: number; accuracy?: number };
export type Origin = {
  // At most two previous fixes, kept only in memory to detect batched updates.
  previousFixes?: Fix[];
  coords: Point;
  source: 'device' | 'manual';
  address?: string;
  accuracy?: number;
  timestamp?: number;
};

export const coordinates = ([lat, lng]: Point) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

// The overview is only a viewport. It must never be used as a person's location.
export const OVERVIEW_CENTER: Point = [21, 79];

export function useDeviceLocation(enabled: boolean, autoLocate: boolean) {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [notice, setNotice] = useState('');
  const [locating, setLocating] = useState(false);
  const generation = useRef(0);
  const requesting = useRef(false);
  const hadConsent = useRef(false);
  const resumePending = useRef(false);
  // A position from before suspension is unsafe for a new arrival decision
  // even if the browser considers that cached fix younger than 30 seconds.
  const suspendedAt = useRef(0);
  const watch = useRef<number | null>(null);

  const stop = useCallback(() => {
    generation.current++;
    requesting.current = false;
    if (watch.current !== null) navigator.geolocation?.clearWatch(watch.current);
    watch.current = null;
  }, []);

  const selectOrigin = useCallback((lat: number, lng: number, address?: string) => {
    stop();
    suspendedAt.current = 0;
    setOrigin({ coords: [lat, lng], source: 'manual', address });
    setNotice('');
    setLocating(false);
  }, [stop]);

  const locate = useCallback(() => {
    stop();
    resumePending.current = document.hidden;
    if (resumePending.current) return;
    const request = generation.current;
    requesting.current = true;
    const geo = navigator.geolocation;
    setLocating(true);
    const after = suspendedAt.current;
    setNotice(after ? 'Waiting for a fresh GPS fix.' : '');
    const fresh = (position: GeolocationPosition) =>
      position.timestamp < after ? null : readFix(position);
    const fail = (code?: number) => {
      if (generation.current !== request) return;
      if (code === 1) hadConsent.current = false;
      stop();
      setLocating(false);
      setOrigin(prev => prev?.source === 'manual' ? prev : null);
      setNotice(code === 1
        ? 'Location blocked. Allow location in your browser’s site settings, then try again.'
        : code === 3
          ? 'Location timed out. Try again.'
          : 'Location unavailable. Turn on location services for your browser and device.');
    };
    if (!geo) { fail(); return; }

    let recent: Fix[] = [];
    const apply = (position: GeolocationPosition) => {
      if (generation.current !== request) return;
      const result = fresh(position);
      if (!result) {
        if (recent.length) return;
        setLocating(false);
        setOrigin(prev => prev?.source === 'manual' ? prev : null);
        setNotice('No fresh GPS fix. Try again or choose a point on the map.');
        return;
      }
      const {lat,lng,accuracy:metres,timestamp:positionTime} = result;
      if (recent.length && recent[recent.length - 1].timestamp >= positionTime) return;
      setLocating(false);
      setNotice('');
      suspendedAt.current = 0;
      const fix: Fix = { coords: [lat, lng], accuracy: metres, timestamp: positionTime };
      const previousFixes = recent;
      setOrigin(prev => ({ ...fix, source: 'device', previousFixes,
        address:prev?.source === 'device' && prev.coords[0].toFixed(4) === lat.toFixed(4) &&
          prev.coords[1].toFixed(4) === lng.toFixed(4) ? prev.address : undefined }));
      recent = [...recent.slice(-1), fix];
    };

    // Some laptops can only provide a network-based fix. Retry without high
    // accuracy on timeouts and unavailable fixes, never on permission denial.
    const requestFix = (precise: boolean) => {
      geo.getCurrentPosition(position => {
        if (generation.current !== request) return;
        if (precise && !fresh(position)) return requestFix(false);
        requesting.current = false;
        hadConsent.current = true;
        if (document.hidden) { resumePending.current = true; return; }
        apply(position);
        if (typeof geo.watchPosition !== 'function') return;
        watch.current = geo.watchPosition(apply, err => {
          if (generation.current !== request) return;
          if (err.code === 1) fail(1);
          else {
            recent = [];
            setOrigin(prev => prev?.source === 'manual' ? prev : null);
            setNotice('Location updates paused. Check GPS and try again.');
          }
        }, { enableHighAccuracy: true, maximumAge: 5000 });
      }, err => {
        if (generation.current !== request) return;
        if (precise && err.code !== 1) requestFix(false);
        else fail(err.code);
      }, { enableHighAccuracy: precise, maximumAge: precise ? 5000 : 0, timeout: precise ? 6000 : 5000 });
    };
    requestFix(true);
  }, [stop]);

  useEffect(() => {
    resumePending.current = false;
    if (enabled && autoLocate) {
      // Suppress the discarded mount under React StrictMode.
      const timer = window.setTimeout(locate,0);
      return () => { window.clearTimeout(timer); stop(); };
    }
    if (!enabled) {
      hadConsent.current = false;
      suspendedAt.current = 0;
      setOrigin(null);
      setNotice('');
      setLocating(false);
    }
    return stop;
  }, [enabled, autoLocate, locate, stop]);

  // A watch may go silent after sleep or a permission change. Drop the old
  // point from routing and Nearby. Only refresh a visible page with consent.
  const timestamp = origin?.timestamp;
  const latestTime = useRef(timestamp);
  latestTime.current = timestamp;
  useEffect(() => {
    if (!enabled || !timestamp) return;
    const expire = () => {
      if (latestTime.current !== timestamp || Date.now() - timestamp < MAX_FIX_AGE) return;
      if (!document.hidden) locate();
      else setNotice('Waiting for a fresh GPS fix.');
      setOrigin(prev => prev?.timestamp === timestamp ? null : prev);
    };
    const timer = window.setTimeout(expire, Math.max(1, timestamp + MAX_FIX_AGE - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [enabled, timestamp, locate]);

  useEffect(() => {
    if (!enabled || !autoLocate) return;
    let active = true;
    let permission: PermissionStatus | undefined;
    const changed = () => {
      if (!active) return;
      if (permission?.state === 'granted') {
        if (watch.current === null && !requesting.current && !document.hidden) locate();
      } else {
        hadConsent.current = false;
        resumePending.current = false;
        stop();
        setOrigin(prev => prev?.source === 'manual' ? prev : null);
        setLocating(false);
        setNotice('Location blocked. Allow location in your browser’s site settings, then try again.');
      }
    };
    const resume = () => {
      // Pause the foreground map watch while hidden. A deliberately active
      // SOS session owns a separate watch and remains untouched.
      if (document.hidden) {
        if (watch.current !== null || requesting.current) {
          suspendedAt.current = Date.now();
          setNotice('Waiting for a fresh GPS fix.');
        }
        if (requesting.current) resumePending.current = true;
        if (watch.current !== null || requesting.current) stop();
        return;
      }
      // Some WebKit versions do not implement the geolocation permission
      // query. Only resume after an actual fix or an explicit grant.
      const granted = permission ? permission.state === 'granted' : hadConsent.current;
      if ((granted || resumePending.current) && !requesting.current && (watch.current === null ||
          !latestTime.current || Date.now() - latestTime.current >= MAX_FIX_AGE)) locate();
    };
    void navigator.permissions?.query({name:'geolocation'}).then(status => {
      if (active) { permission = status; permission.addEventListener('change',changed); }
    }).catch(()=>{ /* explicit Locate me remains available */ });
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('pageshow',resume);
    return () => {
      active = false;
      permission?.removeEventListener('change',changed);
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('pageshow',resume);
    };
  }, [enabled, autoLocate, locate, stop]);

  // Labels may arrive after a new GPS fix or a pin drag. Only apply the label
  // to the matching point, and avoid repeated requests for minor GPS jitter.
  const lat = origin?.coords[0].toFixed(4);
  const lng = origin?.coords[1].toFixed(4);
  const [onlineAttempt,retryAddress] = useState(0);
  useEffect(() => {
    const retry = () => retryAddress(n => n+1);
    const restore = (event:PageTransitionEvent) => { if (event.persisted) retry(); };
    window.addEventListener('online',retry);
    window.addEventListener('pageshow',restore);
    return () => {
      window.removeEventListener('online',retry);
      window.removeEventListener('pageshow',restore);
    };
  }, []);
  const needsAddress = !!origin && !origin.address;
  useEffect(() => {
    if (!needsAddress || !navigator.onLine) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const place = await api.reverseGeocode(Number(lat), Number(lng), controller.signal);
      if (controller.signal.aborted || !place) return;
      const address = [...new Set([place.area, place.city].filter(Boolean))].join(', ') || place.address;
      if (address) setOrigin(prev => prev && !prev.address && prev.coords[0].toFixed(4) === lat &&
        prev.coords[1].toFixed(4) === lng ? { ...prev, address } : prev);
    }, 450);
    const cancel = () => { clearTimeout(timer); controller.abort(); };
    window.addEventListener('pagehide',cancel);
    window.addEventListener('offline',cancel);
    return () => {
      window.removeEventListener('pagehide',cancel);
      window.removeEventListener('offline',cancel);
      cancel();
    };
  }, [lat, lng, needsAddress, onlineAttempt]);

  return { origin, notice, locating, locate, selectOrigin };
}
