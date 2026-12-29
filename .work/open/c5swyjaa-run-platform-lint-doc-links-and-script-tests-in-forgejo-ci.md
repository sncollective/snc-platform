---
id: "c5swyjaa-run-platform-lint-doc-links-and-script-tests-in-forgejo-ci"
title: "Run platform-lint, doc-links, and script tests in Forgejo CI"
created: "2026-12-29T15:23:46Z"
updated: "2026-12-29T15:47:47Z"
stage: "implementing"
tags: ["review"]
surfaces: ["code"]
kind: "story"
domain: ["ops"]
---
## Context

`scripts/check-platform-invariants.ts`, `scripts/check-doc-links.py`, and `bun run test:scripts` currently run via local NextUp checks and staged pre-commit hooks, not as a dedicated job in `.forgejo/workflows/test-and-build.yml`.

## Motivation

Adding a fast CI job for these three checks closes the regression gap for ad-hoc commits or merges that bypass local hooks or NextUp delivery.

## Pointers

- `.forgejo/workflows/test-and-build.yml`
- `scripts/check-platform-invariants.ts`
- `scripts/check-doc-links.py`
- `package.json` (`test:scripts`)

## Acceptance

- A1. Add a `repo-checks` job to `.forgejo/workflows/test-and-build.yml` (running in `node:24.24` with Bun 1.3.12 + preinstalled Python 3) that runs:
  - `bun run scripts/check-platform-invariants.ts`
  - `python3 scripts/check-doc-links.py`
  - `bun run test:scripts`
- A2. Wire `repo-checks` into `test-e2e`, `build`, and `ci-result-summary` `needs` + `ci-result.json` JSON output so failures block builds and appear in triage summaries.
- A3. Verify all three commands pass cleanly locally AND inside a fresh `node:24.24` container (or identical environment), and verify YAML syntax / workflow integrity.
