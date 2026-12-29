---
id: "0jcrz18z-run-postgres-backed-api-integration-suite-in-forgejo-ci"
title: "Run Postgres-backed API integration suite in Forgejo CI"
created: "2026-12-29T15:23:53Z"
updated: "2026-12-29T16:23:00Z"
stage: "done"
tags: ["review"]
surfaces: ["code","api"]
kind: "story"
domain: ["ops"]
---
## Context

`bun run --filter @snc/api test:integration` currently runs locally as a pre-review NextUp check (`check:integration`) against Postgres and Garage, not in `.forgejo/workflows/test-and-build.yml`.

## Motivation

High-value security and compliance invariants live in the integration suite—including multi-table DSAR export/deletion, DMCA FK cascades and lock ordering, retention purge jobs, Better Auth 2FA database state, and live Garage presigned media-origin overrides. Running the integration suite in Forgejo CI (using CI's Postgres service, and deciding how Garage-dependent specs run or gate) protects these controls against regressions on every push and PR.

## Pointers

- `.forgejo/workflows/test-and-build.yml`
- `apps/api/tests/integration/`
- `docs/ops/compliance-control-register.md`

## Acceptance

- A1. Add `apps/api/vitest.integration-ci.config.ts` and `"test:integration:ci"` script in `apps/api/package.json` that includes all `tests/integration/**/*.test.ts` by default (so future Postgres-backed integration tests run automatically in CI without manual registration) and explicitly excludes ONLY the documented host-dependency suites requiring Garage S3 (`STORAGE_TYPE=s3`), live imgproxy, Docker/Typst worker images, or Chromium + live web/poppler (`tusd-hook-authorization.test.ts`, `upload-hardening.test.ts`, `upload-multipart-ownership.test.ts`, `content-library-migration.test.ts`, `library.test.ts`, `template-artifact.test.ts`, `press-primitives-render.test.ts`, `press-primitives-typst.test.ts`, `template-runtime.test.ts`, `typst-template-render.test.ts`, `typst-template-runtime-abi.test.ts`).
- A2. Add a `test-api-integration` job to `.forgejo/workflows/test-and-build.yml` backed by `postgres:16.16` (matching `test-e2e`'s loopback Postgres pattern on `127.0.0.1:5432`, running `db:migrate` and `STORAGE_TYPE=local` with isolated `STORAGE_LOCAL_DIR` and test secrets), wired into `ci-result-summary` (`needs` + `ci-result.json`) and `build` `needs`.
- A3. Add a lightweight unit guard verifying every excluded path in `vitest.integration-ci.config.ts` exists on disk (preventing silent stale exclusions) and prove `bun run --filter @snc/api test:integration:ci` passes 100% cleanly against live Postgres under clean `CI=true` `STORAGE_TYPE=local` (no Garage/imgproxy/Docker/Chromium dependency).
- A4. Update `docs/ops/compliance-control-register.md` (`CTL-CHG-01` evidence pointer) and `AGENTS.md` to accurately reflect the new CI jobs.
