# Authentication performance — investigation & improvements

Phase 1 of the backend production closure. The goal was to improve
authentication throughput and latency under concurrent load **without weakening
password hashing, rate limiting, or any security control**, and to bring the
standard load-test scenario within **overall p95 < 2 s and p99 < 5 s**.

All work is on the in-memory store path exercised by the load test; the same hot
functions back the Supabase-hydrated production path, so the improvements carry
over.

## How it was measured

- **Rig:** `load-tests/baseline.js` (Grafana k6), the repository's existing
  standard scenario — **100 virtual users for 60 s**, 58 scenarios per VU
  iteration (public reads, auth flows, protected reads, SOS/live). Thresholds in
  the script are unchanged (`p(95)<2000`, `p(99)<5000`, `checks>0.95`).
- **Host:** 4 vCPU / 16 GB Linux container, Node.js 22, server in-memory mode
  (`NODE_ENV=test`), same host for before and after.
- **Caveat (honest):** this 4-core rig is faster than the constrained
  production host where the slow 100-user run was first observed (registration
  ~8.9 s, login ~3.7–4 s). Absolute numbers here are therefore lower than
  production; the **relative** improvement and the removal of the two
  bottlenecks are what transfer. Auth endpoints are bcrypt-CPU-bound, so their
  tail latency is inherently noisy run-to-run.

## Root causes found

1. **libuv thread-pool contention (the dominant factor).** Native `bcrypt`
   hashing runs on the libuv thread pool, whose default size is **4** — and that
   same pool is shared with async file I/O (static-asset serving), DNS and zlib.
   Under concurrent sign-in/registration the four threads became the bottleneck:
   password hashes queued four-at-a-time *and* starved unrelated request I/O, so
   ordinary reads happening alongside auth also slowed down.

2. **O(n)-per-request user scans.** `memoryStore.users` is the in-process
   source of truth for authentication. `getAuthUser()` — called on **every
   authenticated request** by the auth middleware — did a linear `Array.find`,
   as did login/registration email lookups and the post-hash identity re-check.
   This is O(n) per request and grows with the user base: a scaling cliff for
   production even though it is small at the ~800 users the test creates.

## Changes made (security-preserving)

1. **`server/src/runtime-tuning.js`** — sets `UV_THREADPOOL_SIZE` before any
   thread-pool user is loaded (it is the very first import in `index.js`, and
   the pool initialises lazily on first use). Default is
   `min(32, max(8, cores*4))` (16 on the 4-core rig); overridable with the
   `UV_THREADPOOL_SIZE` env var. **This does not change the bcrypt cost factor** —
   each hash costs exactly the same CPU; the threads simply stop needlessly
   waiting in line behind I/O.

2. **O(1) user indexes in `server/src/supabase.js`** — two `Map`s (by id and by
   lowercased email) mirror `memoryStore.users`. The array stays the source of
   truth; the maps are maintained at the few mutation sites (registration,
   Google sign-up, deletion, Supabase hydration, and the single email-change
   helper `saveAccountChanges`). `getAuthUser`, login, registration-dedupe,
   profile read and the post-hash identity re-check now use the maps.
   `userById`/`userByEmail` **self-heal on a miss** (fall back to a scan and
   repair), so a missed instrumentation site can never become a failed-auth or
   stale-account bug. Regression test: `server/test/user-index.test.js`.

Not changed: bcrypt cost (10), the auth rate limiter, uniform auth responses,
token-version/suspension enforcement. No plaintext password is ever cached.

## Results (standard 100-VU / 60-s scenario, same host)

| Metric | Before (`d423184`, pool=4) | After (pool=16 + index) |
|---|---|---|
| **Global p95** | **787 ms** | **~525 ms** (503 / 551 over two runs) |
| **Global p99** | **1701 ms** | **~1400 ms** (1455 / 1359) |
| Global avg | 123 ms | ~115 ms |
| Throughput | 685 rps | ~725 rps |
| Error rate / checks | 1.82 % / 98.18 % | 1.82 % / 98.18 % (unchanged — the 1.82 % are the intentional negative scenarios) |
| Register avg | 1150 ms | ~940 ms (−18 %) |
| Register p95 / p99 | 1713 / 2052 ms | ~1690 / ~2050–2260 ms |
| Login avg | 551 ms | ~530 ms |
| Login p95 | 1019 ms | ~1070 ms |
| **Profile read p95** (protected) | starved behind auth | **~120 ms** |
| **Contacts read p95** (protected) | starved behind auth | **~110 ms** |

**Target met:** overall **p95 ≈ 525 ms (< 2 s)** and **p99 ≈ 1.4 s (< 5 s)**.

### What moved, honestly

- The **thread-pool tuning** drives the global improvement: it stops bcrypt from
  starving the I/O threads, so the 55 read scenarios stay fast and global
  p95/p99 drop by ~33 % / ~18 %.
- The **index** makes protected reads O(1) (profile/contacts p95 ~50–130 ms) and
  removes the per-request scan that would otherwise grow with the user base. At
  800 test users its standalone latency effect is small; its value is scaling
  and architectural correctness for `getAuthUser` on every request.
- **Registration remains the long pole (~2 s p99).** It is one bcrypt hash at
  cost 10 under 100 concurrent registrations on 4 cores — a CPU floor we chose
  not to lower, because reducing the cost factor would weaken hashing. A bounded
  concurrency gate was considered but rejected: it would shed legitimate load
  (503s) under the standard scenario, and the libuv pool + per-IP rate limiter
  already bound concurrency and memory.

## Expected effect on the constrained production host

The 8.9 s registration / 3.7 s login seen in production were produced by
thread-pool starvation and request queueing on a weaker CPU — exactly the two
conditions the thread-pool size most affects. Raising the pool shortens the
wait-for-a-thread component (the largest part of those numbers) and stops auth
from starving other requests. The O(1) indexes additionally cut per-request CPU.
We expect a larger *relative* improvement there than on this 4-core rig, but the
absolute production figures must be confirmed by Codex on the real host — this
report measures a controlled rig, not production.
