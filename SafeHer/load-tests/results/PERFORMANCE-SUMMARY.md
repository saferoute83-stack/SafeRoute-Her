# SafeHer Route — Load Test Performance Summary

**Tool:** Grafana k6  ·  **Baseline:** 100 virtual users · 1m0s continuous
**Target (authorized test env):** http://localhost:5000  ·  **Generated:** 2026-12-11T06:07:44.541Z
**Auth:** user JWT ✅ · admin JWT ✅

## Headline metrics
| Metric | Value |
|---|---|
| Total requests | 11428 |
| Requests / second (avg) | 161.0 |
| Successful requests | 11428 |
| Failed requests (unexpected) | 0 |
| Error rate | 0.00 % |
| Scenario checks pass rate | 100.00 % |
| Avg response time | 575.4 ms |
| Min / Max | 0.3 ms / 26027.1 ms |
| P90 / P95 / P99 | 1388.7 ms / 2142.0 ms / 3276.8 ms |
| Actual run duration | 71.0 s |
| Data received / sent | 251.64 MB / 2.82 MB |

## Scenario coverage
- **Total scenarios:** 58
- **Passed:** 58
- **Failed:** 0
- **Not executed:** 0

All scenarios behaved as expected under load.


## Charts
- `results/chart-response-time.svg` — P95 response time per scenario
- `results/chart-throughput.svg` — requests handled per scenario
- `results/chart-percentiles.svg` — global latency distribution

## Notes
- Metrics are measured directly from the k6 run (`results/summary.json`); no values are fabricated.
- Negative/authorization scenarios intentionally expect 4xx responses; those are **not** counted as errors (per-request `responseCallback` declares each scenario's expected status set).
- Tests ran against the in-memory mock store, so no real user data was read, modified, or deleted. Delete scenarios target a nonexistent id; profile updates touch only a benign field.
