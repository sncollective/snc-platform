---
id: "hsns6p75-the-stream-ended-chat-notice-is-sent-to-a-channel-id-instead-of-a-room-id"
title: "The stream-ended chat notice is sent to a channel id instead of a room id"
created: "2026-12-01T15:17:00Z"
updated: "2026-12-01T15:36:58Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["streaming","community"]
surfaces: ["api"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

When a creator's stream ends, viewers in chat are meant to be told. The notice is addressed with the wrong identifier, so it reaches nobody.

Source: the 2026-11-30 repository evaluation. The call site was confirmed by a second read; that room ids differ from channel ids was reported by one reviewer. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/services/stream-lifecycle.ts:106-109`: `broadcastToRoom(channelId, { type: "room_closed", roomId: channelId })`. Every other caller passes a room id. Rooms are keyed by `chat_rooms.id`, a separate identifier (`apps/api/src/services/chat.ts:179`, `apps/api/src/services/chat-rooms.ts:98-108`; client join at `apps/web/src/components/chat/chat-panel.tsx:52-59`).

## Acceptance

- A1. Viewers joined to a channel's room receive the stream-ended notice, proven by a test that fails on the current code.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
