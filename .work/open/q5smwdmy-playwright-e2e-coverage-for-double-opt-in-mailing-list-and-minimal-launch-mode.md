---
id: "q5smwdmy-playwright-e2e-coverage-for-double-opt-in-mailing-list-and-minimal-launch-mode"
title: "Playwright E2E coverage for double-opt-in mailing list and minimal launch mode"
created: "2026-12-21T15:33:43Z"
updated: "2026-12-21T18:47:06Z"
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

## Implementation notes

Delivered in `52416201` on `main` (12 files). Every acceptance statement in C3.1 and C3.2 is implemented and proven locally; the notes below record the choices made inside the accepted intent, the evidence and its limits, and what was carved out rather than repaired.

### Choices inside the accepted intent

- **Minimal server.** Playwright's `webServer` starts the one `VITE_LAUNCH_MODE=minimal` Vite dev server in every environment (local `:3003`, CI `:3103`, `--strictPort`, `reuseExistingServer` locally only), with the staging flag posture, `VITE_API_URL` and `API_INTERNAL_URL` pointed at the running API, and `VITE_CACHE_DIR=node_modules/.vite-minimal`. Vite's CLI has no cache flag, so `apps/web/vite.config.ts` reads that variable (unset keeps Vite's default). The `chromium-minimal` project is that server's only client (`workers: 1`, Playwright 1.60's per-project limit) and the spec is ignored by `chromium` and `mobile`.
- **Scheduling.** `chromium-minimal` depends on `chromium` and `mobile`, like `chromium-playout`. Its pages reach the API from the same client address as every other project's and share the API's general auth bucket (60 session lookups a minute, "not relaxed by any profile"); running after the desktop and mobile suites keeps the suite's page loads within it instead of stacking a fifth browser onto their peak. The cost is that the project is skipped when either suite fails, which is how `chromium-playout` already behaves.
- **Redirect proof.** `page.goto` resolves with the final response of a redirect chain (a 200 for the landing), so the server-side proof is an `APIRequestContext.get` with `maxRedirects: 0` (status `307` and the `Location` path), and the browser proof is the landing URL and heading. The minimal chrome links to none of the gated pages, so the client bundle's own guard is exercised by planting a history entry for `/about` (the one way a browser reaches such an address without a fresh request) and stepping forward into it; the router lands on the launch landing.
- **Press kit.** `/creators/$handle/press` answers with the kit or with its own "Press kit unavailable" notice depending on the editor's state, so the spec pins either, never a redirect to the landing. On the staging stack and in CI the kit is unpublished; `animalfuture`'s seeded kit comes from a separate opt-in script.
- **Journey shape.** `mailing-list.spec.ts` runs the journey as three serial tests sharing the deterministic address `stableTestId` builds (`e2e-mailing-list-<project>-subscriber-<hash>@example.com`, inside the API helper's reserved namespace): pending after a GET of the confirmation page (and the admin list says Pending), active after the click plus the export, unsubscribed through the exported link plus the erasure. The first test deletes any leftover row for that address before signing up, so a failed run self-heals on the next; the last step's `issueMailingListTokens` returning `null` proves the erasure. The signup is the form's own `POST /api/mailing-list/subscribe`, made directly because the full-mode landing has no mailing-list form; the minimal spec drives the live one.
- **Cold Vite cache.** The minimal spec's `beforeAll` loads the landing once so a cold `node_modules/.vite-minimal` re-optimises and reloads under that page rather than under a test.

### Changes to shared test support and existing tests

- `tests/helpers/test-control.ts` gains `reservedMailingListAddress(testInfo, label)` and `issueMailingListTokens(request, email)` (`null` on the helper's 404). Every test-control call lives there by convention, so this is a boundary extension of the owned paths.
- `tests/brand-voice-typography.spec.ts` and `tests/responsive/no-horizontal-scroll.spec.ts` anchored on copy that an earlier copy pass removed (`We're building something different`, `Recording studio, podcast production`, `worker-cooperative platform`). Both failed at `main` before this item; they now locate the same body copy by position under its heading (the hero and Coming Soon paragraphs, the footer tagline), so they no longer drift with copy edits.

### Evidence

- `chromium-minimal`: 22 passed (setup included, ~45s including the server start). `mailing-list.spec.ts` on `chromium` and `mobile`: 9 passed. A full run of `setup`, `chromium`, `mobile` and `chromium-minimal`: 230 passed, 2 skipped (two by-design mobile skips: the typography spec and the desktop-only theater-mode control), 0 failed, 3.1 minutes.
- `@snc/e2e` and `@snc/web` typecheck, `platform-lint` (no new violations), `doc-links` (576 references) and `nextup validate` pass.
- The admin list is back to its prior state after the runs (no `e2e-mailing-list-*` rows).
- Local overhead on runs that never use the minimal project: about one to two seconds of Vite start-up before the first test (Vite binds in ~1s; Playwright waits for the port only).

### Carved out (pre-existing, not repaired here)

- **Full-suite flake.** Across seven full local runs, five failed one spec on `trackPageHealth(...).assertClean()` with `GET /api/auth/get-session` answering 429, on a different spec each time (`studio-inquiry`, `creator-manage-press-photos`, `mailing-list`). With both new specs excluded the baseline suite failed 2 of 2 runs on `studio-inquiry.spec.ts:74`, so the collision predates this item; every named test passed on a targeted rerun. Tracked as bug `w0t52ptt` (the API's 60/min general auth bucket is not relaxed under `AUTH_RATE_LIMIT_PROFILE=e2e`, by the documented design in `docs/auth.md`). The `e2e` check stays red at `main` until that lands.

### Remaining

- CI has not run this change. The minimal server is expected to behave there as locally (its `/api` proxy and cookies were exercised through the dev proxy), but the Forgejo job is the first proof: it starts a second Vite server from `apps/web` next to CI's own, on `:3103`.
- `CHANGELOG.md` carries a bullet for this coverage; the launch-mode web UI itself (Child 2) has no entry of its own, which the release cut may want to add.
