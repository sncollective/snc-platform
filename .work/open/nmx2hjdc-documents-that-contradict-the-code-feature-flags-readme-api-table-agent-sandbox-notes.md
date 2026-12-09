---
id: "nmx2hjdc-documents-that-contradict-the-code-feature-flags-readme-api-table-agent-sandbox-notes"
title: "Documents that contradict the code: feature flags, README API table, agent sandbox notes"
created: "2026-12-01T15:17:11Z"
updated: "2026-12-09T06:54:12Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["ops"]
surfaces: ["docs","code"]
---
## Intent

A sample of 54 factual claims in the docs found 26 stale or wrong. The sample leaned towards suspect areas, so the true rate is better, but these specific statements mislead a reader today.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `docs/feature-flags.md:22-36`: lists 11 flags; the code has 5 (`packages/shared/src/features.ts:3-9`). It references a `PRODUCTION_DEFAULTS` preset (lines 9, 38, 63, 73) that is exported nowhere, and a `FEATURE_STREAMING` key (lines 50, 96) that does not exist; leftover assignments remain in `ecosystem.config.cjs:64` and `apps/e2e/playwright.config.ts:26`.
- Knock-on errors: `docs/admin.md:15,17,21,59,78`, `docs/auth.md:132`, `docs/streaming.md:207`.
- `README.md`: `/api/openapi` (real path `/api/openapi.json`), `GET /api/health` (real `/health`), `/api/upload/*` (real `/api/uploads`), `/api/federation/*` (mounted at `/`), the Studio row (the only route is a public inquiry POST), "validation via `zValidator`" (0 uses; the code uses `validator` from `hono-openapi`), `/uploads` routing (goes to tusd), three demo users (five are seeded), and the module count.
- `AGENTS.md:33-39`: presents the pi-sandbox runtime as current; it is not installed on the dev host. The paragraph beneath it is already labelled historical.
- Related open item: the `PRODUCTION_DEFAULTS` documentation item.

## Acceptance

- A1. Each statement is corrected in current-state wording or removed, and the doc-link check passes.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
