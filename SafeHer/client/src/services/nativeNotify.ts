// Local-notification bridge for the packaged Android app.
//
// The Android build injects mobile/native/native-notify-bridge.js, which exposes
// window.SafeHerNotify (OS notifications that appear even when the app is
// backgrounded / screen locked). The website never ships that script, so every
// function here is a no-op on the web — we only probe runtime globals, nothing is
// imported into the web bundle (same pattern as nativeSms.ts / nativeBgGeo.ts).
//
// These are LOCAL, on-device notifications from the user's own journey (arrival,
// check-in reminders). No server, no push — nothing is sent anywhere.

interface NotifyApi {
  isAvailable(): boolean;
  ensurePermission(): Promise<boolean>;
  notifyNow(opts: { id: number; title: string; body: string }): Promise<boolean>;
  scheduleAt(opts: { id: number; title: string; body: string; atMs: number }): Promise<boolean>;
  cancel(ids: number[]): Promise<void>;
}

// Stable id ranges so cancel() can target our own notifications precisely.
export const NOTIFY_IDS = {
  arrival: 7000,
  checkInBase: 7100, // check-ins use 7100..7100+N
};

function bridge(): NotifyApi | undefined {
  const w = typeof window !== 'undefined' ? (window as unknown as { SafeHerNotify?: NotifyApi }) : undefined;
  return w ? w.SafeHerNotify : undefined;
}

export function notifyAvailable(): boolean {
  const b = bridge();
  return !!b && typeof b.isAvailable === 'function' && b.isAvailable();
}

// Ask for the notification permission (Android 13+). No-op / false on web.
export async function primeNotifications(): Promise<void> {
  const b = bridge();
  if (!b || !notifyAvailable()) return;
  try { await b.ensurePermission(); } catch { /* ignore */ }
}

export async function notifyArrival(destination?: string): Promise<void> {
  const b = bridge();
  if (!b || !notifyAvailable()) return;
  const body = destination ? `You've reached ${destination}. Live sharing has stopped.` : 'You have arrived. Live sharing has stopped.';
  try { await b.notifyNow({ id: NOTIFY_IDS.arrival, title: 'SafeHer Route — arrived', body }); } catch { /* ignore */ }
}

// Schedule the next few journey check-in reminders at the OS level so they fire
// even when the app is backgrounded. Call again (after cancelCheckIns) to reset
// the timer when the traveller checks in. No-op on web.
export async function scheduleCheckIns(fromMs: number, intervalMin: number, count = 6): Promise<void> {
  const b = bridge();
  if (!b || !notifyAvailable()) return;
  const stepMs = Math.max(1, intervalMin) * 60000;
  for (let k = 1; k <= count; k++) {
    const atMs = fromMs + k * stepMs;
    if (atMs <= Date.now()) continue;
    try {
      await b.scheduleAt({
        id: NOTIFY_IDS.checkInBase + k,
        title: 'SafeHer Route — check in',
        body: 'Time to check in on your journey. Open SafeHer to confirm you are OK.',
        atMs,
      });
    } catch { /* ignore */ }
  }
}

export async function cancelCheckIns(count = 6): Promise<void> {
  const b = bridge();
  if (!b || !notifyAvailable()) return;
  const ids: number[] = [];
  for (let k = 1; k <= count; k++) ids.push(NOTIFY_IDS.checkInBase + k);
  try { await b.cancel(ids); } catch { /* ignore */ }
}
