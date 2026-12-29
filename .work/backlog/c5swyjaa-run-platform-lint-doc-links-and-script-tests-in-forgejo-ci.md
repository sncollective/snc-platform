---
id: "c5swyjaa-run-platform-lint-doc-links-and-script-tests-in-forgejo-ci"
title: "Run platform-lint, doc-links, and script tests in Forgejo CI"
created: "2026-12-29T15:23:46Z"
updated: "2026-12-29T15:23:46Z"
stage: "backlog"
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
