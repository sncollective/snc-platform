---
id: "z0the2bw-promise-safety-catch-or-await-the-fire-and-forget-calls"
title: "Promise safety: catch or await the fire-and-forget calls"
created: "2026-12-01T07:41:34Z"
updated: "2026-12-01T16:25:24Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["streaming","community"]
surfaces: ["api","ui"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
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

The 2026-11-30 repository evaluation found the same pattern more widely; these are part of this item:

- `apps/api/src/routes/chat.routes.ts:187,205,220,257-281,289,322,352,381,408`: `void promise.then(...)` with no rejection handler.
- `apps/api/src/services/channels.ts:336,352` and `apps/api/src/jobs/handlers/transcode.ts:65`: the same shape.
- No `unhandledRejection` or `uncaughtException` handler anywhere in `apps/api/src`, so one failed chat insert or notification query can end the API process.
- `apps/api/src/app.ts:165-232`: chat, playout, simulcast, notification-inbox and Mastodon routes are mounted from detached dynamic imports; if one rejects, the server starts without those routes with one error log line.

A linter rule that would catch new cases is tracked as its own item.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
