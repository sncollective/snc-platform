---
id: "z7fytf1f-remove-emissions-from-minimal-launch-mode"
title: "Remove Emissions from minimal launch mode"
created: "2026-12-21T19:36:01Z"
updated: "2026-12-21T19:36:01Z"
tags: ["review"]
surfaces: ["ui","e2e","docs"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["ops","emissions"]
---
# Remove Emissions from minimal launch mode

## Intent

Drop `/emissions` from the pared-down Production minimal launch surface (`VITE_LAUNCH_MODE=minimal`) per operator direction (2026-12-21): redirect `/emissions` to `/` and remove `Emissions` from the minimal top nav and footer, while keeping `/emissions` live on Demo and local development (`full` mode).

## Acceptance

- **A1 — Minimal-mode `/emissions` redirect:** When `VITE_LAUNCH_MODE=minimal`, `apps/web/src/routes/emissions.tsx` redirects cleanly to `/` via `beforeLoad` (SSR `307` and client navigation). In `full` mode, `/emissions` continues rendering its standing-copy page unchanged.
- **A2 — Minimal nav and footer chrome:** When `VITE_LAUNCH_MODE=minimal`:
  - `MINIMAL_NAV_LINKS` in `apps/web/src/config/navigation.ts` contains only `Studio Inquiry` (`/studio/inquire`), removing `Emissions`.
  - `apps/web/src/components/layout/footer.tsx` renders only `Privacy` (`/privacy`) in the minimal footer link row (removing `Emissions` and `About`).
  - Full-mode navigation and footer (`About · Emissions · Privacy`) remain unchanged.
- **A3 — Deploy guard, docs, and minor review polish:**
  - `.forgejo/workflows/deploy-prod.yml` post-deploy minimal-mode check also verifies `/emissions` redirects (3xx) alongside `/about`.
  - `docs/feature-flags.md` reflects `/emissions` redirecting to `/` in minimal mode and removed from minimal nav/footer.
  - Fold in two small non-blocking observations from parent feature review: avoid empty `aria-describedby=""` on `apps/web/src/components/landing/mailing-list-signup-form.tsx` (use `undefined` when no field error is present), and update the stale `60 session lookups` comment in `apps/e2e/playwright.config.ts`.
- **A4 — Verification:** Updated web unit tests (`minimal-launch-mode.test.tsx`, `minimal-chrome.test.tsx`, `navigation.test.ts`, `emissions.test.tsx`) and Playwright E2E (`apps/e2e/tests/minimal-launch-mode.spec.ts`: move `/emissions` into `HOME_REDIRECTS`, use `/privacy` as the active starting route in the history-entry redirect test, assert minimal header has only `Studio Inquiry` and minimal footer has only `Privacy`) pass alongside `tests`, `platform-lint`, `doc-links`, and `e2e`.

## Boundaries

- Keep `/emissions` completely active in `full` mode (Demo and local development) and keep `apps/e2e/tests/feature-gates.spec.ts` passing against full staging (`:3082`).
- Do not modify `apps/api/` or `packages/shared/`.
