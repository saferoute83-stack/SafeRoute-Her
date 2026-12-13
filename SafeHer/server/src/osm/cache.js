// Tiny in-memory TTL cache with a bounded size. Used to avoid hammering the
// free OSM services (OSRM / Nominatim / Overpass), which are rate-limited and
// ask clients to cache. Not a persistence layer — it resets on restart.

export class TtlCache {
  constructor({ ttlMs = 60 * 60 * 1000, max = 500 } = {}) {
    this.ttlMs = ttlMs;
    this.max = max;
    this.map = new Map(); // key -> { value, expires }
  }

  get(key) {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires <= Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    // Refresh LRU order.
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.value;
  }

  set(key, value, ttlMs = this.ttlMs) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, { value, expires: Date.now() + ttlMs });
    // Evict oldest entries past the cap.
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      this.map.delete(oldest);
    }
  }

  // Resolve from cache, or call loader() once and cache the result.
  async wrap(key, loader, ttlMs = this.ttlMs) {
    const cached = this.get(key);
    if (cached !== undefined) return cached;
    const value = await loader();
    if (value !== undefined && value !== null) this.set(key, value, ttlMs);
    return value;
  }
}
