// Background-location bridge for the packaged Android app.
//
// The Android build injects mobile/native/native-geo-bridge.js, which exposes
// window.SafeHerBgGeo (an Android foreground service that keeps delivering GPS
// fixes while the screen is locked / app backgrounded, with a persistent
// notification). The website never ships that script, so every function here is
// a safe no-op on the web — we only probe runtime globals, nothing is imported
// into the web bundle.
//
// Honesty: this reports the device's REAL location only, and must be started on
// an explicit user action (live share / navigation) and stopped on end. See
// docs/ANDROID-INTEGRATION-FOR-CODEX.md.

export interface BgLocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number;
  bearing?: number;
  time?: number;
}

interface BgGeoApi {
  isAvailable(): boolean;
  isTracking(): boolean;
  start(opts: {
    reason?: 'share' | 'navigation';
    onLocation?: (loc: BgLocation) => void;
    onError?: (err: unknown) => void;
  }): Promise<boolean>;
  stop(): Promise<void>;
}

function bridge(): BgGeoApi | undefined {
  const w = typeof window !== 'undefined' ? (window as unknown as { SafeHerBgGeo?: BgGeoApi }) : undefined;
  return w ? w.SafeHerBgGeo : undefined;
}

// True only inside the packaged Android app, with the bridge present and usable.
export function bgGeoAvailable(): boolean {
  const b = bridge();
  return !!b && typeof b.isAvailable === 'function' && b.isAvailable();
}

// Start background tracking. Resolves false on web / when unavailable, so the
// caller keeps using the WebView's navigator.geolocation as the only source.
export async function bgGeoStart(opts: {
  reason?: 'share' | 'navigation';
  onLocation?: (loc: BgLocation) => void;
  onError?: (err: unknown) => void;
}): Promise<boolean> {
  const b = bridge();
  if (!bgGeoAvailable() || !b) return false;
  try {
    return await b.start(opts);
  } catch {
    return false;
  }
}

export async function bgGeoStop(): Promise<void> {
  const b = bridge();
  if (!b || typeof b.stop !== 'function') return;
  try {
    await b.stop();
  } catch {
    /* ignore */
  }
}
