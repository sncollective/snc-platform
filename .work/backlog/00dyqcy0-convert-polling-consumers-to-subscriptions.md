---
id: "00dyqcy0-convert-polling-consumers-to-subscriptions"
title: "Convert polling consumers to subscriptions"
created: "2026-12-01T01:06:36Z"
updated: "2026-12-01T01:06:36Z"
workflow: "dev"
surfaces: ["api","ui"]
stage: "backlog"
parent: "fhnkp0m5-the-server-knows-first-delete-the-polling"
kind: "feature"
domain: ["streaming"]
---
## Brief
Convert the two polling consumers to spine subscriptions: the admin playout queue view
(`apps/web/src/routes/admin/playout.tsx`, 3s interval) and the global player live-status
check (`apps/web/src/components/media/global-player.tsx`, 10s interval, every user).
Subscription hook with automatic fallback to polling when the EventSource fails — which
is why this depends on `refactor-use-polling-hook-extraction` (in-flight): the extracted
`usePolling` hook becomes the fallback layer, and both features touch the same call
sites, so let it land first.

Coordination note (2026-06-12): `streaming-playout-ux-review` may trigger redesigns of
exactly these screens. If a redesign proceeds for a surface, that surface's conversion
moves into the redesign work (screens born subscribed) and this feature shrinks to the
surfaces the redesign doesn't touch. Check the review's outcome before designing this.

**Review outcome (2026-06-12): fully absorbed.** Both consumer screens went
redesign-GO — viewer → `live-experience-redesign`, admin → `playout-admin-redesign` —
and each redesign epic carries the born-subscribed mandate. When those epics reach
epic-design, this feature should be closed as absorbed (or retargeted if a
non-redesigned polling consumer emerges).

## Context

The following legacy prerequisites were already complete at migration. They are retained as historical context rather than live NextUp dependencies:
- `bold-event-spine-publishers`
- `refactor-use-polling-hook-extraction`
