#!/usr/bin/env bash
# Non-destructive DAST probes for the SafeHer Route backend.
# Detection only: no DELETE/destructive calls are made.
# Usage: BASE_URL=http://localhost:5000 bash scripts/dast-probes.sh
set -uo pipefail
B="${BASE_URL:-http://localhost:5000}"
pass=0; fail=0
hdr(){ printf "\n== %s ==\n" "$1"; }
check(){ # desc, condition(0/1)
  if [ "$2" -eq 0 ]; then echo "  [VULNERABLE] $1"; pass=$((pass+1)); else echo "  [ok] $1"; fail=$((fail+1)); fi; }

hdr "SAF-001/004  Admin API without auth"
code=$(curl -s -o /dev/null -w '%{http_code}' "$B/api/admin/users")
[ "$code" = "200" ]; check "GET /api/admin/users returns 200 unauthenticated (code=$code)" $?

hdr "SAF-002  OTP returned in response"
tok=$(curl -s -X POST "$B/api/auth/send-token" -H 'Content-Type: application/json' \
  --data '{"email":"dast-probe@example.com","type":"login"}' | grep -o '"token":"[0-9]\{6\}"')
[ -n "$tok" ]; check "send-token leaks OTP in JSON ($tok)" $?

hdr "SAF-003  Admin backdoor login (no password)"
role=$(curl -s -X POST "$B/api/auth/login" -H 'Content-Type: application/json' \
  --data '{"email":"admin@safeher.org"}' | grep -o '"role":"admin"')
[ -n "$role" ]; check "login as admin@safeher.org yields role=admin" $?

hdr "SAF-006  IDOR live location session"
code=$(curl -s -o /dev/null -w '%{http_code}' "$B/api/live/7f3a9d24")
[ "$code" = "200" ]; check "GET /api/live/7f3a9d24 readable unauthenticated (code=$code)" $?

hdr "SAF-012  No rate limiting on login"
codes=$(for i in $(seq 1 8); do curl -s -o /dev/null -w '%{http_code} ' -X POST "$B/api/auth/login" \
  -H 'Content-Type: application/json' --data '{"email":"probe@example.com"}'; done)
echo "    login attempt codes: $codes"
echo "$codes" | grep -q 429; [ $? -ne 0 ]; check "no 429 throttling across 8 rapid logins" $?

hdr "SAF-014  Permissive CORS"
acao=$(curl -s -D - -o /dev/null -H 'Origin: https://evil.example.com' "$B/api/health" | grep -i 'access-control-allow-origin' || true)
echo "$acao" | grep -q '\*'; check "ACAO reflects wildcard (${acao:-none})" $?

hdr "SAF-020  Admin health info disclosure"
nv=$(curl -s "$B/api/admin/health" | grep -o '"nodejs_version":"[^"]*"' || true)
[ -n "$nv" ]; check "admin/health leaks runtime ($nv)" $?

printf "\n== Summary: %d vulnerable signals, %d controls OK ==\n" "$pass" "$fail"
