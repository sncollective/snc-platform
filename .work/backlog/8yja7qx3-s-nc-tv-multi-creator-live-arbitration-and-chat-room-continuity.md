---
id: "8yja7qx3-s-nc-tv-multi-creator-live-arbitration-and-chat-room-continuity"
title: "S/NC TV multi-creator live arbitration and chat-room continuity"
created: "2026-12-01T01:08:23Z"
updated: "2026-12-01T07:42:52Z"
workflow: "dev"
stage: "backlog"
domain: ["streaming","playout"]
kind: "feature"
---
S/NC TV is the unified broadcast channel (`type: "broadcast"`). When a creator (e.g., Maya) goes live on their own channel, S/NC TV should carry that stream on its own HLS output so anyone watching S/NC TV sees whoever's currently live. Today S/NC TV appears to have its own independent output (probably a liquidsoap schedule) and doesn't route live creator streams through it.

Surfaced 2026-04-22 during `mini-player-stream-end-spinner` review — observed Maya's stream appeared on her own channel but S/NC TV stayed on whatever was already playing.

Scope questions to resolve when picked up:

- Does S/NC TV forward to / ingest the live creator's RTMP stream via SRS `forward`, or does liquidsoap pick up the creator's HLS as a fallback input?
- Priority ordering when multiple creators are live simultaneously (Animal Future doesn't hit this, but soon).
- Behavior when no creator is live — S/NC TV falls back to its current default output? A playout loop?
- Chat continuity — does the S/NC TV chat room persist or follow the currently-featured creator's room?

## Current codebase context

Single-creator mirroring onto S/NC TV has already shipped in `apps/api/src/services/streaming-callbacks.ts`: the `on_forward` path forwards the live creator to `:1936/live/stream`. Do not reimplement that baseline.

The remaining work is concurrent multi-creator live priority/arbitration and S/NC TV chat-room continuity. Resolve deterministic priority when multiple creators are live, fallback behavior after the selected creator stops, and whether the S/NC TV chat room persists or follows the featured creator without disturbing the shipped single-creator path.
