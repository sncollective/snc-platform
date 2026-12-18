---
id: "emgqvksv-expand-playwright-e2e-coverage-for-soft-launch-journeys-and-clean-photo-treatment-integration-fixtures"
title: "Expand Playwright E2E coverage for soft-launch journeys and clean photo-treatment integration fixtures"
created: "2026-12-18T01:38:24Z"
updated: "2026-12-18T01:38:24Z"
stage: "backlog"
---
Surfaced during the January soft-launch exploratory QA sweep (`e1qtfxsz`, Test gaps & Environment residue):
- Add Playwright E2E specs covering `/creators/:handle/press` (including PDF downloads), `/join/:handle` (Mailpit OTP round-trip), `/studio/inquire` (validation + Mailpit confirmation/stakeholder delivery), `/unsubscribe`, and `/creators/:handle/manage/{photos,press}`.
- Ensure `apps/api/tests/integration/photo-treatment.test.ts` cleans up its `Photo integration creator` / `Other photo integration creator` test rows reliably even if a run is interrupted.
