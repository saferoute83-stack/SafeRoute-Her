// Google Sign-In verification.
//
// The browser uses Google Identity Services to obtain a signed ID token (a JWT)
// and sends it here. We verify it with Google's own tokeninfo endpoint, which
// validates the signature and expiry server-side and returns the decoded claims.
// We then additionally check the audience (our OAuth client id) and issuer, so a
// token minted for some other app can never be used to log in here.
//
// GOOGLE_CLIENT_ID must be set in the server environment. It is NOT a secret
// (the same id is shipped to the browser), but login is refused until it is set
// so that we never accept an unaudienced token.

const TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
const VALID_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

export function googleClientId() {
  return (process.env.GOOGLE_CLIENT_ID || '').trim();
}

export function isGoogleConfigured() {
  return googleClientId().length > 0;
}

// Verify a Google ID token and return normalized profile claims.
// Throws an Error with a user-safe message on any failure.
export async function verifyGoogleIdToken(idToken) {
  const clientId = googleClientId();
  if (!clientId) {
    throw new Error('Google Sign-In is not configured on the server.');
  }
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('A Google credential is required.');
  }

  let payload;
  try {
    const res = await fetch(`${TOKENINFO_URL}?id_token=${encodeURIComponent(idToken)}`);
    if (!res.ok) {
      throw new Error('Google could not verify this sign-in. Please try again.');
    }
    payload = await res.json();
  } catch (err) {
    // Network/parse failure talking to Google.
    throw new Error('Could not reach Google to verify your sign-in. Please try again.');
  }

  // Audience: the token must have been minted for THIS app.
  if (payload.aud !== clientId) {
    throw new Error('This Google sign-in was issued for a different application.');
  }
  // Issuer: must be Google.
  if (!VALID_ISSUERS.has(payload.iss)) {
    throw new Error('Invalid Google sign-in issuer.');
  }
  // Expiry: tokeninfo rejects expired tokens, but double-check defensively.
  const exp = Number(payload.exp || 0);
  if (!exp || exp * 1000 <= Date.now()) {
    throw new Error('Your Google sign-in has expired. Please try again.');
  }
  // Email must be present and verified by Google.
  const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
  if (!payload.email || !emailVerified) {
    throw new Error('Your Google account email is not verified.');
  }

  return {
    email: String(payload.email).toLowerCase().trim(),
    full_name: payload.name || payload.given_name || '',
    google_sub: payload.sub,
    picture: payload.picture || null
  };
}
