// Never replace an absent fix time with "now" or invent an accuracy radius.
export const MAX_FIX_AGE = 30000;
export const MAX_GUIDANCE_ERROR_M = 45;
export const MAX_SHARE_CAPTURE_AGE = 10000;
export function readFix(position: GeolocationPosition, now = Date.now()) {
  const {latitude: lat, longitude: lng, accuracy} = position.coords;
  const timestamp = position.timestamp;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 ||
      !Number.isFinite(timestamp) || timestamp > now + 2000 || now - timestamp >= MAX_FIX_AGE) return null;
  return {lat, lng, timestamp, accuracy: Number.isFinite(accuracy) && accuracy > 0 ? Math.ceil(accuracy) : undefined};
}

// Overview maps can display an approximate location. Do not send it to contacts.
export function shareFix(position: GeolocationPosition, now = Date.now()) {
  const fix = readFix(position, now);
  if (!fix?.accuracy || fix.accuracy > MAX_GUIDANCE_ERROR_M ||
      now - fix.timestamp >= MAX_SHARE_CAPTURE_AGE) return null;
  return fix;
}
