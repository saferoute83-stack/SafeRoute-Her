// Native Google Sign-In bridge for the packaged Android app.
//
// Google blocks its OAuth / Identity Services sign-in inside embedded WebViews,
// so the GSI button in AuthScreen cannot be used in the packaged app. The Android
// build injects mobile/native/native-google-auth-bridge.js, which exposes
// window.SafeHerGoogleAuth (native Google Sign-In via the device account). The
// website never ships that script, so every function here is a no-op on the web
// (same runtime-probe pattern as nativeSms.ts / nativeNotify.ts); the web keeps
// using Google Identity Services.
//
// The native sign-in requests the ID token with the server's WEB client id as the
// serverClientId, so the token's audience matches GOOGLE_CLIENT_ID on the server
// and POST /api/auth/google accepts it unchanged — no backend change.

export interface NativeGoogleResult {
  idToken: string;
  email: string;
  name: string;
}

interface GoogleAuthApi {
  isAvailable(): boolean;
  signIn(clientId: string): Promise<NativeGoogleResult | null>;
  signOut(): Promise<void>;
}

function bridge(): GoogleAuthApi | undefined {
  const w = typeof window !== 'undefined'
    ? (window as unknown as { SafeHerGoogleAuth?: GoogleAuthApi })
    : undefined;
  return w ? w.SafeHerGoogleAuth : undefined;
}

export function nativeGoogleAvailable(): boolean {
  const b = bridge();
  return !!b && typeof b.isAvailable === 'function' && b.isAvailable();
}

// Run the native Google sign-in and return the ID token + profile, or null if the
// user cancelled / it is unavailable. No-op (null) on web.
export async function nativeGoogleSignIn(clientId: string): Promise<NativeGoogleResult | null> {
  const b = bridge();
  if (!b || !nativeGoogleAvailable() || !clientId) return null;
  return b.signIn(clientId);
}

// Clear the native Google session so the next sign-in re-prompts for an account.
// No-op on web.
export async function nativeGoogleSignOut(): Promise<void> {
  const b = bridge();
  if (!b || !nativeGoogleAvailable()) return;
  try { await b.signOut(); } catch { /* ignore */ }
}
