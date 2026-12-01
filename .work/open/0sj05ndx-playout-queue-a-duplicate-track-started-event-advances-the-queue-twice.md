---
id: "0sj05ndx-playout-queue-a-duplicate-track-started-event-advances-the-queue-twice"
title: "Playout queue: a duplicate track-started event advances the queue twice"
created: "2026-12-01T15:17:03Z"
updated: "2026-12-01T16:03:31Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["playout"]
surfaces: ["api"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

The track-started callback advances whatever is next without checking which track started.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/services/playout/queue-control.ts:32-75`, `apps/api/src/services/playout-queue-transitions.ts:94-112`: `onTrackStarted` only logs the `uri`. A duplicate or concurrent event advances the queue twice or leaves two rows `playing`; the next event then marks only one played.

## Acceptance

- A1. A repeated track-started event for the same track changes nothing, proven by a test that fails on the current code.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
