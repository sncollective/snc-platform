---
id: "sg60kx14-style-landing-support-cta-with-option-1-framed-action-well"
title: "Style landing Support CTA with Option 1 framed action well"
created: "2026-12-23T05:15:08Z"
updated: "2026-12-23T05:15:24Z"
tags: ["review"]
surfaces: ["ui"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["design-system"]
---
## Context

After reviewing the live Option 3 landing Hero + Support CTA (`823ha9f0`), the operator likes the open-canvas Hero (`HeroSection`) but prefers **Option 1's `Support the Collective` treatment** (`.mockups/screens/hero-cta-layout/option-1-photo-hero.html` lines 224–239 and `shared.css` lines 1204–1304) over the bare floating right-aligned button: a short amber accent rule under the left heading and a framed recessed action well on the right column containing the full-width `Become a Founder Supporter` button plus the three factual Founder Supporter highlights (`Pay what you want`, `Monthly or one-time`, `Founder badge`).

## Scope

Update `apps/web/src/components/landing/landing-pricing.tsx`, `apps/web/src/components/landing/landing-pricing.module.css`, and `apps/web/src/components/subscription/founder-copy.ts` (for the three highlight labels) plus unit tests (`landing-pricing.test.tsx`, `surface-accents.test.ts`). Keep the open-canvas `HeroSection` unchanged and keep fixed-plan mode (`founderConfig.enabled === false`) unchanged.

## Acceptance

- **A1 — Left column accent rule + balanced 2-column grid (`landing-pricing.tsx` + `landing-pricing.module.css`):**
  - Keep `.sectionElevated` with the crisp 90-degree `5px` `#1` left amber spine (`border-top-left-radius: 0`, `border-bottom-left-radius: 0`, `--surface-depth-card`).
  - On desktop (`>= 768px` or `>= 820px`), size the Founder mode `.split` grid to `minmax(0, 1.35fr) minmax(260px, 0.85fr)` with `gap: var(--space-xl)` and `align-items: center` (stacking cleanly to `1fr` on mobile).
  - Add a short left-aligned amber accent rule (`2.75rem × 3px`, `border-radius: var(--radius-imprint)`, `background: var(--color-accent)`) directly between `Support the Collective` (`h2`) and `FOUNDER_STARTUP_COPY` (`max-width: 58ch`), with `aria-hidden="true"`. Preserve `FOUNDER_STARTUP_COPY` and `FOUNDER_CTA_LABEL` verbatim.
- **A2 — Framed recessed action well with Founder highlights (`landing-pricing.tsx` + `landing-pricing.module.css` + `founder-copy.ts`):**
  - Render the right column in Founder mode as a framed recessed well (`.splitAction` / `.actionWell`) using existing semantic tokens only (`background: var(--color-bg)` or `var(--color-surface)` — check dark/light contrast and visual recession against `--color-bg-elevated`; `border: 1px solid var(--color-border)`; `border-radius: var(--radius-md)`; `padding: var(--space-lg)` desktop / `var(--space-md)` mobile). Zero raw hex/rgb colors.
  - Inside the well, render the full-width `Become a Founder Supporter` primary link (`width: 100%`) above a clean semantic `<ul>` (`aria-label="Founder Supporter highlights"`) listing the three factual highlights with small `6px` circular `var(--color-accent)` dot markers:
    - `Pay what you want`
    - `Monthly or one-time`
    - `Founder badge`
  - When `isSubscribedToPlatform` is true, render `subscribedBanner` cleanly centered inside the well without showing the redundant CTA button or unsubscribed highlights.
  - When `founderConfig.enabled` is false (fixed plans mode), keep layout and markup completely unchanged.
- **A3 — Verification:**
  - Update `apps/web/tests/unit/components/landing/landing-pricing.test.tsx` (verify highlights render in Founder unsubscribed mode, do not render when already subscribed or when Founder mode is off) and ensure `surface-accents.test.ts`, `color-leaks.test.ts` (zero new exemptions), `token-contrast.test.ts`, all 6 `test:unit` suites, `typecheck`, `platform-lint`, and `doc-links` pass.
  - Capture live dark/light `1280px` & `390px` screenshots of `/` and pass independent vision verification (`screen-audit`) + cold cross-family closing review.
