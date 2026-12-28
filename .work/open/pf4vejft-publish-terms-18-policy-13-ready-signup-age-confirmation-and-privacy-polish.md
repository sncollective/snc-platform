---
id: "pf4vejft-publish-terms-18-policy-13-ready-signup-age-confirmation-and-privacy-polish"
title: "Publish /terms (18+ policy, 13+-ready), signup age confirmation, and /privacy polish"
created: "2026-12-28T05:34:01Z"
updated: "2026-12-28T05:34:07Z"
workflow: "dev"
tags: ["review","security"]
surfaces: ["api","ui","docs"]
stage: "implementing"
release: "0.5.0"
parent: "70m615wa-compliance-and-security-controls-wave-1-quick-wins"
kind: "story"
domain: ["community"]
depends_on: ["b9av8kr6-add-automated-wcag-2-2-aa-axe-core-e2e-sweep-and-accessibility-statement@done","9kv7m784-harden-auth-policy-bounds-oauth-pkce-security-audit-logs-and-sign-out-everywhere@done"]
---
## Intent

Publish S/NC's baseline Terms of Service (`/terms`) enforcing an **18+ account policy for now while reserving the path to 13+ with parent/guardian supervision later**, add a neutral 18+ confirmation at account registration without storing birthdates, and tighten `/privacy` disclosures and local-storage controls (`CTL-TRAN-01`, `CTL-TRAN-03`, `CTL-TRAN-04`, `CTL-MIN-01`, `CTL-MIN-10`, `CTL-MIN-11`).

## Acceptance

- A1. Add `/terms` route (`apps/web/src/routes/terms.tsx`, accessible in both `full` and `minimal` launch modes) covering: (a) 18+ account eligibility requirement (noting public browsing stays open and parent/guardian reporting to `admin@s-nc.org` triggers prompt removal of any minor account), (b) acceptable use & creator content responsibility, (c) copyright / repeat-infringer policy clause ready for DMCA §512 activation, and (d) Colorado governing law. Link `/terms` and `/accessibility` in `apps/web/src/components/layout/footer.tsx`.
- A2. Add a neutral 18+ eligibility confirmation at account signup/registration (and server-side validation on signup / consent recording via `consent_log` with `source = "signup:age-18-plus"` without collecting or storing a date of birth), keeping the eligibility threshold configurable/isolated so switching to a neutral 13+ birth-year screen later is straightforward.
- A3. Upgrade `apps/web/src/routes/privacy.tsx`: (a) add a 1-click **"Reset local preferences"** button clearing S/NC's `localStorage` theme preference and `sessionStorage` Founder draft with confirmation feedback, (b) add explicit per-category retention schedules matching `privacy-maintenance.ts` and `docs/ops/data-and-log-inventory.md`, (c) list named subprocessor categories/providers (Stripe, SMTP relay, hosting/DNS, Shopify when enabled), and (d) add an explicit no-sale/no-sharing & Global Privacy Control (`Sec-GPC`) statement.
- A4. Unit tests cover `/terms`, `/privacy` reset-preferences control, and signup 18+ confirmation validation.
