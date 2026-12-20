---
id: "498g0581-fix-live-desktop-layout-and-scheduled-live-badge-stream-key-escape-simulcast-copy-and-silent-oauth-ssrf-errors"
title: "Fix /live desktop layout and scheduled LIVE badge, stream-key escape, simulcast copy, and silent OAuth/SSRF errors"
created: "2026-12-20T03:39:31Z"
updated: "2026-12-20T03:55:57Z"
stage: "implementing"
tags: ["bug","review"]
surfaces: ["api","ui"]
release: "0.5.0"
kind: "story"
domain: ["streaming","design-system"]
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probe 1):
- `/live` desktop (`US-06`): empty 340px right-hand `_chatPortal` rail during scheduled playout, `<main overflow: hidden>` clipping footer, Theater mode overlay offset (`x=0` vs video `x=32`), missing `<h1>`, and red Vidstack `LIVE` badge shown during `scheduled-playout` (`live.tsx:328`).
- `/creators/:id/manage/streaming` (`US-21`): literal `\u2026` rendered in Active/Revoked stream keys (`streaming.tsx:343,371`); contradictory simulcast timing copy (`Changes apply the next time you start streaming` vs `take effect immediately`); silent `503` on unconfigured `Connect Twitch` / `Connect YouTube` buttons.
- Creator & Admin simulcast (`US-21`, `US-28`): SSRF-blocked RTMP URLs display unactionable `"Request validation failed"` instead of naming field/reason; mobile `/admin/simulcast` cards hide `RTMP URL` and render oversized subtitle.

## Acceptance

- [ ] `/live` desktop layout removes the empty 340px `_chatPortal` rail during scheduled playout when chat is inactive, fixes `<main>` clipping of the footer, aligns Theater mode overlay with the video container, renders an accessible `<h1>`, and suppresses the red Vidstack `LIVE` badge during `scheduled-playout`.
- [ ] `/creators/:id/manage/streaming` renders an actual Unicode ellipsis (`…`) instead of literal `\u2026` in Active/Revoked stream keys (`streaming.tsx`), reconciles contradictory simulcast timing copy, and surfaces a clear unavailable/configuration notice instead of a silent `503` when `Connect Twitch` / `Connect YouTube` OAuth is unconfigured.
- [ ] Creator & Admin simulcast forms surface the specific field/reason message on SSRF-blocked RTMP URLs (instead of generic `"Request validation failed"`), and mobile `/admin/simulcast` cards display `RTMP URL` cleanly with proportionate subtitle sizing.
- [ ] Unit tests cover `/live` scheduled-playout badge/layout, stream-key formatting, OAuth unconfigured error handling, and SSRF validation error surfacing.
- [ ] Commit product changes on the item branch with `Item: 498g0581` in the commit trailer; do not edit `.work/` files inside the worktree.
