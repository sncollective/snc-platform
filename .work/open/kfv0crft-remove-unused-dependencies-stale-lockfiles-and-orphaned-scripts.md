---
id: "kfv0crft-remove-unused-dependencies-stale-lockfiles-and-orphaned-scripts"
title: "Remove unused dependencies, stale lockfiles and orphaned scripts"
created: "2026-12-01T15:17:09Z"
updated: "2026-12-09T19:28:43Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["ops"]
surfaces: ["code","api","ui"]
---
## Intent

Dead weight found while mapping the repository. Each was checked by search, not by removing it and building.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- Unused dependencies: `react` and `@types/react` in `apps/api`; `@uppy/dashboard` and `@uppy/react` in `apps/web`; `postgres`, `drizzle-orm` and `better-auth` in `apps/e2e`.
- `apps/api/pnpm-lock.yaml`, `apps/web/pnpm-lock.yaml`: stale pnpm lockfiles in a Bun repository.
- `scripts/tests/test_lint_citations_url_alive.py`, `scripts/tests/test_lint_research_claims_catalog.py`: tests whose targets are gone.
- `scripts/dev/sandbox-forward.py`, `scripts/dev/sandbox-test-integration.sh`: described by `AGENTS.md` as historical.
- `scripts/dev/squash-baseline.sql`: a one-time migration-squash script.
- `.devcontainer/devcontainer.json`: installs a retired plugin, omits `nextup`, and recommends editor extensions for tools with no configuration.
- `apps/api/src/jobs/handlers/*.ts` import `JOB_QUEUES` from `register-workers.js` rather than `queue-names.js`, which is the repository's only import cycle.

## Acceptance

- A1. Each entry is removed or corrected and the build, typecheck and unit suites still pass, or it is kept with the reason recorded here.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
