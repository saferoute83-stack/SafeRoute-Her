// Shared HTTP helpers for the OSM service clients.
//
// OSM's free services require an identifying User-Agent and ask clients to be
// polite (cache, low rate). Set OSM_USER_AGENT to a real contact in production.

export const USER_AGENT = (process.env.OSM_USER_AGENT || '').trim() ||
  'SafeHerRoute/1.0 (https://safeher-route.onrender.com)';

// fetch JSON with a timeout and our User-Agent. Throws on non-2xx or timeout.
export async function fetchJson(url, { timeoutMs = 8000, headers = {}, ...opts } = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json', ...headers },
    ...opts
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
