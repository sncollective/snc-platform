---
id: "qsgnb6rp-fix-manage-join-hydration-mismatch-locked-content-subscription-off-503-cta-mobile-settings-overflow-press-editor-clip-and-manage-auth-polish"
title: "Fix /manage/join hydration mismatch, locked-content subscription-OFF 503 CTA, mobile Settings overflow, Press Editor clip, and Manage/Auth polish"
created: "2026-12-20T03:39:37Z"
updated: "2026-12-20T03:56:05Z"
stage: "implementing"
tags: ["bug","review"]
surfaces: ["ui"]
release: "0.5.0"
kind: "story"
domain: ["creators","content","press","identity","design-system"]
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probes 1, 2, 3):
- `/creators/:id/manage/join` (`US-20`): React SSR hydration mismatch `pageerror` on every load (`+ http://localhost:3082/join/...` vs `- /join/...`).
- Locked subscriber-only content (`US-03` / `US-29`): renders active `$4.99 / mo Subscribe` CTA while `subscription` flag is OFF, firing `POST /api/subscriptions/checkout` -> silent `503`.
- `/creators/:id/manage/settings` (`US-15`): Social Links row overflows mobile (`390×844`) by `+98px`.
- `/creators/:id/manage/press` (`US-18`): desktop tab bar clips `"Links & contact"` at `1440px`; unpublished empty kits show `"Complete"` badges and enabled `"Unpublish"` / `"View live"` (`404`); internal federation/design-system copy leaks (`draft-isolated`, `Records voice`).
- Creator Manage polish (`US-14`, `US-16`, `US-17`): Content Edit desktop dropzone overlaps `DETAILS` sidebar; 3 simultaneous `aria-current="page"` links in desktop sidebar; missing `<h1>` on 5 Manage pages; mobile chip bar doesn't scroll active tab into view; Photo Studio internal engineering copy (`W3C DTCG`, `Stage 1`, `fast-union`, attachment note) and truncated `Surface tier` select.
- Auth/Settings polish (`US-10`, `US-12`): `/forgot-password` shows `"Invalid OTP"`, lacks sent confirmation/resend, and left-aligns/underlines success `Log in` button; `/settings/notifications` `Off` pill visual contrast.

## Acceptance

- [ ] `/creators/:id/manage/join` renders without a React SSR hydration mismatch error (`window.location.origin` deferred safely to client effect or relative URL hydrated cleanly).
- [ ] Locked subscriber-only content checks the `subscription` feature flag before rendering an active `$4.99 / mo Subscribe` checkout CTA (hiding checkout or showing a clear unavailable message instead of firing a silent `503` to `POST /api/subscriptions/checkout`).
- [ ] `/creators/:id/manage/settings` Social Links row fits within `390x844` with zero horizontal overflow.
- [ ] `/creators/:id/manage/press` fits all tabs (`Links & contact` unclipped at `1440px`), does not show `"Complete"` badges or enabled `"Unpublish"`/`"View live"` controls for unpublished/empty kits, and replaces internal jargon (`draft-isolated`, `Records voice`) with plain user-facing copy.
- [ ] Creator Manage polish: fix Content Edit desktop dropzone overlapping `DETAILS` sidebar; ensure only the single active nav link sets `aria-current="page"` in desktop sidebar; provide a single semantic `<h1>` on Manage pages missing one; scroll active tab into view in mobile chip bar; replace internal engineering copy in Photo Studio (`W3C DTCG`, `Stage 1`, `fast-union`, attachment note) and fix truncated `Surface tier` select.
- [ ] Auth/Settings polish: improve `/forgot-password` OTP error copy, sent confirmation/resend affordance, and centered un-underlined success `Log in` button; improve `/settings/notifications` `Off` pill contrast.
- [ ] Unit tests cover hydration-safe `/manage/join`, subscription-OFF locked content CTA, press kit empty/unpublished state controls, manage sidebar `aria-current`, and `/forgot-password` UX.
- [ ] Commit product changes on the item branch with `Item: qsgnb6rp` in the commit trailer; do not edit `.work/` files inside the worktree.
