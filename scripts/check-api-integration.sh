#!/usr/bin/env bash
# NextUp `integration` check: reachability gate for the @snc/api integration suite.
#
# The suite runs against a real PostgreSQL, so when the database is not
# reachable the suite cannot be judged. This script exits 125 (NextUp's
# could-not-judge code, surfaced as `unavailable`) instead of recording a
# false failure. When PostgreSQL accepts a TCP connection it execs the suite
# unchanged, so the suite's own exit status is the check's result.
#
# Usage: bash scripts/check-api-integration.sh
# Exit: 125 could-not-judge (no DATABASE_URL, or TCP connect fails within 2s);
#       otherwise the integration suite's exit status.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Probe in a Bun subprocess so DATABASE_URL is loaded exactly the way the suite
# loads it (vitest.integration.config.ts): Bun auto-loads apps/api/.env from the
# cwd, then dotenv fills anything still unset from the repo-root .env without
# overriding the real environment. The URL itself is never printed.
probe_postgres() (
  cd "$REPO_ROOT/apps/api" || exit 3
  exec bun - <<'BUN'
import { config } from "dotenv";
import { connect } from "node:net";

config({ path: "../../.env", quiet: true });

const raw = process.env.DATABASE_URL;
if (!raw) {
  console.error("DATABASE_URL is not set (no apps/api/.env or repo-root .env entry).");
  process.exit(3);
}

let parsed;
try {
  parsed = new URL(raw);
} catch {
  console.error("DATABASE_URL is not a valid URL.");
  process.exit(3);
}

const host = parsed.hostname || "localhost";
const port = Number(parsed.port || 5432);
const socket = connect({ host, port });
const timer = setTimeout(() => {
  socket.destroy();
  console.error(`TCP connect to ${host}:${port} timed out after 2s.`);
  process.exit(4);
}, 2000);

socket.on("connect", () => {
  clearTimeout(timer);
  socket.end();
  process.exit(0);
});
socket.on("error", (error) => {
  clearTimeout(timer);
  console.error(`TCP connect to ${host}:${port} failed: ${error.code ?? error.message}`);
  process.exit(4);
});
BUN
)

if ! probe_output="$(probe_postgres 2>&1)"; then
  echo "PostgreSQL not reachable; cannot judge integration suite" >&2
  printf '  %s\n' "$probe_output" >&2
  echo "  Start the dev stack (bash scripts/dev/start-dev.sh) and re-run the check." >&2
  exit 125
fi

cd "$REPO_ROOT"
exec bun run --filter @snc/api test:integration
