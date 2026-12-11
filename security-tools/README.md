# SafeHer Route — Security Assessment Tooling

Helper scripts and report generators for the security review of the SafeHer Route
backend (`SafeHer/server`). Everything is framework-agnostic where possible; the
findings themselves are specific to this Node.js/Express backend.

## Contents

```
security-tools/
├── data/findings.mjs        # single source of truth: findings, endpoints, deps, score
├── generate-reports.mjs     # writes all 5 deliverables into "Vulnerability Test Results/"
├── scripts/detect-stack.sh  # auto-detect backend language/framework
├── scripts/dast-probes.sh   # non-destructive live API security probes
└── package.json

Vulnerability Test Results/  # generated deliverables
├── security-review.md
├── executive-summary.md
├── dependency-report.md
├── endpoint-inventory.xlsx
└── findings.xlsx            # sheets: Security Findings | Endpoint Inventory | Dependency Vulnerabilities | Risk Summary

.github/workflows/security-review.yml   # CI automation (push / PR / manual)
```

## Generate the reports

```bash
cd security-tools
npm install
npm run report
```

Output lands in `../Vulnerability Test Results/`.

## Detect the backend stack

```bash
bash scripts/detect-stack.sh ..
```

## Run the live DAST probes (detection only, non-destructive)

Start the backend first, then:

```bash
cd ../SafeHer/server && npm install && PORT=5000 npm start &
cd ../../security-tools
BASE_URL=http://localhost:5000 bash scripts/dast-probes.sh
```

The probe script only performs reads and idempotent POSTs (token request, login
check); it never calls DELETE or any destructive endpoint.

## GitHub Actions

`.github/workflows/security-review.yml` runs on every push, pull request and manual
dispatch. It:

1. Detects the backend technology.
2. Runs `npm audit` (dependency scan) and Semgrep (SAST, best-effort).
3. Generates the reports.
4. Starts the backend and runs the non-destructive DAST probes (when a server is available).
5. Uploads all reports as a `security-reports` artifact.
6. Publishes a GitHub Action Summary.
7. **Fails only on critical vulnerabilities** (critical dependency advisory, or a live
   anonymous-admin/backdoor signal).

> Note: the critical issues found in the original assessment (no authentication,
> admin backdoor) have since been **remediated**, so the workflow's critical gate
> now passes. See `Vulnerability Test Results/REMEDIATION.md` for the full
> before/after (score 7/100 at discovery → 96/100 after remediation). The gate
> will fail again only if a new critical anonymous-admin/backdoor signal or a
> critical dependency advisory is introduced.

## Remediation priority

1. **Authentication & authorization** (SAF-001, 003, 004, 005): add signed-JWT/session
   auth + role middleware on every protected route; remove the admin backdoor and the
   runtime secret-setting endpoints.
2. **OTP & tokens** (SAF-002, 008, 016): stop returning OTPs; issue real signed tokens;
   use `crypto` for random values.
3. **Data ownership** (SAF-006, 007, 011, 018): scope live sessions, profile and
   contacts to the authenticated owner; authenticate the Socket.IO handshake.
4. **Hardening** (SAF-010, 012, 013, 014): fix vulnerable deps, add rate limiting,
   restrict CORS.
