---
id: "jejr9dvq-one-websocket-connection-for-chat-and-notifications"
title: "One WebSocket connection for chat and notifications"
created: "2026-12-01T07:41:36Z"
updated: "2026-12-01T07:41:36Z"
workflow: "dev"
stage: "backlog"
kind: "feature"
domain: ["streaming","community"]
---
## Intent

The web client opens two separate reconnecting WebSockets to the same endpoint, one for chat and one for notifications. How they share a connection is a design choice.

Source: the April 2026 refactor-scan findings batch (`n7d9caav`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/web/src/contexts/chat-context.tsx:268` and `apps/web/src/contexts/notification-context.tsx:52`.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
