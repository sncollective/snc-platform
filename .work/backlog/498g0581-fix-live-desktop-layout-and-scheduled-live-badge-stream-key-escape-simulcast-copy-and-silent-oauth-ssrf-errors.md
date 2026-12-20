---
id: "498g0581-fix-live-desktop-layout-and-scheduled-live-badge-stream-key-escape-simulcast-copy-and-silent-oauth-ssrf-errors"
title: "Fix /live desktop layout and scheduled LIVE badge, stream-key escape, simulcast copy, and silent OAuth/SSRF errors"
created: "2026-12-20T03:39:31Z"
updated: "2026-12-20T03:39:31Z"
stage: "backlog"
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probe 1):
- `/live` desktop (`US-06`): empty 340px right-hand `_chatPortal` rail during scheduled playout, `<main overflow: hidden>` clipping footer, Theater mode overlay offset (`x=0` vs video `x=32`), missing `<h1>`, and red Vidstack `LIVE` badge shown during `scheduled-playout` (`live.tsx:328`).
- `/creators/:id/manage/streaming` (`US-21`): literal `\u2026` rendered in Active/Revoked stream keys (`streaming.tsx:343,371`); contradictory simulcast timing copy (`Changes apply the next time you start streaming` vs `take effect immediately`); silent `503` on unconfigured `Connect Twitch` / `Connect YouTube` buttons.
- Creator & Admin simulcast (`US-21`, `US-28`): SSRF-blocked RTMP URLs display unactionable `"Request validation failed"` instead of naming field/reason; mobile `/admin/simulcast` cards hide `RTMP URL` and render oversized subtitle.
