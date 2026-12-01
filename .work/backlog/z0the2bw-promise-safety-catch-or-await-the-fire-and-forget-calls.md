---
id: "z0the2bw-promise-safety-catch-or-await-the-fire-and-forget-calls"
title: "Promise safety: catch or await the fire-and-forget calls"
created: "2026-12-01T07:41:34Z"
updated: "2026-12-01T07:41:34Z"
workflow: "dev"
tags: ["bug"]
stage: "backlog"
kind: "story"
domain: ["streaming","community"]
---
## Intent

Promises started and never awaited or caught. A rejection in any of them is an unhandled rejection in the single API process, or a silent failure in the browser.

Source: the April 2026 refactor-scan findings batch (`n7d9caav`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/api/src/routes/chat.routes.ts:219-241`: `void ….then(async …)` with no `.catch`.
- `apps/api/src/services/streaming-callbacks.ts:173`: `void dispatchNotification(...)` with no `.catch`.
- `apps/api/src/services/notification-inbox.ts:72,144,162`: three `void pushUnreadCount()`.
- `apps/api/src/scripts/seed-channels.ts`: bare `main()`.
- `apps/web/src/contexts/chat-context.tsx:363`: untracked `setTimeout`.

## Notes

The 2026-11-30 repository evaluation found the same pattern more widely (ten unguarded chains in `chat.routes.ts`, no `unhandledRejection` handler, no linter rule for floating promises). Those wider findings are not yet items.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
