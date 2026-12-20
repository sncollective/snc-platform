---
id: "qsgnb6rp-fix-manage-join-hydration-mismatch-locked-content-subscription-off-503-cta-mobile-settings-overflow-press-editor-clip-and-manage-auth-polish"
title: "Fix /manage/join hydration mismatch, locked-content subscription-OFF 503 CTA, mobile Settings overflow, Press Editor clip, and Manage/Auth polish"
created: "2026-12-20T03:39:37Z"
updated: "2026-12-20T03:39:37Z"
stage: "backlog"
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probes 1, 2, 3):
- `/creators/:id/manage/join` (`US-20`): React SSR hydration mismatch `pageerror` on every load (`+ http://localhost:3082/join/...` vs `- /join/...`).
- Locked subscriber-only content (`US-03` / `US-29`): renders active `$4.99 / mo Subscribe` CTA while `subscription` flag is OFF, firing `POST /api/subscriptions/checkout` -> silent `503`.
- `/creators/:id/manage/settings` (`US-15`): Social Links row overflows mobile (`390×844`) by `+98px`.
- `/creators/:id/manage/press` (`US-18`): desktop tab bar clips `"Links & contact"` at `1440px`; unpublished empty kits show `"Complete"` badges and enabled `"Unpublish"` / `"View live"` (`404`); internal federation/design-system copy leaks (`draft-isolated`, `Records voice`).
- Creator Manage polish (`US-14`, `US-16`, `US-17`): Content Edit desktop dropzone overlaps `DETAILS` sidebar; 3 simultaneous `aria-current="page"` links in desktop sidebar; missing `<h1>` on 5 Manage pages; mobile chip bar doesn't scroll active tab into view; Photo Studio internal engineering copy (`W3C DTCG`, `Stage 1`, `fast-union`, attachment note) and truncated `Surface tier` select.
- Auth/Settings polish (`US-10`, `US-12`): `/forgot-password` shows `"Invalid OTP"`, lacks sent confirmation/resend, and left-aligns/underlines success `Log in` button; `/settings/notifications` `Off` pill visual contrast.
