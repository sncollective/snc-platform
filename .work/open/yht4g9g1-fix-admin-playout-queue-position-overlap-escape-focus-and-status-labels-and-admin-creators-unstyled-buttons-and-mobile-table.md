---
id: "yht4g9g1-fix-admin-playout-queue-position-overlap-escape-focus-and-status-labels-and-admin-creators-unstyled-buttons-and-mobile-table"
title: "Fix /admin/playout queue position overlap, Escape focus and status labels, and /admin/creators unstyled buttons and mobile table"
created: "2026-12-20T03:39:34Z"
updated: "2026-12-20T03:56:01Z"
stage: "implementing"
tags: ["bug","review"]
surfaces: ["ui"]
release: "0.5.0"
kind: "story"
domain: ["playout","creators","design-system"]
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probes 1 & 3):
- `/admin/playout` (`US-27`): queue rows render raw 6-digit DB `position` (`610071Title`) colliding into track titles; `+ New Channel` and `+ Create New` inline forms lack initial focus and `Escape` dismissal; status badges (`● Live` vs `On Air` vs `SCHEDULED`) conflict with `/live` and top `S/NC TV` Now Playing stays static.
- `/admin/creators` (`US-26`): 4 buttons (`Invite Creator`, `Create Creator`, `Create`, `Cancel`) have empty `className=""` and render as raw OS-default browser buttons; mobile (`390×844`) table pushes `Deactivate`/`Archive` actions off-screen with no scroll cue or card layout.

## Acceptance

- [ ] `/admin/playout` displays human-readable 1-based queue indices (not raw 6-digit DB `position` colliding into track titles), focuses the first input and supports `Escape` dismissal on `+ New Channel` and `+ Create New` inline forms, aligns channel status labels consistently with `/live` (`SCHEDULED` / `LIVE` / `OFFLINE`), and keeps the top `S/NC TV` Now Playing summary synced with active playout state.
- [ ] `/admin/creators` styles all 4 action buttons (`Invite Creator`, `Create Creator`, `Create`, `Cancel`) with semantic design-system button classes (no empty `className=""` raw browser buttons) and gives the mobile (`390x844`) table a responsive card or clearly accessible layout so `Deactivate`/`Archive` actions are never clipped off-screen.
- [ ] Unit tests cover `/admin/playout` queue index display, form focus/`Escape`, status label consistency, and `/admin/creators` button styling/responsive structure.
- [ ] Commit product changes on the item branch with `Item: yht4g9g1` in the commit trailer; do not edit `.work/` files inside the worktree.
