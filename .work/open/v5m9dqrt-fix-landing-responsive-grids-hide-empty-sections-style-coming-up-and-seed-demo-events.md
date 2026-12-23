---
id: "v5m9dqrt-fix-landing-responsive-grids-hide-empty-sections-style-coming-up-and-seed-demo-events"
title: "Fix landing responsive grids, hide empty sections, style Coming Up, and seed demo events"
created: "2026-12-23T17:18:44Z"
updated: "2026-12-23T17:19:06Z"
tags: ["review"]
surfaces: ["ui","api"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["design-system"]
---
## Context

Operator review of the live landing page (`/`) across mobile, ~700px tablet, and desktop widths surfaced three layout issues, confirmed against an interactive mockup (`.mockups/screens/coming-up-and-widths/index.html`):
1. `Creators` locks every card to a fixed `232px` horizontal flex item at all widths, leaving a ~176px right gap on desktop above `Support the Collective`; `What's On` and `Hero` buttons stay in mobile layout until `768px`, leaving awkward gaps at `640–767px`.
2. Empty dynamic landing sections (`What's On`, `Fresh Drops`, `Coming Up`, `Creators`) render hollow empty-state boxes on `/` instead of hiding cleanly when there are zero items.
3. `Coming Up` (`EventCard`) predates Wave 4 styling (flat full-width desktop rows, squeezed mobile text column) and `seed-demo.ts` seeds zero public upcoming events so `Coming Up` is never populated on dev/Demo.

## Scope

- Landing UI components & CSS under `apps/web/src/components/landing/`: `hero-section.module.css`, `whats-on.tsx`, `whats-on.module.css`, `channel-card.module.css`, `recent-content.tsx`, `coming-up.tsx`, `coming-up.module.css`, `event-card.tsx`, `event-card.module.css`, `featured-creators.tsx`, `featured-creators.module.css`.
- Demo seed script: `apps/api/src/scripts/seed-demo.ts` (seed 3 relative-dated public upcoming events).
- Unit tests under `apps/web/tests/unit/components/landing/` and `apps/web/tests/unit/styles/`.

## Acceptance

- **A1 — Hide empty dynamic landing sections (`WhatsOn`, `RecentContent`, `ComingUp`, `FeaturedCreators`):**
  - Return `null` when the section's list is empty (`channels.channels.length === 0`, `items.length === 0`, `events.length === 0`, `creators.length === 0`). Remove dead empty-state styles/imports that are no longer used by those components.
  - Dedicated routes (`/feed`, `/creators`, `/live`, `/merch`) keep their own empty states untouched.
- **A2 — Responsive landing section grids (`HeroSection`, `WhatsOn` + `ChannelCard`, `FeaturedCreators`):**
  - `HeroSection`: switch `.actions` to `flex-direction: row` and `.primaryCta` / `.secondaryCta` to `width: auto; max-width: none` at `@media (min-width: 640px)` instead of `768px`.
  - `WhatsOn` + `ChannelCard`: set `data-count={channels.channels.length}` on `.channelStrip`; switch `.channelStrip` to `display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); overflow: visible; padding-bottom: 0;` and `.card` / `.cardLive` to `max-width: none` + `--surface-depth-card-barred` at `@media (min-width: 640px)`. Cap `[data-count="1"]` on desktop/tablet (`>= 640px`) to `grid-template-columns: minmax(0, 560px)` so a single channel does not stretch awkwardly across `1152px`.
  - `FeaturedCreators`: set `data-count={ordered.length}` on `.scrollContainer`; keep horizontal scroll-snap on phones (`< 640px`), switch to a 2-column grid (`repeat(2, minmax(0, 1fr))`) at `@media (min-width: 640px)` (clearing `.scrollItem`'s fixed `width: 232px` / `flex: 0 0 232px` to `width: auto; min-width: 0;`), and switch to `repeat(auto-fit, minmax(220px, 1fr))` at `@media (min-width: 1024px)`. Cap `[data-count="1"]` at `>= 640px` to `grid-template-columns: minmax(0, 360px)`.
- **A3 — `Coming Up` Wave 4 grid + mobile-first `EventCard` (`coming-up.tsx`, `coming-up.module.css`, `event-card.module.css`):**
  - `ComingUp`: set `data-count={events.length}` on `.eventList`. Use CSS Grid (`grid-template-columns: minmax(0, 1fr); gap: var(--space-md)`) on mobile and for 1 event; at `@media (min-width: 768px)` switch `data-count` >= 2 (`:not([data-count="1"])`) to `repeat(2, minmax(0, 1fr))`, and for odd counts `>= 3` (`[data-count="3"]`, `[data-count="5"]`) promote `:first-child` full-width (`grid-column: 1 / -1`) as a "Next Up" spotlight so lower rows pair cleanly edge-to-edge with zero orphan half-row.
  - `EventCard`: apply Wave 4 styling using semantic tokens ONLY (zero raw colors, zero new `color-leaks.test.ts` exemptions, mobile-first breakpoints `640px`/`768px`/`1024px` only):
    - `#9` `--surface-depth-card` elevation (`height: 100%`) and voice-colored hover border (`var(--item-unit-accent, var(--color-accent))`) + `--shadow-sm`.
    - `#3` solid imprint badge for `.typeTag` (`background: var(--item-unit-accent, var(--color-accent))`, `color: var(--item-unit-on-accent, var(--color-on-accent))`, `border-radius: var(--radius-imprint)`, `padding: 2px 7px`).
    - Subtle `border: 1px solid var(--color-accent-subtle)` on `.dateBadge` and `font-variant-numeric: tabular-nums` on `.day`.
    - Clearer interactive button boundaries on `.remindButton` and `.actionLink`: `border: 1px solid var(--color-border-strong); background: var(--color-surface);` (keeping `.reminded` accent fill/border).
    - Mobile-first layout: base (`< 640px`) `.card` uses 2-column grid (`grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: var(--space-sm) var(--space-md);`) with `.dateBadge` spanning rows 1–2 (`grid-row: 1 / span 2`) and `.remindButton` / `.actionLink` placed cleanly in column 2 (`grid-column: 2; justify-self: start;`) so titles and locations get full width without squeezing; `@media (min-width: 640px)` switches `.card` back to `display: flex; align-items: flex-start; gap: var(--space-md);` with `.remindButton`/`.actionLink` on the right.
- **A4 — Seed relative-dated public upcoming events in `apps/api/src/scripts/seed-demo.ts`:**
  - Seed 3 deterministic-UUID public upcoming `calendar_events` rows (`visibility: "public"`, `deletedAt: null`) anchored relative to `now` (e.g. `+5`, `+12`, `+21` days at evening/afternoon times) with idempotent `onConflictDoUpdate` refreshing `startAt`/`endAt`/`title`/`location`/`description`/`visibility` on re-run so Demo never goes stale. Cover `show` (linked to a demo creator), `recording-session` (linked to a demo creator), and `other` (S/NC community event) with Northern Colorado venues and zero em dashes in public copy.
- **A5 — Verification:**
  - Update landing unit tests (`coming-up.test.tsx`, `whats-on.test.tsx`, `featured-creators.test.tsx`, `recent-content.test.tsx`, `event-card.test.tsx`, `surface-accents.test.ts` if applicable) to test hiding when empty and `data-count` / grid structure.
  - Pass `color-leaks.test.ts` (zero new exemptions), `token-contrast.test.ts`, all 6 `test:unit` suites, `typecheck`, `platform-lint`, and `doc-links`.
  - Run `ALLOW_DEMO_SEED=true bun run --filter @snc/api seed:demo`, capture live `/` screenshots across dark/light `1280px`, `700px`, and `390px`, pass independent live vision verification (`screen-audit`), and pass cold cross-family closing review.
