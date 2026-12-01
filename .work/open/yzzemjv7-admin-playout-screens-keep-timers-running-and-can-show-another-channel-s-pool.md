---
id: "yzzemjv7-admin-playout-screens-keep-timers-running-and-can-show-another-channel-s-pool"
title: "Admin playout screens keep timers running and can show another channel's pool"
created: "2026-12-01T15:17:05Z"
updated: "2026-12-01T16:25:29Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["playout","design-system"]
surfaces: ["ui"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

Intervals on the admin playout screens are not cleared and close over the channel selected when they started.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/web/src/routes/admin/playout.tsx:153-178`, `apps/web/src/components/playout/editorial-surface.tsx:286-298`: `setInterval` handles are never cleared on unmount. After deleting a channel the health poll keeps querying it; switching channel within six seconds of an upload lets the old channel's pool overwrite the new one. The 3 x 2s ingest poll cannot observe an ingest that takes longer than six seconds.

## Acceptance

- A1. Each finding is repaired with a test that fails on the unrepaired code, or explicitly declined here with the reason.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
