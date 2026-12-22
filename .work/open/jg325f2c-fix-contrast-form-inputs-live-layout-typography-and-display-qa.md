---
id: "jg325f2c-fix-contrast-form-inputs-live-layout-typography-and-display-qa"
title: "Fix contrast, form inputs, /live layout, typography, and display QA"
created: "2026-12-22T19:44:41Z"
updated: "2026-12-22T20:55:49Z"
tags: ["review"]
surfaces: ["ui"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["design-system"]
depends_on: ["2jawed7f@done"]
---
# Fix contrast, form inputs, /live layout, typography, and display QA

## Intent

Fix the concrete visual contrast, form styling, `/live` layout clipping, typography consistency, nav accent isolation, and page-level display QA defects verified across the 60-screenshot live screen audit.

## Acceptance

- **A1 — Form input contrast, borders & required indicators (both modes):**
  - Fix light-mode `<input>`, `<textarea>`, and `<select>` fill and border tokens (`apps/web/src/styles/tokens/` + `form.module.css`) so inputs sit cleanly on elevated paper fill with `>= 3:1` visible borders instead of darker recessed grey-beige that reads as disabled across `/login`, `/register`, `/studio/inquire`, and `/pricing`.
  - Add crisp visible input borders and higher-contrast helper captions in dark mode; add explicit `*` / `(required)` visual markers to required labels on `/studio/inquire`, plus a bounded desktop width on the `Send Inquiry` submit button (full-width on mobile) and a `← Back to S/NC Studio` link above the H1.
- **A2 — Dark-mode Studio/Audio link contrast, dark lead-text brightness & `/pricing` selected-state parity:**
  - Raise the luminance of dark-mode Studio & Audio text-link tokens so `booking@s-nc.org`, `Animal Future ↗`, `Meet the full cooperative on About`, `/studio/inquire` privacy link, and `/` featured AUDIO `Listen →` achieve `>= 4.5:1` WCAG AA contrast against dark cast60 indigo canvas and cards.
  - Step up dark-mode editorial lead/deck paragraph contrast on `/about`, `/emissions`, `/studio`, `/studio/inquire`, and `/` so leads read brighter/stronger than body copy below them.
  - Reconcile `/pricing` selected-option border tokens so light mode uses a cohesive warm on-system state border instead of off-palette cool blue.
- **A3 — `/live` desktop layout, `GlobalPlayer` TV radius & mobile footer fix:**
  - Align the `/live` video player, `CHANNEL` bar, `CHAT` box, and `NOW PLAYING` strip to one shared layout container/grid on desktop; remove the height/`overflow` clipping cutting off the `SCHEDULED` box border (and remove the redundant bordered `SCHEDULED` box inside the CHAT placeholder since the channel bar already displays it); render `NOW PLAYING` consistently on desktop; raise fullscreen icon contrast on dark video; scope `/live`'s `GlobalPlayer` frame to TV's `2px` `--voice-tv-radius` instead of Parent `8px`; ensure `/live` participates in `flex: 1` on 390px mobile so the footer pins cleanly above the bottom tab bar with no ~500px void.
- **A4 — Typography unification, top-nav parent-grammar isolation, mark clear space & page polish:**
  - **Studio display font (operator call):** Unify `/studio` and `/studio/inquire` display headings onto **Newsreader** (`--font-display-studio`), removing the Fraunces `var(--font-display-showcase, ...)` override across the 7 Studio components (`studio-hero`, `studio-service-section`, `studio-philosophy`, `studio-session-steps`, `studio-selected-work`, `studio-equipment`, `studio-team`).
  - **Parent display headings:** Unify display `<h1>` and peer `<h2>` headings onto S/NC's editorial Fraunces serif display token on `/pricing`, `/merch`, `/login`, `/register` (sized to fit one line on desktop), and `/creators/$handle` (`Links`).
  - **Global nav parent grammar & mark clear space (operator call):** Keep active links in Parent gold/amber on *both* desktop `NavBar` and mobile `BottomTabBar` (remove route-voice accent override from desktop `NavBar` `.links` so route/creator accents live strictly inside `<main>` and match the `Sign up` CTA and mobile tab bar). Add `10%` clear-space padding around the `34×34px` header mark (`nav-bar.module.css`) matching `favicon.svg`.
  - Tidy `/creators/$handle`: put `Subscribe`, `Follow`, and `Follow on Fediverse` in a wrapping horizontal row with uniform control height (`>= 40–44px` on mobile) and clear `Follow` contrast; constrain `@handle@s-nc.org Copy` to `width: fit-content`; use multi-column `Links` grid on desktop; slightly taller mobile banner.
  - Tidy `/creators/$handle/press`: remove triple prose underlines inside the linked `STANDOUT TRACK` card (keep subtle `↗` + card hover feedback); left-align/full-width mobile PDF buttons; raise press carousel arrow contrast over dark photography.
  - Editorial & landing polish: align `/privacy` founder callout box width with its inner prose measure and `/emissions` lead width with its body measure; allow single-item `Selected Work` on `/studio` to span full width cleanly; balance `/` `What's On` 2-col layout, `Fresh Drops` 6-card grid, sort populated creators ahead of `"No posts yet"` profiles (and avoid mid-card empty gap on sparse creator cards), add `text-wrap: balance` to hero subtitle & differentiate support CTA button label; frame `/merch` empty state in a clean card with a link to Creators/Feed; add `min-height` on studio carousel caption to prevent mobile button bounce; add comfortable tap padding on mobile footer links (keeping `S/NC - Signal to Noise Collective` until Part 2 mockups settle the footer mark seal).
- **A5 — Verification:** `color-leaks.test.ts`, `token-contrast.test.ts`, `tests`, `platform-lint`, `doc-links`, before/after re-capture of all affected routes (`screen-audit` skill) + independent vision pass confirming the visual deltas, and cold cross-family closing review pass.
