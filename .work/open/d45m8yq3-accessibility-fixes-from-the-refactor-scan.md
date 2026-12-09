---
id: "d45m8yq3-accessibility-fixes-from-the-refactor-scan"
title: "Accessibility fixes from the refactor scan"
created: "2026-12-01T07:41:37Z"
updated: "2026-12-09T07:09:54Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["design-system"]
surfaces: ["ui"]
---
## Intent

Accessibility defects found by the scan that are still present. Six others from the same scan were fixed.

Source: the April 2026 refactor-scan findings batch (`n7d9caav`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/web/src/components/chat/chat-panel.tsx:106-117`: chat room tabs lack `role="tab"`.
- `apps/web/src/components/creator/follow-button.tsx:69`: `FollowButton` uses `disabled`, which removes it from the tab order.
- `featured-creators.tsx:32`, `whats-on.tsx:36`: landing scroll containers are focusable with no focus style.
- `apps/web/src/routes/admin/playout.tsx:248`: the playout tablist has no arrow-key navigation.
- `apps/web/src/routes/admin/creators.tsx:86,97,105,116,345,348,389`: buttons without `type`.
- `apps/web/src/routes/creators/$creatorId/manage/calendar.tsx:31`: heading levels start at `h2`.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).

## Re-check

Each finding was checked against the current source on 2026-12-09 rather than accepted from the original scan.

- Repaired: chat room controls now expose tab semantics and keyboard navigation; the unauthenticated follow action remains focusable with `aria-disabled`; playout channels use roving tabs with Arrow, Home, and End navigation; all admin creator buttons have explicit types; and the manage calendar route starts with an `h1`.
- Declined: the two landing scroll containers already have a visible keyboard focus style from the global `:focus-visible` rule in `apps/web/src/styles/global.css` (a 2px `var(--color-focus)` outline with a 2px offset). Both focusable regions match that rule, so duplicate component-level focus CSS is unnecessary.

The five repaired findings have regression assertions that failed against the unrepaired implementation and passed after the fixes.
