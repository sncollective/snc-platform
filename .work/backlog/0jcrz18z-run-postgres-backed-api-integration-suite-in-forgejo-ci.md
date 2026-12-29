---
id: "0jcrz18z-run-postgres-backed-api-integration-suite-in-forgejo-ci"
title: "Run Postgres-backed API integration suite in Forgejo CI"
created: "2026-12-29T15:23:53Z"
updated: "2026-12-29T15:23:53Z"
stage: "backlog"
---
## Context

`bun run --filter @snc/api test:integration` currently runs locally as a pre-review NextUp check (`check:integration`) against Postgres and Garage, not in `.forgejo/workflows/test-and-build.yml`.

## Motivation

High-value security and compliance invariants live in the integration suite—including multi-table DSAR export/deletion, DMCA FK cascades and lock ordering, retention purge jobs, Better Auth 2FA database state, and live Garage presigned media-origin overrides. Running the integration suite in Forgejo CI (using CI's Postgres service, and deciding how Garage-dependent specs run or gate) protects these controls against regressions on every push and PR.

## Pointers

- `.forgejo/workflows/test-and-build.yml`
- `apps/api/tests/integration/`
- `docs/ops/compliance-control-register.md`
