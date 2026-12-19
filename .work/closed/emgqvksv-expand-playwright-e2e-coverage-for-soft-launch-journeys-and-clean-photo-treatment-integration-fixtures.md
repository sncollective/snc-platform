---
id: "emgqvksv-expand-playwright-e2e-coverage-for-soft-launch-journeys-and-clean-photo-treatment-integration-fixtures"
title: "Expand Playwright E2E coverage for soft-launch journeys and clean photo-treatment integration fixtures"
created: "2026-12-18T01:38:24Z"
updated: "2026-12-19T04:04:47Z"
stage: "done"
workflow: "dev"
tags: ["integration"]
surfaces: ["api","ui","code"]
kind: "story"
domain: ["creators","press","community"]
depends_on: ["s9jpn4yq@done"]
---
Surfaced during the January soft-launch exploratory QA sweep (`e1qtfxsz`, Test gaps & Environment residue).

## Acceptance
- **A1 — Creator Press Kit & profile discovery E2E:** Playwright spec covers managing and publishing a Press Kit on a seeded demo creator (saving and restoring its prior press config in `afterAll` so seeded state stays clean), verifying the `"Press Kit"` link appears on `/creators/:handle` and links to `/creators/:handle/press`, verifying `/creators/:handle/press` renders published press content with zero page errors or 4xx/5xx API failures, and verifying the PDF export endpoint returns `200` with `application/pdf` and a valid `%PDF-` header.
- **A2 — `/join/:handle` returning-follower & Mailpit OTP E2E:** Playwright spec covers (a) an authenticated returning follower (`pat` / `auth/subscriber.json`) seeing the already-following state on `/join/:handle` (not the initial `"Follow <Creator>"` CTA) with clean follow setup/teardown, and (b) when Mailpit is reachable (`http://127.0.0.1:8025`, skipped cleanly via helper when unavailable in CI), a full anonymous `/join/:handle` OTP round-trip reading the verification code from Mailpit and completing follow + consent.
- **A3 — `/studio/inquire`, stakeholder inbox, and `/unsubscribe` E2E:** Playwright spec covers `/studio/inquire` client validation and valid submission + confirmation UI, verifying the submitted inquiry appears in `/studio/inquiries` for an admin (and verifying confirmation + stakeholder notification emails in Mailpit when Mailpit is reachable), plus `/unsubscribe` rendering its accessible error state for missing/invalid tokens without uncaught page errors.
- **A4 — Manage Photos & Press routes E2E:** Playwright spec covers authenticated navigation to `/creators/:handle/manage/photos` and `/creators/:handle/manage/press` with zero page errors or 4xx/5xx API failures, plus access-denied enforcement for an unauthorized user (`auth/subscriber.json`).
- **A5 — Resilient photo-treatment integration fixture cleanup:** `apps/api/tests/integration/photo-treatment.test.ts` sweeps any stranded `"Photo integration creator"` / `"Other photo integration creator"` rows (and associated `photo-int-*` users / blobs / storage keys) before seeding in `beforeAll` and wraps `afterAll` cleanup in resilient `try/finally` blocks so interrupted runs never leave residue in dev Postgres; running the integration suite leaves zero stranded photo-integration creators in `/api/creators`.
- **A6 — Verification:** All NextUp checks (`tests`, `platform-lint`, `doc-links`, `integration`, and full Playwright `e2e`) pass, and all new E2E specs are CI-safe (use `seed:demo` creators, clean up state, and guard Mailpit-only assertions via a shared Mailpit availability helper).

## Boundaries
- Do not depend on `animalfuture` (not seeded by `seed:demo` in Forgejo CI); use `seed:demo` creators (`sam-okafor`, `maya-chen`) with clean restore/teardown.
- Do not break existing `chromium` / `mobile` / `chromium-playout` Playwright project partitioning.
- Follow respectful external-API rules: zero external network calls in tests (local Mailpit / local dev stack only).
