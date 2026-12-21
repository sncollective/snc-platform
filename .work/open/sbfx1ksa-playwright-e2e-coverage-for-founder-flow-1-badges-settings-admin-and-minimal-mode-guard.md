---
id: "sbfx1ksa-playwright-e2e-coverage-for-founder-flow-1-badges-settings-admin-and-minimal-mode-guard"
title: "Playwright E2E coverage for Founder Flow 1, badges, settings, admin, and minimal-mode guard"
created: "2026-12-21T23:14:00Z"
updated: "2026-12-21T23:14:05Z"
surfaces: ["e2e","docs"]
stage: "implementing"
release: "0.5.0"
parent: "2rs0h9sz"
kind: "story"
domain: ["community","identity"]
depends_on: ["crnhjvyq-flow-1-logged-out-pricing-founder-pwyw-ui-badges-across-header-settings-chat-and-admin-view@done"]
---
## Intent

Deliver Child 3 of parent feature `Founder supporter subscription, preference picker, and logged-out pricing flow`: isolated `chromium-founder` Playwright project + paired API/Web `webServer` (`FEATURE_SUBSCRIPTION=true`, `FOUNDER_SUBSCRIPTION_ENABLED=true`, `VITE_FEATURE_SUBSCRIPTION=true`, `E2E_DISABLE_WORKERS=true`) and `apps/e2e/tests/founder-supporter.spec.ts` plus `apps/e2e/README.md` update.

## Acceptance

Claims parent Acceptance lines **A2 (E2E)**, **A6 (E2E)**, **A7 (E2E)**, and **A8 (E2E + `apps/e2e/README.md`)** per parent `## Design` §6–§7:

- **C3.1 — Isolated `chromium-founder` project:** Configure `chromium-founder` in `apps/e2e/playwright.config.ts` with paired API (`3005` local / `3104` CI, `FEATURE_SUBSCRIPTION=true`, `FOUNDER_SUBSCRIPTION_ENABLED=true`, `E2E_DISABLE_WORKERS=true`, `AUTH_RATE_LIMIT_PROFILE=e2e`, `TEST_CONTROL_PROFILE=e2e`, `TEST_CONTROL_SECRET`, `SRS_CALLBACK_SECRET`, `CORS_ORIGIN`, `BETTER_AUTH_URL`, `FRONTEND_URL`) and Web (`3006` local / `3105` CI, `VITE_FEATURE_SUBSCRIPTION=true`, `VITE_LAUNCH_MODE=full`, `VITE_API_URL`, `API_INTERNAL_URL`, `VITE_CACHE_DIR=node_modules/.vite-founder`, `reuseExistingServer: !IS_CI`), `workers: 1`, `dependencies: ["setup", "chromium", "mobile", "chromium-playout"]`, excluding `founder-supporter.spec.ts` from all other projects so `feature-gates.spec.ts`, playout specs, and `chromium-minimal` remain untouched. Document in `apps/e2e/README.md`.
- **C3.2 — E2E journeys & cleanup:** `apps/e2e/tests/founder-supporter.spec.ts` authenticates against its own `baseURL`, verifies Flow 1 (Home `Subscribe` -> `/pricing` -> pick cadence/amount/preference -> Continue -> `/register?returnTo=/pricing` -> register unique `e2e-founder-<uuid>@example.com` -> returns to `/pricing` with choices restored + mailing-list form visible), seeds completed Founder via `POST /api/test-control/founder-supporter`, verifies Founder badge in `UserMenu`, `/settings/`, `/settings/subscriptions`, and Live Chat (`/live` chat panel only), edits preference in `/settings/subscriptions` and reloads to confirm persistence, verifies `/admin/founders` displays the supporter and updated preference, and cleans up via `DELETE /api/test-control/founder-supporter` in `afterEach`. Full `e2e` and `doc-links` checks pass.
