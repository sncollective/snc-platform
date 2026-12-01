---
id: "qqyd3rat-one-owner-for-what-may-air-on-a-channel"
title: "One owner for what may air on a channel"
created: "2026-12-01T15:17:13Z"
updated: "2026-12-01T15:17:13Z"
workflow: "dev"
stage: "backlog"
kind: "feature"
domain: ["playout"]
---
## Intent

Whether a thing may air on a channel, which URI plays it, which tenant scope applies and which item rotates next are each decided in several modules, and the copies disagree. That is how the pool-rotation defect arose. Give the playout domain one module that owns the airable source on a channel, and have the queue, auto-fill, prefetch, the pool/next callback and the pool listings ask it. The interface is not designed yet; that is this item's first step.

Source: the 2026-11-30 repository evaluation. From the architecture review in the same evaluation (candidate 1 of 10, rated Strong). File and line references are from that pass and should be re-checked before work starts.

## Findings

- Involved: `apps/api/src/services/editorial-control.ts` (`resolvePoolNextUri`), `playout/auto-fill.ts`, `playout/content-pool.ts`, `playout/prefetch.ts`, `playout/queue-control.ts`, `playout/pool-scope.ts`, `playout/queue-projections.ts`, `editorial-config.ts` (`PoolScope`, `poolContentScope`), `playout-topology.ts` (a second `PoolScope` and an inline mirror), the pool/next handler in `routes/playout-channels.routes.ts`.
- Every dependency is PostgreSQL, so the module can be tested in the existing integration lane with no new adapters.
- It would make the parked question of unifying playout items and content an internal change.
- Related open items: the pool-rotation defect (fix that first, in place), the null-creator pool-scope item, and the playout-items and content unification item.

## Acceptance

- A1. One module answers readiness, playable URI, scope and rotation for a channel, and no caller re-derives them.
- A2. The module's behaviour is proven through its own interface against the real database.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
