---
id: "erxy4jx6-calendar-page-mobile-responsive-pass"
title: "Calendar page mobile responsive pass"
created: "2026-12-01T01:06:56Z"
updated: "2026-12-20T03:55:54Z"
workflow: "dev"
stage: "implementing"
domain: ["calendar","design-system"]
tags: ["bug","review"]
kind: "story"
surfaces: ["ui","e2e"]
release: "0.5.0"
---
The `/calendar` + `/governance/calendar` page (shared `routes/calendar.module.css`) isn't mobile-responsive. At 320-420px viewport:

- `.navRow` (Previous / Month label / Next) has no wrap; `.monthLabel` carries `min-width: 200px`; the Previous/Next buttons fall off the screen.
- `.filterRow` (event type / creator / audience selects) has no wrap; forces horizontal page scroll at narrow widths.
- Observed 2026-04-20 during `context-shell-mobile-sub-nav` review: horizontal page scroll on `/governance/calendar` also made the new sticky chip bar appear to "fall off horizontally" — a direct side-effect of the page forcing a wider-than-viewport layout.

Not caught by `responsive-overhaul`'s Unit 7 sweep — `calendar.module.css` wasn't in the 18-file audit of files with `max-width` media queries (the sweep was bounded to files that already had responsive styling to invert). The calendar page just had no responsive styling at all.

## Likely shape

- `.navRow`: stack Previous / Label / Next into column on mobile, OR wrap + drop the 200px min-width on the label.
- `.filterRow`: `flex-wrap: wrap` with sensible gap + stretch selects to fill rows.
- `.headerRow`: check the New Event button doesn't push the "Calendar" heading off-screen.

## Month-grid cramping (absorbed from calendar-month-view-vertical-mobile-polish, 2026-06-18)

The other half of the same mobile pass: at 320–420px the month view fits all 7 weekday columns but
cells become cramped and event labels truncate aggressively (observed "M..." for a day-long event) —
the `calendar-grid.module.css` `repeat(7, 1fr)` is structurally right; the issue is event chips have
nowhere to grow. `responsive-overhaul` explicitly parked calendar-grid as "None (appropriate — week
grid)", so this is net-new mobile treatment, not a re-do. Likely shape (one of):
- mobile-default `/calendar` to the existing Timeline toggle instead of Month;
- keep month but render event chips dots-only on narrow widths, tap-to-see-list;
- 3-day focus mode on mobile (narrower grid, wider cells).

## Verification when picked up

- [ ] `/calendar` at 320×568 shows Previous/Label/Next all in-bounds
- [ ] Filter selects wrap or stack cleanly, no horizontal page scroll
- [ ] `/governance/calendar` renders the ContextShell chip bar at correct position (not "off-screen horizontally" — should resolve as a side-effect of fixing the page's own overflow)
- [ ] Month grid usable for browsing + tapping events at 320×568; day-long event titles legible (not truncated to a single character); view toggle still works after whatever mobile default is chosen
- [ ] No regression at ≥768px

## Additional evidence (QA Probe 3, `y7m784tn`)
- `/governance/calendar` overflows horizontally by `+96px` (`scrollWidth: 486` at `390×844`) in both Month and Timeline views (light & dark) because `.filterRow` in `apps/web/src/routes/calendar.module.css` uses `flex-wrap: nowrap`.
- Active `Month` / `Timeline` toggle button fails WCAG AA contrast on `:hover` (**1.71:1** in dark mode, **3.09:1** in light mode) because `.toggleButton:hover { color: var(--color-text) }` overrides `.toggleButtonActive` (`color: var(--color-on-accent)`) in `apps/web/src/components/calendar/view-toggle.module.css`.
- **Test gap:** Add `/governance/calendar` (Month & Timeline) to `apps/e2e/tests/responsive/no-horizontal-scroll.spec.ts` and assert active toggle hover contrast `>= 4.5:1`.

## Acceptance

- [ ] `/governance/calendar` (and shared `routes/calendar.module.css`) renders with zero horizontal overflow (`scrollWidth <= clientWidth`) at `320px`–`420px` in both Month and Timeline views (light & dark), with `.navRow`, `.filterRow`, and `.headerRow` wrapping/stacking cleanly and the ContextShell chip bar aligned in-bounds.
- [ ] Month view is usable at `320px`–`420px` without single-character illegible event truncation (e.g. responsive chip/dot treatment or mobile-friendly day display), and desktop (`>= 768px`) layout is preserved.
- [ ] Active `Month` / `Timeline` toggle button in `apps/web/src/components/calendar/view-toggle.module.css` preserves `--color-on-accent` (WCAG AA `>= 4.5:1` contrast) on `:hover` in both light and dark modes.
- [ ] Add `/governance/calendar` (Month & Timeline) mobile overflow assertions and active-toggle hover contrast verification to unit/E2E tests (`apps/e2e/tests/responsive/no-horizontal-scroll.spec.ts` or dedicated spec).
- [ ] Commit product changes on the item branch with `Item: erxy4jx6` in the commit trailer; do not edit `.work/` files inside the worktree.
