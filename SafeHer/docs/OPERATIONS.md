# SafeHer operations: backup/DR, monitoring, national-routing research

Review-and-prepare material. Nothing here changes production, enables a paid
service, or restores over live data. Items needing owner action or approval are
called out explicitly.

---

## A. Backup & disaster recovery (Phase 7)

### What backups exist today
- **Supabase** is the only durable store (accounts, trusted contacts, share
  sessions, SOS events, personalization, announcements, notifications, audit/
  activity logs). The free plan takes **daily** automated backups with a short
  retention window; **point-in-time recovery (PITR)** and longer retention are
  **paid** add-ons (owner to confirm the current plan/tier in the Supabase
  dashboard → Database → Backups).
- **Render** holds no durable app data — the container is ephemeral. A redeploy
  or restart loses the in-memory store entirely, which is why Supabase must be
  configured for real users (see DEPLOY.md §7).
- **Map/OSM data** is derived and rebuildable from the repo at image build time;
  it needs no backup.

### Objectives (proposed, free-tier realistic)
| | Target | Note |
|---|---|---|
| **RPO** | ≤ 24 h (daily backup) | → minutes with paid PITR |
| **RTO** | ≤ 1 h | time to restore a Supabase backup + redeploy |

### Recommended free safeguard — periodic logical export
Run a read-only logical export on a schedule you control and store it
**encrypted, off-Render**:
```bash
# needs the DB connection string (owner provides; never commit it)
pg_dump "$SUPABASE_DB_URL" --no-owner --format=custom --file safeher-$(date +%F).dump
gpg --symmetric --cipher-algo AES256 safeher-$(date +%F).dump   # encrypt at rest
```
- Keep encrypted dumps in private storage; **never** commit dumps or the
  connection string. Rotate/retain per your policy.
- This is a manual/owner procedure — an automated session must not export
  private production records without approval.

### Restore drill (isolated — never over production)
1. Create a **separate** Supabase project (or a local Postgres) with **synthetic**
   data only.
2. `pg_restore --no-owner --dbname "$STAGING_DB_URL" safeher-YYYY-MM-DD.dump`.
3. Point a non-production server at it (`SUPABASE_URL`/key for staging) and run
   `tests/release-smoke.cjs` to confirm accounts, trusted contacts and share
   sessions come back.
4. Verify schema + RLS with `docs/migrations/*.sql` applied in order.

### Fast recovery paths
- **App rollback:** Render → Deploys → Rollback (see RENDER-AUTODEPLOY.md §5).
- **Data rollback:** restore the latest backup into a fresh project, then swap
  `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` on Render. Do this only with owner
  approval; it is a production data operation.

---

## B. Monitoring & error recovery (Phase 9)

### Already in place
- **Health/readiness:** `/api/health` (liveness) and `/api/ready` (readiness —
  reports `starting`/`degraded`/`ready`, the live commit, and routing coverage).
  Render's health check uses `/api/health`.
- **Readiness gating:** until Supabase hydration completes, every `/api` path
  except health/ready/auth-config returns `503` — so **auth never runs against
  partially restored data** (index.js).
- **Redacted logging:** the mailer logs only provider + status with the
  recipient masked (never links/tokens); auth logs mask emails; DB mirror
  failures are surfaced, not swallowed.
- **Graceful degradation:** routing/facility providers fall back to the regional
  OSM mirror; gateway failures still offer emergency access.

### Recommended additions (free, privacy-preserving)
- **Render log drain / dashboard alerts** for: deploy failed, health-check
  failed, instance restart, 5xx spikes. Configure in the Render dashboard
  (owner). No code needed.
- **Supabase advisors** (already clean: 0 security, 1 benign unused-index INFO)
  — re-check after each migration.
- **Optional error reporting (e.g. Sentry) behind a flag**, scrubbing PII. Keep
  **off** until the owner approves an external service; when on, never send
  passwords, coordinates, phone numbers, email links or tokens.
- **Do not** add uptime-ping/keep-alive traffic (prohibited) — it masks real
  cold-start behaviour and wastes the free tier.

### What must stay out of telemetry
Passwords, precise coordinates, phone numbers, email verification/reset links,
JWTs/tokens, service-role keys. Log identifiers and status codes, not payloads.

---

## C. National & intercity routing research (Phase 10)

**Do not replace the production engine.** Codex ships genuine walking/motorcycle/
car routing across 100 mapped southern-India areas with the three priority cards
and shared-route notices. This section is research for *expanding* coverage.

All engines below consume **OpenStreetMap** data (ODbL — attribution required)
and run self-hosted for free; the cost is **infrastructure** (RAM/disk/CPU),
which on anything beyond a small region means a **paid** host → owner approval.

| Engine | Multi-mode | Memory/Storage (India-scale) | Turn restr. | Alternatives | Notes |
|---|---|---|---|---|---|
| **OSRM** | **One profile per dataset** — needs a *separate* prepared dataset/instance for walk vs motorcycle vs car | High RAM (MLD/CH); India extract is multi-GB per profile | Yes | Limited | Fastest responses; heavy to run 3 profiles nationally |
| **Valhalla** | **One tiled dataset, dynamic per-request costing** (pedestrian/bicycle/motorcycle/auto) | Lower, **tiled** — incremental, disk-friendly | Yes | Yes | Best fit for multi-modal single dataset; moderate build |
| **GraphHopper** | Multiple profiles (good pedestrian/bike) | Java baseline RAM higher | Yes | Yes | Licensing nuance (open-source core); hosted free tier limited |

### Recommendation
For India-wide + intercity with the three modes from **one** dataset, **Valhalla**
is the strongest self-host candidate (dynamic costing avoids running three OSRM
instances; tiles keep memory/disk manageable and updatable). Keep **OSRM** for
the existing corridors where it already performs well.

### Suggested isolated PoC (no production change, no infra activation)
1. In a throwaway environment, build Valhalla tiles from a **state-level** India
   extract (e.g. Tamil Nadu) — not the whole country first.
2. Compare against current routes for accuracy, pedestrian/motorcycle correctness
   (never substitute car directions for walking/motorcycle), response time, and
   alternatives.
3. Measure tile build time, disk and RAM to size a realistic (paid) host.
4. Report numbers; only then decide on infrastructure **with owner approval**.

**Privacy:** a self-hosted engine keeps routing queries (and therefore user
locations) off third-party servers — a point in favour of self-hosting over any
hosted routing API.
