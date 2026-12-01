---
id: "56sry8qj-s-nc-tv-broadcast-source-selector"
title: "S/NC TV Broadcast Source Selector"
created: "2026-12-01T01:08:40Z"
updated: "2026-12-01T07:42:43Z"
workflow: "dev"
stage: "backlog"
domain: ["streaming"]
kind: "feature"
---
Admin UI for choosing what's on air for S/NC TV: live creator, playout channel, or scheduled event. Intelligent priority-based fallback when nobody is actively managing (e.g., scheduled event > live creator > default playout channel). The `defaultPlayoutChannelId` on the channels table already supports this at the data layer. Enabled by the playout channel architecture rethink — playout channels become selectable sources in the broadcast source list.

## Current codebase context

Backend editorial control endpoints shipped in 0.4.0: `/api/playout/channels/:channelId/editorial/{mode,arm,take,manual}` and `channel_editorial_tiers` CRUD are already available. The remaining broadcast-source-selector work must consume that real control plane rather than recreate it.

`apps/web/src/routes/admin/playout.tsx` still renders `role === "broadcast"` only as a read-only banner, and `EditorialSurface` wires only queue/pool CRUD. Scheduled-event tiers remain deferred. Scope the UI and priority/fallback work against those current capabilities and exclusions.
