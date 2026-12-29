# Render automatic deployment — diagnosis & single-trigger runbook

**Problem reported:** GitHub CI checks pass, but a new production deploy is *not*
triggered automatically. Each release has had to be deployed manually.

This document records the investigation (with evidence), the root cause, the
**one** deployment mechanism to keep, the exact owner actions required (these
need Render/GitHub admin access that an automated agent does not have), and how
to verify and roll back.

> Scope note: turning Render auto-deploy on/off and reconnecting the GitHub
> integration are **infrastructure changes that require the project owner**.
> Nothing in this repo was changed to force a deploy. The repo is already
> configured for a single mechanism (see below) — the broken link is the
> GitHub→Render connection, which only the owner can repair.

---

## 1. Evidence gathered (read-only)

**Render service `safeher-route` (`srv-dcfs9v8473hc73dn1sjg`) is configured correctly:**

| Setting | Value | Verdict |
|---|---|---|
| `autoDeploy` | `yes` | ✅ enabled |
| `autoDeployTrigger` | `checksPass` | ✅ wait for CI, then deploy |
| `branch` | `main` | ✅ correct |
| `rootDir` | `SafeHer` | ✅ correct |
| `healthCheckPath` | `/api/health` | ✅ correct |
| `suspended` | `not_suspended` | ✅ |

**GitHub CI is green on `main`.** The latest commits (`d5553f6`, `fb389be`,
`dc41246`, `334b900`, …) show every workflow — *Unit Tests*, *SafeHer Automated
Tests*, *All Test Cases & Reports*, *Security Review* — concluding `success`.
(`appium.yml` and `load-tests.yml` are `workflow_dispatch` only, so they never
block a push.)

**Yet Render's deploy history shows the native trigger never fired.** Every
deploy — including the current live `d5553f6` — has `trigger: "api"`. **Not one
deploy has `trigger: "new_commit"`** (which is what Render records for a native
auto-deploy after a push/checks-pass). In other words, production has only ever
been released by an explicit API/manual deploy.

**The CI fallback hook is turned off.** The `deploy-web` job in
`.github/workflows/unit-tests.yml` is gated behind the repo variable
`SAFEHER_DEPLOY_VIA_ACTIONS == 'true'`. On the latest `main` run that job is
**`skipped`**, so the variable is unset. The CI hook is therefore *not* the
thing deploying either.

**Conclusion:** With the Render side configured correctly and CI passing, the
only remaining explanation is that **Render is not receiving (or not acting on)
the GitHub `push` / `check_suite` webhooks for this repository**, so its native
"deploy after checks pass" never runs.

---

## 2. Most likely root cause

The repository was **renamed/moved** (every `git push` prints *"This repository
moved"* — old `saferoute-her` → current `SafeRoute-Her`). Two things commonly
break Render's native auto-deploy in exactly this situation, and both match the
evidence:

1. **Stale / broken GitHub→Render webhook after the rename.** Render listens for
   repo webhooks to learn about new commits and their check results. If those
   deliveries now fail (or point at the old repo), Render never learns a commit
   is ready to deploy.
2. **`autoDeployTrigger: checksPass` requires the Render *GitHub App* with
   *Checks: read*.** If the service is connected via an older OAuth/deploy-key
   link, or the GitHub App was not re-granted access to the renamed repo, Render
   receives no `check_suite` completion events, so "wait for checks" waits
   forever and nothing deploys.

Both are **owner/admin** matters — they cannot be inspected or fixed by an
automated session (the repo *Settings → Webhooks* and *Actions variables* APIs
return HTTP 403 through the agent proxy, by design).

---

## 3. Decision — keep exactly ONE mechanism

There are two ways to get reliable single-trigger deploys. **Do not enable both**
(that causes duplicate deploys and races). Pick one:

### Option A — repair native `checksPass` (recommended; no CI secrets)

Keep Render's native auto-deploy as the single trigger and keep the CI hook off.

**Owner steps (Render + GitHub admin):**
1. In GitHub → **Settings → Applications → Installed GitHub Apps → Render →
   Configure**, confirm **`SafeRoute-Her`** is in the selected repositories.
2. In the Render dashboard → the `safeher-route` service → **Settings → Build &
   Deploy**, confirm the connected repo is `saferoute83-stack/SafeRoute-Her`. If
   it shows the old name or an OAuth connection, **Disconnect** and **reconnect
   via the GitHub App**. Keep **Auto-Deploy = After CI Checks Pass**.
3. In GitHub → repo **Settings → Webhooks**, open the Render webhook and check
   **Recent Deliveries**. Redeliver any failed delivery; new ones should return
   `2xx`.
4. Leave the repo variable `SAFEHER_DEPLOY_VIA_ACTIONS` **unset** (CI hook stays
   off). No deploy-hook secret is needed anywhere.

### Option B — use the built-in CI deploy hook (integration-independent)

Use the existing, idempotent `deploy-web` job as the single trigger and **turn
Render's native auto-deploy OFF** so there is only one mechanism.

**Owner steps:**
1. Render dashboard → service → **Settings → Build & Deploy → Auto-Deploy → No**.
   (Equivalently, set `autoDeployTrigger: off` in `render.yaml` and re-sync the
   Blueprint — a Blueprint change the owner must approve.)
2. GitHub → repo **Settings → Secrets and variables → Actions**:
   - **Variable** `SAFEHER_DEPLOY_VIA_ACTIONS = true`
   - **Secret** `RENDER_DEPLOY_HOOK_URL = https://api.render.com/deploy/srv-dcfs9v8473hc73dn1sjg?key=…`
     (copy from Render → service → **Settings → Deploy Hook**).
   The `deploy-web` job already validates the hook origin/path, refuses to run
   twice for the same revision, uses a `concurrency` group, and never prints the
   URL — so the secret is not exposed in logs.

**Why the hook is already safe against duplicates/races:** the job only runs on
`push` to `main`, checks `/api/ready` for the already-live commit before firing,
runs only on `run_attempt == 1`, and serializes under one concurrency group.

**Recommendation:** Option A if you want zero secrets in CI and are willing to
fix the GitHub↔Render link; Option B if you'd rather not depend on that link at
all (it has never worked in this repo's history). Either way, **only one** of
{native auto-deploy, CI hook} may be on.

---

## 4. Verify it worked

After applying one option, push a trivial commit to `main` and watch Render →
**Events/Deploys**:

- **Option A success:** a new deploy appears on its own with **`trigger:
  new_commit`** shortly after CI goes green.
- **Option B success:** a new deploy appears with the deploy-hook trigger, and
  the `deploy-web` job shows ✅ (not `skipped`).

Confirm the live revision matches the commit:

```bash
curl -s https://safeher-route.onrender.com/api/ready | jq '{status, commit, revision}'
```

`commit` should equal the pushed SHA. `SafeHer/scripts/verify-release.mjs <sha> --wait`
does this check in CI.

---

## 5. Rollback readiness

- **Fastest:** Render dashboard → service → **Deploys** → pick the last known-good
  deploy → **Rollback**. (The previous live deploy `fb389be` is retained as
  `deactivated` and can be re-activated.)
- **Via git:** revert the offending commit on `main`; the same single trigger
  redeploys the reverted revision.
- Do **not** keep both mechanisms on "just in case" — that reintroduces races.

---

## 6. What an automated session cannot do here

- Read or set repo **Actions variables/secrets**, or inspect **webhook
  deliveries** (GitHub returns 403 through the agent proxy).
- Change Render's Auto-Deploy setting or reconnect the GitHub integration
  (infrastructure change; requires owner approval per project rules).

Everything that *can* be prepared without those privileges is already in place:
Render is configured for `checksPass`, CI is green, the CI hook is built and
safely gated. The remaining fix is the owner action in §3.
