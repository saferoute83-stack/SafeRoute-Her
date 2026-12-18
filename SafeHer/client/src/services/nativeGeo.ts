// Native geolocation permission primer for the packaged app.
//
// In the Android app the UI runs in a WebView and uses the browser's
// navigator.geolocation. That only works if the app holds the Android location
// permission, so @capacitor/geolocation is installed in the mobile project and
// we ask for the permission once at startup. After it's granted, every existing
// navigator.geolocation call (live location, SOS) works.
//
// On the website window.Capacitor is absent, so this is a no-op and nothing is
// imported into the web bundle as a dependency — we only probe runtime globals.

export async function primeNativeGeolocation(): Promise<void> {
  try {
    const cap = typeof window !== 'undefined' ? (window as any).Capacitor : undefined;
    if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return;
    const geo = cap?.Plugins?.Geolocation;
    if (!geo || typeof geo.requestPermissions !== 'function') return;
    await geo.requestPermissions();
  } catch {
    // Never block startup on this — if the prompt is dismissed or the plugin
    // isn't ready, the WebView still prompts on first location use.
  }
}
