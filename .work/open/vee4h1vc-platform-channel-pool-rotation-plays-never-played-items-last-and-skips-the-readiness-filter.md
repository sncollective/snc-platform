---
id: "vee4h1vc-platform-channel-pool-rotation-plays-never-played-items-last-and-skips-the-readiness-filter"
title: "Platform-channel pool rotation plays never-played items last and skips the readiness filter"
created: "2026-12-01T15:16:59Z"
updated: "2026-12-01T16:03:33Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["playout"]
surfaces: ["api"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

When nobody is operating a platform channel, the pool decides what airs. Its rotation query disagrees with the two other copies of the same rule, so new items wait behind everything already played and items that are not ready can be chosen.

Source: the 2026-11-30 repository evaluation. Found by one reviewer and confirmed by a second read of the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/services/editorial-control.ts` (`resolvePoolNextUri`): the creator-channel branch orders by `last_played_at ASC NULLS FIRST`; the platform-channel branch uses `asc(channelContent.lastPlayedAt)`, which in PostgreSQL puts never-played rows last. Its own comment says nulls first.
- The same platform branch applies no readiness or type filter, while `apps/api/src/services/playout/auto-fill.ts:59,82-83` requires `processing_status = 'ready'` and `type = 'video'`.

## Acceptance

- A1. On a platform channel a never-played pool item is chosen before a played one, and an item that is not ready is never chosen, proven against the real database.
- A2. The open `pool/next` hot-loop item is re-checked after this lands; this may or may not be its cause.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
