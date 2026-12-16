#!/usr/bin/env bash
# Root `test:unit`: run every hermetic unit suite and fail if any one failed.
#
# The suites run one after another on purpose (they share the machine). Chaining
# them with `&&` is the rejected alternative: it stops at the first failure, so
# one red suite hides the result of every suite after it.
#
# Usage: bun run test:unit          (or: bash scripts/run-unit-suites.sh)
# Exit: 0 every suite passed; 1 at least one suite failed.
set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

ran=0
failed=()

# Runs one `bun run` script and records its label when it fails.
run_suite() {
  local label="$1"
  shift
  ran=$((ran + 1))
  echo "==> test:unit: ${label}"
  if ! bun run "$@"; then
    failed+=("${label}")
  fi
}

# The API has no bare `test` script (it exits 1 to keep the integration suite
# out of the unit run), so each workspace names the script to run.
run_suite "@snc/shared unit tests" --filter @snc/shared test
run_suite "@snc/web unit tests" --filter @snc/web test
run_suite "@snc/api unit tests" --filter @snc/api test:unit
run_suite "template-render worker tests" test:template-render
run_suite "photo-treatment worker tests" test:photo-treatment
run_suite "repository script tests" test:scripts

if (( ${#failed[@]} > 0 )); then
  echo "test:unit FAILED — ${#failed[@]} of ${ran} suite(s): ${failed[*]}" >&2
  exit 1
fi
echo "test:unit passed (${ran} suites)"
