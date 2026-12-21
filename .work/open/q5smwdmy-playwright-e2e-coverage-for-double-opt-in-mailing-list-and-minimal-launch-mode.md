---
id: "q5smwdmy-playwright-e2e-coverage-for-double-opt-in-mailing-list-and-minimal-launch-mode"
title: "Playwright E2E coverage for double-opt-in mailing list and minimal launch mode"
created: "2026-12-21T15:33:43Z"
updated: "2026-12-21T15:33:43Z"
surfaces: ["e2e"]
stage: "implementing"
release: "0.5.0"
parent: "w3gap404-minimal-production-launch-mode-and-zero-friction-mailing-list"
kind: "story"
domain: ["community","ops"]
depends_on: ["9xyq6njw-minimal-launch-mode-routing-shared-what-we-offer-launch-landing-privacy-update-admin-ui-deploy-workflows-and-docs"]
---
# Playwright E2E coverage for double-opt-in mailing list and minimal launch mode

## Intent

Deliver black-box Playwright E2E proof for the double-opt-in mailing-list lifecycle, admin management/CSV export, unified email unsubscribe, full-mode `/about` `"What we offer"`, and minimal-mode routing/metadata/chrome per parent feature `w3gap404` (A7 E2E).

## Acceptance

- **C3.1 (Full-staging mailing-list & `/about` E2E — `apps/e2e/tests/mailing-list.spec.ts`):**
  - Verifies `/about` on full staging renders `"What we offer"` (`For fans`, `For creators`, `For industry professionals`).
  - Exercises the live API subscribe (`POST /api/mailing-list/subscribe`) → retrieves signed tokens via e2e-only `POST /api/test-control/mailing-list-tokens` → confirms subscription via `/mailing-list/confirm?token=...` (verifying GET does not auto-confirm and button click activates) → verifies subscriber appears in `/admin/mailing-list`, active CSV export contains the subscriber + valid signed `unsubscribeUrl`, unified `/unsubscribe?token=...` opts out cleanly, and admin delete removes the test subscriber.
- **C3.2 (Minimal-mode browser E2E — `apps/e2e/tests/minimal-launch-mode.spec.ts` + `apps/e2e/playwright.config.ts`):**
  - Runs in its own single-worker Playwright project (`chromium-minimal`, `workers: 1`, excluded from `chromium` and `mobile`) spawning a single dedicated Vite server with `VITE_LAUNCH_MODE=minimal`, isolated `cacheDir` (e.g. `node_modules/.vite-minimal`), and `VITE_API_URL` + `API_INTERNAL_URL` pointing to the running API (local `:3000` or CI `:3100`).
  - Verifies SSR + browser redirects: `/feed`, `/creators`, `/live`, `/about`, `/merch`, `/pricing` → `/`, and `/studio` → `/studio/inquire`.
  - Verifies active direct links: `/`, `/studio/inquire`, `/mailing-list/confirm`, `/emissions`, `/privacy`, `/unsubscribe`, `/creators/$handle/press`, and `/join/$handle`.
  - Verifies minimal `/` `head()` description + `/og/launch.png` (and absence of `"platform cooperative"` and `"Limited Cooperative Association"`), minimal header/footer (omitting `About` and `Sign up`), hidden mobile bottom tab bar at mobile viewport (`390×844`), and live landing-page `"Stay in the loop"` form submission.

## Boundaries

- Owned paths: `apps/e2e/playwright.config.ts`, `apps/e2e/tests/mailing-list.spec.ts`, `apps/e2e/tests/minimal-launch-mode.spec.ts` (and minimal Vite cacheDir env support in `apps/web/vite.config.ts` only if needed).
- Must not break or slow down existing `chromium`, `mobile`, or `chromium-playout` E2E specs.
