// Verify Google Identity Services credentials locally. Fetch only Google's
// public signing keys. No user credential or address belongs in a URL.
const keyUrl = new URL('https://www.googleapis.com/oauth2/v3/certs');
const issuers = ['accounts.google.com', 'https://accounts.google.com'];
let keys;

export function googleClientId() {
  return (process.env.GOOGLE_CLIENT_ID || '').trim();
}

export function isGoogleConfigured() {
  return googleClientId().length > 0;
}

export async function verifyGoogleIdToken(idToken) {
  const clientId = googleClientId();
  if (!clientId) throw Error('Google Sign-In is not configured on the server.');
  if (typeof idToken !== 'string' || !idToken || idToken.length > 16384) {
    throw Error('A Google credential is required.');
  }

  const {createRemoteJWKSet, jwtVerify} = await import('jose');
  // Reuse the resolver across sign-ins. It coalesces concurrent downloads,
  // bounds network waits and refreshes unknown key IDs after a cooldown.
  keys ??= createRemoteJWKSet(keyUrl, {timeoutDuration:5000, cooldownDuration:30000, cacheMaxAge:600000});
  let payload;
  try {
    ({payload} = await jwtVerify(idToken, keys, {
      algorithms:['RS256'], issuer:issuers, audience:clientId,
      requiredClaims:['sub','exp','iat','email','email_verified']
    }));
  } catch (error) {
    if (error.claim === 'aud') throw Error('This Google sign-in was issued for a different application.');
    if (error.code === 'ERR_JWT_EXPIRED') throw Error('Your Google sign-in has expired. Please try again.');
    if (error.code === 'ERR_JWKS_TIMEOUT' || error.code === 'ERR_JOSE_GENERIC' || error instanceof TypeError) {
      throw Object.assign(Error('Google verification is temporarily unavailable. Please try again.'), {code:'GOOGLE_UNAVAILABLE'});
    }
    throw Error('Google could not verify this sign-in. Please try again.');
  }
  if (payload.aud !== clientId || typeof payload.sub !== 'string' || !payload.sub.trim() ||
      payload.sub.length > 255 || payload.iat > Date.now()/1000 + 60) {
    throw Error('Invalid Google identity.');
  }
  if (typeof payload.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email.trim()) ||
      ![true,'true'].includes(payload.email_verified)) {
    throw Error('Your Google account email is not verified.');
  }
  return {
    email:payload.email.trim().toLowerCase(),
    full_name:[payload.name,payload.given_name].find(s=>typeof s==='string')?.trim().slice(0,120) || '',
    google_sub:payload.sub,
    picture:typeof payload.picture === 'string' ? payload.picture : null
  };
}
