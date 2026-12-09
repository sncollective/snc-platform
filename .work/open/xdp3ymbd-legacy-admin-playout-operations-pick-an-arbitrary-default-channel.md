---
id: "xdp3ymbd-legacy-admin-playout-operations-pick-an-arbitrary-default-channel"
title: "Legacy admin playout operations pick an arbitrary \"default\" channel"
created: "2026-12-01T15:17:05Z"
updated: "2026-12-09T16:40:16Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["playout"]
surfaces: ["api"]
---
## Intent

Some admin playout operations still resolve "the default active playout channel" with a query that has no ordering, so which channel they act on is arbitrary once there are two.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/services/playout.ts:31-38,168-246`: `SELECT … WHERE role = 'playout' AND isActive` with no `ORDER BY`.

## Acceptance

- A1. Every admin playout operation names its channel explicitly, or the legacy path is removed; no operation resolves a channel by an unordered query.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
