---
id: "b9av8kr6-add-automated-wcag-2-2-aa-axe-core-e2e-sweep-and-accessibility-statement"
title: "Add automated WCAG 2.2 AA axe-core e2e sweep and /accessibility statement"
created: "2026-12-28T05:33:35Z"
updated: "2026-12-28T05:33:35Z"
workflow: "dev"
tags: ["review"]
surfaces: ["ui","e2e"]
stage: "implementing"
release: "0.5.0"
parent: "70m615wa-compliance-and-security-controls-wave-1-quick-wins"
kind: "story"
domain: ["design-system"]
---
## Intent

Add automated WCAG 2.2 Level A & AA accessibility verification across public routes via `@axe-core/playwright` and publish a concise `/accessibility` statement (`CTL-PLT-20`, `CTL-PLT-25`, `CTL-PLT-27`, `CTL-PLT-28`).

## Acceptance

- A1. Install `@axe-core/playwright` in `apps/e2e` and expand `apps/e2e/tests/accessibility.spec.ts` to run automated `wcag2a`, `wcag2aa`, and `wcag22aa` sweeps across public routes (`/`, `/privacy`, `/about`, `/studio/inquire`, `/login`, `/accessibility`) in both light and dark modes (desktop + mobile viewport) with zero critical/serious violations.
- A2. Fix any axe-core WCAG 2.2 AA violations discovered on public routes during the sweep.
- A3. Add a standing `/accessibility` route (`apps/web/src/routes/accessibility.tsx`, allowed in both `full` and `minimal` launch modes) stating S/NC's WCAG 2.2 AA target, known limitations (e.g., creator-uploaded media captions planned for Wave 2), and accessibility feedback contact (`info@s-nc.org`).
- A4. Unit tests, web build, `doc-links`, and Playwright `accessibility.spec.ts` pass cleanly.
