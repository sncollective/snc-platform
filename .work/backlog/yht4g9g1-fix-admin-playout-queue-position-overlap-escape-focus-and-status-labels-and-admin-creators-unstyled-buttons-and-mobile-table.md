---
id: "yht4g9g1-fix-admin-playout-queue-position-overlap-escape-focus-and-status-labels-and-admin-creators-unstyled-buttons-and-mobile-table"
title: "Fix /admin/playout queue position overlap, Escape focus and status labels, and /admin/creators unstyled buttons and mobile table"
created: "2026-12-20T03:39:34Z"
updated: "2026-12-20T03:39:34Z"
stage: "backlog"
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probes 1 & 3):
- `/admin/playout` (`US-27`): queue rows render raw 6-digit DB `position` (`610071Title`) colliding into track titles; `+ New Channel` and `+ Create New` inline forms lack initial focus and `Escape` dismissal; status badges (`● Live` vs `On Air` vs `SCHEDULED`) conflict with `/live` and top `S/NC TV` Now Playing stays static.
- `/admin/creators` (`US-26`): 4 buttons (`Invite Creator`, `Create Creator`, `Create`, `Cancel`) have empty `className=""` and render as raw OS-default browser buttons; mobile (`390×844`) table pushes `Deactivate`/`Archive` actions off-screen with no scroll cue or card layout.
