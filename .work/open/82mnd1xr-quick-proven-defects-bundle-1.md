---
id: "82mnd1xr-quick-proven-defects-bundle-1"
title: "Quick, proven defects (bundle 1)"
created: "2026-12-01T15:36:55Z"
updated: "2026-12-01T15:36:55Z"
workflow: "dev"
surfaces: ["api","ui","code"]
stage: "coordinating"
kind: "epic"
---
## Intent

The first bundle pulled from the backlog after the 2026-12-01 cut: small defects that are
already located in the code, can be proven with the unit and integration suites that are
green today, and need no operator decision. One bundle is in flight at a time; this one is
finished, or its leftovers consciously returned to the backlog, before the next opens.

Each child starts from a test that fails on the current code. Implementation is dispatched
to Kimi and GLM workers in isolated worktrees; the coordinator reviews each diff before it
reaches `main`, which gives every change a cross-family read.

Caller: operator, 2026-12-01 ("start bundle 1. Yes dispatch").

## Acceptance

- A1. Every child is closed with its checks passing, or returned to the backlog with the
  reason recorded on it.
- A2. No child is closed on a test that would pass with the behaviour still broken.

## Boundaries

- Defects that need the live streaming stack to verify belong to the playout and streaming
  reliability bundle, not here.
