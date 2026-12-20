---
id: "1q3nvq92-show-s-nc-tv-fallback-playout-channel-lock-core-channels-from-deletion-and-sync-user-stories"
title: "Show S/NC TV fallback playout channel, lock core channels from deletion, and sync user stories"
created: "2026-12-20T06:03:24Z"
updated: "2026-12-20T06:03:24Z"
tags: ["review"]
surfaces: ["code","api","ui","docs"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["playout","streaming"]
---
Clarify how `S/NC TV` relates to its fallback playout channel on `/admin/playout`, protect core/referenced playout channels from accidental deletion in both API and UI, and synchronize `docs/user-stories.md` with current calendar and playout behavior.

## Acceptance
- [ ] `ChannelStatusSchema` (`packages/shared/src/schemas/streaming.ts`) and active channel projections (`apps/api/src/services/channels.ts` / `apps/api/src/routes/streaming.routes.ts` / `GET /api/playout/channels`) expose `defaultPlayoutChannelId` on broadcast channels (and/or `isCoreProtected` on playout channels referenced as an active broadcast channel's `defaultPlayoutChannelId`) without breaking existing consumers.
- [ ] `deactivatePlayoutChannel` (`apps/api/src/services/channels.ts`) refuses to deactivate any playout channel referenced as `defaultPlayoutChannelId` by an active broadcast channel, returning `409 Conflict` (`ConflictError`) with a clear explanation (and `DELETE /api/playout/channels/:id` documents/returns 409).
- [ ] `/admin/playout` (`apps/web/src/routes/admin/playout.tsx`) clearly displays `"Fallback playout: <channel name>"` on the `S/NC TV` status card when a default playout channel is configured, and disables the `Delete channel` button with an accessible explanation (e.g. `"Core fallback channel cannot be deleted"`) when the selected tab is protected.
- [ ] Update `docs/user-stories.md` so `US-09` accurately describes current stakeholder-only `/governance/calendar` & `/governance/projects` access (noting the planned unified public + role-scoped calendar) and `US-27` accurately describes `S/NC TV` broadcast fallback playout and core-channel deletion protection (keeping `US-12` and `US-26` aligned with profile editing and user search).
- [ ] Unit tests cover `deactivatePlayoutChannel` 409 guard on referenced fallback channels, `DELETE /api/playout/channels/:id` 409 response, and `/admin/playout` fallback label + protected delete-button UI.
- [ ] Commit product changes on the item branch with `Item: <prefix>` in the commit trailer; do not edit `.work/` files inside the worktree.
