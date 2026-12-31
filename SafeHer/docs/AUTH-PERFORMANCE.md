# Authentication performance

## What ships

Account lookup uses indexes for the account ID, normalized email and Google
subject. A hit reads the current record in the account array and checks its
key. This keeps current suspensions and token versions visible to the request.
Registration prepends the record and indexes its position relative to the end
of the array. Hydration, deletion and confirmed email or Google identity
changes rebuild the indexes. Lookups are constant time in the normal case.
Rebuilding and prepending can still cost time proportional to the account count.

Password verification rechecks the record, hash, email and token version after
the asynchronous comparison. The bcrypt cost remains 10. The public rate
limits and password policy are unchanged. The tests in
`server/test/user-index.test.js` cover stale rows, address reuse, duplicate
registrations, account deletion and Google subject matching.

## Worker pool decision

Use Node's default libuv worker count (four unless configured by the host).
The change proposed in PR #12 to size the pool automatically based on visible
CPUs helped on the author's four-core test rig but did not consistently help
in the two-CPU review environment. Shared hosts may have much less CPU time
than their visible core count suggests. ESM module initialization is also
too late to guarantee the size of an already initialized pool. To test other
sizes set `UV_THREADPOOL_SIZE` in the process environment before starting Node.

## Controlled measurements

Run only on an isolated test server with synthetic accounts, external services
disabled and the repository's offline fixtures. The 100-user, 60-second
`load-tests/baseline.js` scenario includes sign-ins, registration and ordinary
requests. It can run longer as outstanding work finishes. Keep the original
latency gates (p95 under 2 seconds and p99 under 5 seconds) and correctness
checks. The mixed workload percentiles are different from sign-in latency alone.

| Two-CPU test, same local host | Requests | Unexpected responses | p95 | p99 |
| --- | ---: | ---: | ---: | ---: |
| Prior main aba8a08, default pool | 11,169 | 0 | 3.89 s | 16.55 s |
| PR #12 as submitted, eight workers | 7,718 | 0 | 5.42 s | 13.58 s |
| Two workers with revised indexes | 15,734 | 0 | 3.68 s | 8.43 s |
| Default pool with revised indexes | 11,884 | 0 | 4.28 s | 8.53 s |

The revised default-pool run served more requests and reduced p99 compared
with the prior main run. Its p95 was higher. None of the four local runs met
both timing gates. These single samples include local CPU and load-generator
contention. They do not establish a production speedup. GitHub Actions runs
the same load scenario on separate hardware. Record its metrics independently.
Retest with a representative CPU budget and an independent load generator
before promising 100 concurrent users on the production tier.

## Cycle 6 update — telemetry write off the auth critical path

Every authentication response (login, register, Google sign-in, password
reset/change, email verify/change) recorded an `activity_logs` entry via
`db.addActivityLog`, which **awaited** its Supabase mirror insert. In production
(Supabase configured) that put one Supabase round trip on the critical path of
every auth response, for a best-effort telemetry row.

`addActivityLog` now records the entry in the in-memory store synchronously (the
admin activity view's source of truth, unchanged) and fires the Supabase mirror
in the background (`mirror()` already swallows/logs its own errors, so there is
no unhandled rejection). This matches the existing fire-and-forget pattern in
`verification.js`. The admin **audit** trail (`addAuditLog`) stays awaited — it
is a lower-volume integrity record, not on a latency-sensitive path.

Honest scope: this is a **production** latency win (one fewer Render→Supabase
round trip per auth response). It is a no-op in the in-memory k6 load test, where
`mirror()` returns immediately with no Supabase configured, so the published k6
percentiles are unchanged by it. The automatic libuv thread-pool enlargement that
a previous cycle added was **not** reintroduced (it was removed after independent
testing); bcrypt strength and all load-test thresholds are unchanged.
Guarded by `test/activity-log-nonblocking.test.js`.
