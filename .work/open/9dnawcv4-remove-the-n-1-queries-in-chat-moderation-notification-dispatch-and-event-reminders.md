---
id: "9dnawcv4-remove-the-n-1-queries-in-chat-moderation-notification-dispatch-and-event-reminders"
title: "Remove the N+1 queries in chat moderation, notification dispatch and event reminders"
created: "2026-12-01T07:41:35Z"
updated: "2026-12-09T18:30:48Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["community","streaming"]
surfaces: ["api"]
---
## Intent

Three loops issue a query per row.

Source: the April 2026 refactor-scan findings batch (`n7d9caav`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/api/src/services/chat-moderation.ts:296-300`.
- `apps/api/src/services/notification-dispatch.ts:106-122`: per-member preference query, insert and `boss.send`.
- `apps/api/src/jobs/handlers/event-reminder.ts:46-47`.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
