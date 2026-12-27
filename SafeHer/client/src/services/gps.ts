// Never replace an absent fix time with "now" or invent an accuracy radius.
export const MAX_FIX_AGE = 30000;
export function readFix(position: GeolocationPosition, now = Date.now()) {
  const {latitude: lat, longitude: lng, accuracy} = position.coords;
  const timestamp = position.timestamp;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 ||
      !Number.isFinite(timestamp) || timestamp > now + 2000 || now - timestamp >= MAX_FIX_AGE) return null;
  return {lat, lng, timestamp, accuracy: Number.isFinite(accuracy) && accuracy > 0 ? Math.ceil(accuracy) : undefined};
}
