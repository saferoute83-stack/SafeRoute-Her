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
  const watch = useRef<number | null>(null);

  const stop = useCallback(() => {
    generation.current++;
    if (watch.current !== null) navigator.geolocation?.clearWatch(watch.current);
    watch.current = null;
  }, []);

  const selectOrigin = useCallback((lat: number, lng: number, address?: string) => {
    stop();
    setOrigin({ coords: [lat, lng], source: 'manual', address });
    setNotice('');
    setLocating(false);
  }, [stop]);

  const locate = useCallback(() => {
    stop();
    const request = generation.current;
    const geo = navigator.geolocation;
    setLocating(true);
    setNotice('');
    const fail = (code?: number) => {
      if (generation.current !== request) return;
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
    const apply = ({ coords, timestamp }: GeolocationPosition) => {
      const positionTime = timestamp || Date.now();
      if (generation.current !== request) return;
      const { latitude: lat, longitude: lng, accuracy } = coords;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        setLocating(false);
        setNotice('GPS returned an invalid position. Try again or choose a point on the map.');
        return;
      }
      setLocating(false);
      setNotice('');
      const metres = Number.isFinite(accuracy) ? Math.ceil(accuracy) : undefined;
      const fix: Fix = { coords: [lat, lng], accuracy: metres, timestamp: positionTime };
      if (recent.length && recent[recent.length - 1].timestamp >= positionTime) return;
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
        apply(position);
        watch.current = geo.watchPosition(apply, err => {
          if (generation.current !== request) return;
          if (err.code === 1) fail(1);
          else { recent = []; setNotice('Location updates paused. Showing your last device location.'); }
        }, { enableHighAccuracy: precise, maximumAge: 5000 });
      }, err => {
        if (generation.current !== request) return;
        if (precise && err.code !== 1) requestFix(false);
        else fail(err.code);
      }, { enableHighAccuracy: precise, maximumAge: 10000, timeout: precise ? 6000 : 5000 });
    };
    requestFix(true);
  }, [stop]);

  useEffect(() => {
    if (enabled) { if (autoLocate) locate(); }
    else {
      setOrigin(null);
      setNotice('');
      setLocating(false);
    }
    return stop;
  }, [enabled, autoLocate, locate, stop]);

  // Labels may arrive after a new GPS fix or a pin drag. Only apply the label
  // to the matching point, and avoid repeated requests for minor GPS jitter.
  const lat = origin?.coords[0].toFixed(4);
  const lng = origin?.coords[1].toFixed(4);
  const needsAddress = !!origin && !origin.address;
  useEffect(() => {
    if (!needsAddress) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const place = await api.reverseGeocode(Number(lat), Number(lng));
      if (cancelled || !place) return;
      const address = [...new Set([place.area, place.city].filter(Boolean))].join(', ') || place.address;
      if (address) setOrigin(prev => prev && !prev.address && prev.coords[0].toFixed(4) === lat &&
        prev.coords[1].toFixed(4) === lng ? { ...prev, address } : prev);
    }, 450);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [lat, lng, needsAddress]);

  return { origin, notice, locating, locate, selectOrigin };
}
