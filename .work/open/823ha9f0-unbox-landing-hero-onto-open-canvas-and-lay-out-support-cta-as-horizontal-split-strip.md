---
id: "823ha9f0-unbox-landing-hero-onto-open-canvas-and-lay-out-support-cta-as-horizontal-split-strip"
title: "Unbox landing Hero onto open canvas and lay out Support CTA as horizontal split strip"
created: "2026-12-23T03:09:47Z"
updated: "2026-12-23T03:10:02Z"
workflow: "dev"
tags: ["review"]
surfaces: ["ui"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["design-system"]
---
# Unbox landing Hero onto open canvas and lay out Support CTA as horizontal split strip

## Intent

Apply the operator's approved Option 3 landing layout (`.mockups/screens/hero-cta-layout/option-3-open-canvas.html`) to eliminate the floaty empty flanks on the full-width centered Hero and Support CTA boxes while preserving exact live copy and Wave 4 design tokens.

## Acceptance

- **A1 — Open-canvas Hero (`apps/web/src/components/landing/hero-section.module.css`):**
  - Remove the enclosing card background, border, box-shadow, and far-left `#1` spine bar from `.hero` so the centered `Signal to Noise Collective` display heading, short amber divider rule, balanced subheading, and CTAs sit directly on the open page canvas across both dark and light modes (with a clean bottom hairline divider separating the hero from the sections below, matching `option-3-open-canvas.html`).
  - Keep both full mode (`Subscribe` + `Browse Free Content` / `Explore Content`) and under-construction (`Coming Soon`) mode cleanly centered and responsive at 1280px and 390px.
- **A2 — Compact horizontal 2-column split Support CTA (`apps/web/src/components/landing/landing-pricing.tsx` + `landing-pricing.module.css`):**
  - In Founder startup mode (when `founderConfig.enabled` is true), render `.sectionElevated` as a compact, grounded horizontal 2-column strip on desktop (stacking cleanly on mobile `< 768px`): left column holds left-aligned `Support the Collective` heading + `FOUNDER_STARTUP_COPY` hugging the crisp 90-degree `5px` `#1` left amber spine (`border-radius: 0 var(--radius-lg) var(--radius-lg) 0` + `--surface-depth-card`); right column anchors the `Become a Founder Supporter` CTA (or subscribed banner) cleanly with zero hollow horizontal void.
  - When `founderConfig.enabled` is false (fixed plan cards grid), keep the section cleanly aligned without cramped columns so `PlanCard` grid renders full-width cleanly.
  - Zero copy changes — preserve exact `FOUNDER_STARTUP_COPY`, `FOUNDER_CTA_LABEL`, and hero text.
- **A3 — Verification:**
  - Update `apps/web/tests/unit/styles/surface-accents.test.ts` (Hero is now open-canvas, `landing-pricing` remains a squared-left `#1` spine surface with `#9` depth), `color-leaks.test.ts` (zero new exemptions), `token-contrast.test.ts`, all 6 `test:unit` suites, `typecheck`, `platform-lint`, `doc-links`, live before/after screenshot capture + independent vision review (`screen-audit` skill) across dark/light 1280/390, and cold cross-family closing review pass.
