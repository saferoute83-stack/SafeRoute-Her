// Runtime tuning — MUST be the first import in src/index.js.
//
// Why first: ECMAScript modules are evaluated in source order, depth-first, and
// each dependency is fully evaluated before the next. Importing this module
// before anything else guarantees UV_THREADPOOL_SIZE is set before any code
// that would initialise the libuv thread pool runs. The pool is created lazily
// on its first use (the first async bcrypt hash / async fs / DNS / zlib call —
// all of which happen at request time, long after module load), so setting the
// variable here reliably takes effect.
//
// The problem it solves: native bcrypt password hashing runs ON the libuv
// thread pool, whose default size is only 4 — and that same pool is shared with
// async file I/O (static-asset serving), DNS lookups and zlib. Under concurrent
// sign-in / registration the four threads become the bottleneck: password
// hashes queue four-at-a-time AND starve unrelated request I/O, which inflates
// both auth latency and the latency of ordinary reads happening alongside it.
//
// Raising the pool lets independent hashes make progress in parallel and leaves
// headroom for I/O instead of serialising everything behind four threads. This
// does NOT weaken hashing in any way: the bcrypt cost factor is unchanged, so
// each hash costs exactly the same CPU — we only stop them from needlessly
// waiting in line. The value is overridable with the UV_THREADPOOL_SIZE env var
// (e.g. to pin it lower on a tiny single-core host, or higher on a big box).
import os from 'node:os';

if (!process.env.UV_THREADPOOL_SIZE) {
  const cores = typeof os.availableParallelism === 'function'
    ? os.availableParallelism()
    : (Array.isArray(os.cpus()) ? os.cpus().length : 0) || 4;
  // Floor of 8 so even a single-core host can overlap hashing with blocking I/O;
  // scale with cores for multi-core hosts; cap at 32 to avoid oversubscription.
  const size = Math.min(32, Math.max(8, cores * 4));
  process.env.UV_THREADPOOL_SIZE = String(size);
}

export const threadPoolSize = Number(process.env.UV_THREADPOOL_SIZE);
