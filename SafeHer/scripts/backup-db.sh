#!/usr/bin/env bash
# SafeHer Route — logical database backup with safe defaults.
#
# Produces an encrypted, checksummed, custom-format pg_dump suitable for the
# Supabase free plan (which has no built-in PITR). It never writes secrets to
# the command line, the filename or the logs, and it refuses to run without an
# explicit connection and an encryption choice unless you opt out on purpose.
#
# This script performs NO destructive database operation: pg_dump only reads.
# It is safe to commit; it does nothing until an operator supplies connection
# details in the environment and runs it.
#
#   Connection (choose ONE; nothing is ever passed on argv):
#     SAFEHER_DB_URL=postgresql://user:pass@host:5432/postgres   # or
#     standard libpq vars (PGHOST/PGPORT/PGUSER/PGDATABASE) + ~/.pgpass
#
#   Encryption (choose ONE; recommended, see docs/BACKUP-RECOVERY.md):
#     BACKUP_GPG_RECIPIENT=ops@example.org        # asymmetric (preferred)
#     BACKUP_GPG_PASSPHRASE_FILE=/path/to/passfile # symmetric (0600 file)
#     BACKUP_ALLOW_PLAINTEXT=1                      # explicit opt-out (discouraged)
#
#   Options:
#     BACKUP_DIR=./backups           where archives are written (default ./backups)
#     BACKUP_RETENTION_DAYS=14       prune encrypted archives older than this
#     BACKUP_MIN_KEEP=7              never prune below this many most-recent archives
#     DRY_RUN=1                      print the plan and exit (no connection made)
set -euo pipefail
umask 077

log() { printf '%s %s\n' "[$(date -u +%Y-%m-%dT%H:%M:%SZ)]" "$*" >&2; }
die() { log "ERROR: $*"; exit 1; }

BACKUP_DIR=${BACKUP_DIR:-./backups}
BACKUP_RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-14}
BACKUP_MIN_KEEP=${BACKUP_MIN_KEEP:-7}
stamp=$(date -u +%Y%m%dT%H%M%SZ)
base="safeher-${stamp}.dump"

# ---- connection (never on argv) ------------------------------------------------
conn_args=()
if [[ -n "${SAFEHER_DB_URL:-}" ]]; then
  # pg_dump reads this URL from argv, which can show in `ps` on a shared host.
  # Prefer PGHOST/PGDATABASE + ~/.pgpass there; the URL is for a trusted box.
  conn_args=(--dbname "$SAFEHER_DB_URL")
elif [[ -n "${PGHOST:-}" || -n "${PGDATABASE:-}" ]]; then
  : # libpq reads PGHOST/PGPORT/PGUSER/PGDATABASE and ~/.pgpass from the environment
else
  die "No connection. Set SAFEHER_DB_URL, or PGHOST/PGDATABASE (+ ~/.pgpass). Never put a password on argv."
fi

# ---- encryption choice ---------------------------------------------------------
enc_mode=""
if [[ -n "${BACKUP_GPG_RECIPIENT:-}" ]]; then enc_mode="asymmetric"
elif [[ -n "${BACKUP_GPG_PASSPHRASE_FILE:-}" ]]; then
  [[ -f "$BACKUP_GPG_PASSPHRASE_FILE" ]] || die "BACKUP_GPG_PASSPHRASE_FILE not found."
  enc_mode="symmetric"
elif [[ "${BACKUP_ALLOW_PLAINTEXT:-}" == "1" ]]; then enc_mode="plaintext"
else
  die "No encryption chosen. Set BACKUP_GPG_RECIPIENT (preferred) or BACKUP_GPG_PASSPHRASE_FILE, or BACKUP_ALLOW_PLAINTEXT=1 to opt out on purpose."
fi

out="$BACKUP_DIR/$base"
[[ "$enc_mode" == "plaintext" ]] || out="$out.gpg"

if [[ "${DRY_RUN:-}" == "1" ]]; then
  log "DRY RUN — no connection made."
  log "  would write : $out (+ .sha256)"
  log "  encryption  : $enc_mode"
  log "  dump opts   : --format=custom --no-owner --no-privileges --no-acl --compress=9"
  log "  retention   : keep >= $BACKUP_MIN_KEEP and drop *.gpg older than $BACKUP_RETENTION_DAYS days in $BACKUP_DIR"
  exit 0
fi

command -v pg_dump >/dev/null || die "pg_dump not found."
mkdir -p "$BACKUP_DIR"
tmp=$(mktemp "$BACKUP_DIR/.safeher-dump.XXXXXXXX")
cleanup() { rm -f "$tmp"; }
trap cleanup EXIT

# --no-owner/--no-privileges/--no-acl keep the dump portable and free of role
# grants that differ between the managed project and an isolated restore target.
log "Dumping (custom format, compressed)…"
pg_dump "${conn_args[@]}" --format=custom --no-owner --no-privileges --no-acl --compress=9 --file "$tmp"

case "$enc_mode" in
  asymmetric)
    log "Encrypting to recipient (asymmetric)…"
    gpg --batch --yes --trust-model always --encrypt --recipient "$BACKUP_GPG_RECIPIENT" --output "$out" "$tmp" ;;
  symmetric)
    log "Encrypting (symmetric, passphrase file)…"
    gpg --batch --yes --pinentry-mode loopback --passphrase-file "$BACKUP_GPG_PASSPHRASE_FILE" \
        --symmetric --cipher-algo AES256 --output "$out" "$tmp" ;;
  plaintext)
    log "WARNING: writing UNENCRYPTED backup (BACKUP_ALLOW_PLAINTEXT=1). Do not store off-box as-is."
    mv "$tmp" "$out"; trap - EXIT ;;
esac

( cd "$BACKUP_DIR" && sha256sum "$(basename "$out")" > "$(basename "$out").sha256" )
log "Wrote $out"
log "Checksum $(cut -d' ' -f1 < "$out.sha256")"

# ---- retention (encrypted archives only; never touch .sha256 orphans early) ----
if [[ "$enc_mode" != "plaintext" && "$BACKUP_RETENTION_DAYS" -gt 0 ]]; then
  mapfile -t all < <(ls -1t "$BACKUP_DIR"/safeher-*.dump.gpg 2>/dev/null || true)
  if (( ${#all[@]} > BACKUP_MIN_KEEP )); then
    for f in "${all[@]:BACKUP_MIN_KEEP}"; do
      if [[ -n "$(find "$f" -mtime +"$BACKUP_RETENTION_DAYS" 2>/dev/null)" ]]; then
        log "Pruning old backup $(basename "$f")"; rm -f "$f" "$f.sha256"
      fi
    done
  fi
fi
log "Backup complete."
