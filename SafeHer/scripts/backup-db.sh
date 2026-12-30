#!/usr/bin/env bash
# Operator-run logical export of SafeHer's public schema. See docs/BACKUP-RECOVERY.md.
set -euo pipefail
umask 077
die() { printf '%s\n' "$*" >&2; exit 1; }

# Accept only separate libpq settings. Keep passwords in a private pgpass file.
[[ -z ${SAFEHER_DB_URL:-} && -z ${PGPASSWORD:-} && -z ${PGSERVICE:-} ]] ||
  die "Use PGHOST, PGPORT, PGUSER, PGDATABASE and a private PGPASSFILE."
[[ -n ${PGHOST:-} && -n ${PGUSER:-} && ${PGDATABASE:-} =~ ^[A-Za-z0-9_-]+$ && ${PGPORT:-} =~ ^[0-9]+$ ]] ||
  die "Explicit host, port, user and database name required."
[[ -z ${PGPASSFILE:-} || $PGPASSFILE == /* ]] || die "Use an absolute pgpass path."
[[ $PGHOST == /* || ${PGSSLMODE:-} == verify-full ]] || die "Use verified TLS for remote backups."
[[ ${BACKUP_DIR:-} == /* && $BACKUP_DIR != / ]] || die "Choose an absolute private backup directory outside the repository."
[[ -z ${BACKUP_ALLOW_PLAINTEXT:-} ]] || die "Plaintext backups are disabled."
if [[ -n ${BACKUP_GPG_RECIPIENT:-} ]]; then
  [[ $BACKUP_GPG_RECIPIENT =~ ^([A-Fa-f0-9]{40}|[A-Fa-f0-9]{64})$ && -z ${BACKUP_GPG_PASSPHRASE_FILE:-} ]] ||
    die "Supply only the verified full GPG fingerprint."
  encryption=(--encrypt --recipient "$BACKUP_GPG_RECIPIENT")
else
  pass=${BACKUP_GPG_PASSPHRASE_FILE:-}
  [[ $pass == /* && -f $pass && -s $pass && -O $pass && ! -L $pass && $(stat -c %a "$pass") =~ ^[46]00$ ]] ||
    die "Use a verified fingerprint or a private, nonempty passphrase file (0400 or 0600)."
  encryption=(--symmetric --cipher-algo AES256 --pinentry-mode loopback --passphrase-file "$pass")
fi
keep=${BACKUP_MIN_KEEP:-7}
days=${BACKUP_RETENTION_DAYS:-0}
[[ $days =~ ^(0|[1-9][0-9]{0,3})$ && $keep =~ ^[1-9][0-9]{0,3}$ ]] ||
  die "Retention must be whole days (0 disables pruning) and minimum copies must be positive."
if [[ ${DRY_RUN:-} == 1 ]]; then
  printf 'Dry run only. Encrypted public schema with grants. Retention days %s, minimum copies %s.\n' "$days" "$keep"
  exit 0
fi
mkdir -p -- "$BACKUP_DIR"
[[ ! -L $BACKUP_DIR && -O $BACKUP_DIR && $(stat -c %a "$BACKUP_DIR") == 700 ]] ||
  die "Use a private directory with mode 0700."
cd -- "$BACKUP_DIR"
tmp=$(mktemp -d .safeher-XXXXXXXX)
trap 'rm -f -- "$tmp/archive" "$tmp/checksum"; rmdir -- "$tmp"' EXIT
out="safeher-$(date -u +%Y%m%dT%H%M%SZ)-${tmp##*-}.dump.gpg"
# Store grants for an isolated target with the reviewed roles. Stream to GPG so
# an interruption cannot leave an unencrypted temporary file on the source.
pg_dump --no-password --schema=public --format=custom --compress=6 |
  gpg --batch --no-options --output "$tmp/archive" "${encryption[@]}"
[[ -s $tmp/archive ]] || die "Encryption returned an empty file."
digest=$(sha256sum "$tmp/archive")
printf '%s  %s\n' "${digest%% *}" "$out" >"$tmp/checksum"
ln -- "$tmp/archive" "$out"
ln -- "$tmp/checksum" "$out.sha256"
sha256sum --check --status "$out.sha256"
printf 'Wrote encrypted backup %s with checksum.\n' "$out"

# Opt-in retention applies only to complete pairs created by this script.
if (( days > 0 )); then
  count=0
  while IFS= read -r file; do
    [[ $file =~ ^safeher-[0-9]{8}T[0-9]{6}Z-[a-zA-Z0-9]{8}\.dump\.gpg$ && -f $file.sha256 && ! -L $file.sha256 ]] || continue
    sha256sum --check --status "$file.sha256" || continue
    (( count+=1 ))
    if (( count > keep )) && [[ -n $(find "$file" -mtime +"$days" -print) ]]; then
      rm -- "$file" "$file.sha256"
    fi
  done < <(find . -maxdepth 1 -type f -name 'safeher-*.dump.gpg' -printf '%f\n' | LC_ALL=C sort -r)
fi
