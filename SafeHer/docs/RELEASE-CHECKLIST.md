# SafeHer release checks

Record results on the exact candidate. A green build alone cannot verify devices, OAuth audience, inbox delivery, backups or provider availability.

## Local checks

Run in `SafeHer` from a clean isolated checkout without production secrets. Install as described in [operations](PRODUCTION.md).

```sh
npm --prefix server test
npm --prefix client test
npm --prefix client run build
npm --prefix server audit --omit=dev
npm --prefix client audit --omit=dev
node tests/release-smoke.cjs
npm --prefix tests install --no-save --package-lock=false @electric-sql/pglite@0.6.3
node tests/database-integrity.mjs
```

The API smoke test uses a temporary local process. It covers validation, sessions, multiple users, current and legacy tracking, deletion and 250 concurrent-batch reads. The database test uses an isolated PostgreSQL engine. It checks grants, uniqueness, link finality, transaction rollback and account cleanup. It does not test a live backup.

Serve `client/dist` locally as in the unit workflow. Point `APP` to that loopback server and `CHROMIUM_PATH` to a local Chromium executable. Run the following with compatible Playwright browsers installed.

```sh
node tests/web-account.cjs
node tests/navigation-ui.cjs
node tests/place-suggestions-ui.cjs
node tests/web-safety-ui.cjs
AXE=1 node tests/web-journey.cjs
AXE=1 DARK=1 node tests/web-journey.cjs
WIDTH=1024 DARK=1 node tests/web-journey.cjs
BROWSER=webkit WIDTH=390 node tests/web-journey.cjs
BROWSER=firefox node tests/web-journey.cjs
```

Use simulated email, SMS, speech, GPS and contact endpoints. Require explicit approval for any real delivery. Inspect keyboard focus, screen-reader announcements, reduced motion, system theme changes and touch targets on real devices separately.

## Release gates

- [ ] Verify tested head, passing push workflows, deliberate scope and no native changes.
- [ ] Check private table grants, RLS, migrations and owner constraints. Verify backup and recovery in a disposable environment.
- [ ] Confirm exact Render SHA, startup hydration, availability, HTTPS, cache and security headers. Review errors and cold-start time.
- [ ] Check sign-up, reset and change links in a simulated inbox. Track actual SMTP delivery and external Google consent separately.
- [ ] Exercise search, reverse lookup, facilities, mode-specific routing and safe failure. Keep unsupported modes unavailable.
- [ ] Use synthetic routes to check guidance, rerouting, voice, arrival, practice mode, per-contact status, retry and stop. Record hardware gaps separately.
- [ ] Confirm an authorized administrator, operator escalation route, privacy and retention terms before broad public use.

See the [Android handoff](ANDROID-API.md) for device responsibilities and API semantics.
