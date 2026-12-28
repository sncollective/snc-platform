#!/usr/bin/env bash
#
# S/NC PostgreSQL backup.
#
# Writes a compressed custom-format dump (pg_dump --format=custom) and a SHA-256
# sidecar into --output-dir, then verifies the archive before calling it a backup:
#
#   snc-postgres-<UTC stamp>.dump         the archive (0600; umask 077)
#   snc-postgres-<UTC stamp>.dump.sha256  "<hex>  <basename>" — bare file name, so the
#                                         pair stays verifiable after it is moved off-host
#
#   1. sha256sum --check       the sidecar matches the file
#   2. pg_restore --list       the archive's table of contents parses
#
# A dump that fails any step is deleted: an unverified file is never left behind.
#
# Connection: DATABASE_URL (a libpq connection URI, handed to pg_dump as --dbname) or
# the standard PG* variables (PGHOST, PGHOSTADDR, PGPORT, PGDATABASE, PGUSER, PGPASSWORD,
# PGSERVICE, PGSERVICEFILE). DATABASE_URL wins when both are set. Neither is ever printed.
# On a shared host prefer PG* variables or ~/.pgpass: a --dbname argument is visible in
# the process list to every local user while the dump runs.
#
# Usage:
#   backup-postgres.sh --output-dir DIR [--retain-days N] [--dry-run]
#     --retain-days N   also delete snc-postgres-*.dump* older than N whole days
#                       (find -mtime +N, so a file is kept until its Nth day is over)
#     --dry-run         print the plan — connection method, target paths, prune list —
#                       and write nothing
#
# Exit: 0 ok · 1 backup failed · 2 usage or configuration error.

set -euo pipefail
umask 077

readonly PROG="backup-postgres"
readonly PREFIX="snc-postgres"

# Environment variables that, when any is set, make pg_dump connect without --dbname.
readonly PG_CONNECTION_VARS=(
  PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGPASSWORD PGSERVICE PGSERVICEFILE
)

usage() {
  printf '%s\n' \
    "Usage: ${PROG}.sh --output-dir DIR [--retain-days N] [--dry-run]" \
    "" \
    "Dumps the database named by DATABASE_URL or the PG* variables to a compressed" \
    "custom-format archive in DIR, writes a .sha256 sidecar, and verifies the archive" \
    "with sha256sum --check and pg_restore --list. A dump that fails verification is deleted." \
    "" \
    "  --output-dir DIR   where the dump and its sidecar are written (created 0700)" \
    "  --retain-days N    delete snc-postgres-*.dump* older than N whole days" \
    "  --dry-run          print the plan and write nothing" \
    "  -h, --help         this text"
}

die() {
  local code="$1"
  shift
  printf '%s: error: %s\n' "$PROG" "$*" >&2
  exit "$code"
}

note() {
  printf '%s: %s\n' "$PROG" "$*" >&2
}

# Argument values are never echoed back: a misplaced connection URI must not land in a log.
output_dir=""
retain_days=""
retain_days_requested=false
dry_run=false
while (( $# > 0 )); do
  case "$1" in
    --output-dir)
      (( $# >= 2 )) || die 2 "--output-dir needs a directory"
      output_dir="$2"
      shift 2
      ;;
    --output-dir=*)
      output_dir="${1#--output-dir=}"
      shift
      ;;
    --retain-days)
      (( $# >= 2 )) || die 2 "--retain-days needs a number of days"
      retain_days="$2"
      retain_days_requested=true
      shift 2
      ;;
    --retain-days=*)
      retain_days="${1#--retain-days=}"
      retain_days_requested=true
      shift
      ;;
    --dry-run)
      dry_run=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die 2 "unknown argument (see --help)"
      ;;
  esac
done

[[ -n "$output_dir" ]] || { usage >&2; die 2 "--output-dir is required"; }
if [[ "$retain_days_requested" == true ]]; then
  # Reject leading zeroes rather than letting bash interpret 08 or 09 as invalid octal.
  [[ "$retain_days" =~ ^[1-9][0-9]*$ ]] \
    || die 2 "--retain-days must be a whole number of days, 1 or more"
fi

if [[ "$output_dir" != /* ]]; then
  output_dir="$PWD/$output_dir"
fi
output_dir="${output_dir%/}"

pg_configured() {
  local name
  for name in "${PG_CONNECTION_VARS[@]}"; do
    if [[ -n "${!name:-}" ]]; then
      return 0
    fi
  done
  return 1
}

conn=()
connection="PG* environment variables"
if [[ -n "${DATABASE_URL:-}" ]]; then
  conn=(--dbname="$DATABASE_URL")
  connection="DATABASE_URL (value hidden)"
else
  pg_configured || die 2 "no database connection: set DATABASE_URL or a PG* variable (PGHOST, PGDATABASE, PGUSER, …)"
fi

for tool in pg_dump pg_restore sha256sum find; do
  command -v "$tool" >/dev/null 2>&1 || die 2 "$tool is not on PATH"
done

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
base="${PREFIX}-${stamp}.dump"
final="$output_dir/$base"
partial="$final.partial"
sidecar="$final.sha256"

# Dumps (and sidecars) in the output directory whose age is more than the retention window.
stale_backups() {
  find "$output_dir" -maxdepth 1 -type f \
    \( -name "${PREFIX}-*.dump" -o -name "${PREFIX}-*.dump.sha256" \) \
    -mtime +"$retain_days"
}

# ── Dry run: the plan, nothing else ──────────────────────────────────────────────
if [[ "$dry_run" == true ]]; then
  note "dry run: nothing will be written or deleted"
  note "connection: $connection"
  note "would run: pg_dump --format=custom ${conn[*]+--dbname=<hidden>} --file=$partial"
  note "would write: $final and $sidecar"
  note "would verify: sha256sum --check, then pg_restore --list"
  if [[ -n "$retain_days" ]]; then
    note "would remove (older than $retain_days day(s)):"
    while IFS= read -r stale; do
      note "  $stale"
    done < <(stale_backups 2>/dev/null)
  fi
  exit 0
fi

# ── Dump, then verify, deleting anything that fails ──────────────────────────────
fail() {
  rm -f -- "$final" "$sidecar"
  die 1 "$* — removed the unverified dump"
}

mkdir -p -- "$output_dir"
verified=false
trap 'rm -f -- "$partial"; if [[ "$verified" != true ]]; then rm -f -- "$final" "$sidecar"; fi' EXIT

note "dumping PostgreSQL to $final"
if ! pg_dump --format=custom "${conn[@]}" --file="$partial"; then
  die 1 "pg_dump failed; no backup was written"
fi
mv -- "$partial" "$final"

# The sidecar names the file only, so it keeps verifying after an off-host copy.
if ! ( cd -- "$output_dir" && sha256sum -- "$base" >"$base.sha256" ); then
  fail "checksum sidecar could not be written"
fi
if ! ( cd -- "$output_dir" && sha256sum --check --status -- "$base.sha256" ); then
  fail "checksum verification failed"
fi
if ! pg_restore --list -- "$final" >/dev/null; then
  fail "pg_restore --list could not read the archive"
fi
verified=true

# ── Retention ────────────────────────────────────────────────────────────────────
pruned=0
if [[ -n "$retain_days" ]]; then
  while IFS= read -r stale; do
    rm -f -- "$stale"
    pruned=$((pruned + 1))
  done < <(stale_backups)
fi

read -r sha _ <"$sidecar"
note "backup ok: $final"
note "sha256: $sha"
note "verified: sha256sum --check and pg_restore --list passed"
if (( pruned > 0 )); then
  note "pruned $pruned file(s) older than $retain_days day(s)"
fi

# The archive path alone, for a caller that wants to ship it elsewhere.
printf '%s\n' "$final"
