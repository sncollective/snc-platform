#!/usr/bin/env bash
# NextUp `e2e` check: reachability gate for the Playwright golden-path suite.
#
# The suite drives the local staging stack through Caddy on localhost:3082 (the
# web-staging PM2 process plus the e2e-profile API). When nothing answers on
# that origin the suite cannot be judged, so this script exits 125 (NextUp's
# could-not-judge code, surfaced as `unavailable`) instead of recording a false
# failure. Any HTTP response counts as reachable: a 5xx from a broken backing
# service is a real finding the suite should report, not an unavailable gate.
# When the stack answers it execs the suite unchanged.
#
# Usage: bash scripts/check-e2e.sh            (PLAYWRIGHT_BASE_URL overrides the origin)
# Exit: 125 could-not-judge (no HTTP response within 2s); otherwise the suite's exit status.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BASE_URL="${PLAYWRIGHT_BASE_URL:-http://127.0.0.1:3082}"

# Probe in a Bun subprocess (fetch with a 2s abort). The origin is a local
# staging URL, never a secret; the e2e cwd is used only so resolution matches
# the suite's own runtime.
probe_staging() (
  cd "$REPO_ROOT/apps/e2e" || exit 3
  exec bun - "$BASE_URL" <<'BUN'
const base = (process.argv[2] ?? "").replace(/\/+$/, "");
if (!/^https?:\/\//.test(base)) {
  console.error(`PLAYWRIGHT_BASE_URL must be an http(s) origin, got "${base}".`);
  process.exit(3);
}
try {
  const response = await fetch(`${base}/health`, {
    signal: AbortSignal.timeout(2000),
    redirect: "manual",
  });
  console.log(`staging stack answered with HTTP ${response.status}`);
  process.exit(0);
} catch (error) {
  const reason = error?.cause?.code ?? error?.cause?.message ?? error?.message ?? error?.name ?? "unknown error";
  console.error(`no HTTP response from ${base}/health within 2s (${reason}).`);
  process.exit(4);
}
BUN
)

if ! probe_output="$(probe_staging 2>&1)"; then
  echo "Local staging stack on :3082 is not running; cannot judge e2e suite" >&2
  printf '  %s\n' "$probe_output" >&2
  echo "  Start the dev stack (bash scripts/dev/start-dev.sh) and re-run the check." >&2
  exit 125
fi

cd "$REPO_ROOT"
exec bun run --filter @snc/e2e test
