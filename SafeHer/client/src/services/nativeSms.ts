// Native SMS bridge for the packaged Android app only.
//
// The Android build is the same React bundle running inside a Capacitor
// WebView. When the `cordova-sms-plugin` is present there, we can send an SMS
// directly from the user's SIM with NO compose screen and NO Send tap — which
// is what the one-tap SOS needs on a phone.
//
// On the website none of these globals exist, so `isSmsAvailable()` is false and
// callers fall back to the one-tap WhatsApp flow. Nothing here is imported as a
// build dependency of the web app; we only probe runtime globals, so the web
// bundle is completely unaffected.

type CordovaSms = {
  send: (
    phone: string,
    message: string,
    options: unknown,
    success: () => void,
    error: (e: unknown) => void,
  ) => void;
};

function capacitor(): any {
  return typeof window !== 'undefined' ? (window as any).Capacitor : undefined;
}

// True only inside the packaged Android app (a Capacitor native WebView).
export function isNativeAndroid(): boolean {
  const c = capacitor();
  try {
    return !!(
      c &&
      typeof c.isNativePlatform === 'function' &&
      c.isNativePlatform() &&
      typeof c.getPlatform === 'function' &&
      c.getPlatform() === 'android'
    );
  } catch {
    return false;
  }
}

function smsPlugin(): CordovaSms | undefined {
  const s = typeof window !== 'undefined' ? (window as any).sms : undefined;
  return s && typeof s.send === 'function' ? (s as CordovaSms) : undefined;
}

// Can we send an SMS with no user interaction? Only in the Android app, and only
// when the SMS plugin actually loaded.
export function isSmsAvailable(): boolean {
  return isNativeAndroid() && !!smsPlugin();
}

// Send one SMS directly. `android.intent: ''` tells the plugin to hand the
// message straight to the carrier instead of opening the SMS composer, so no tap
// is needed. Rejects on any failure — including the first-time case where the
// user denies the SEND_SMS permission the plugin requests.
export function sendSmsDirect(phone: string, message: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const sms = smsPlugin();
    if (!sms) {
      reject(new Error('SMS is not available on this device.'));
      return;
    }
    const options = { replaceLineBreaks: true, android: { intent: '' } };
    try {
      sms.send(
        phone,
        message,
        options,
        () => resolve(),
        (e) => reject(new Error(typeof e === 'string' ? e : 'The text could not be sent.')),
      );
    } catch (e: any) {
      reject(new Error(e?.message || 'The text could not be sent.'));
    }
  });
}
