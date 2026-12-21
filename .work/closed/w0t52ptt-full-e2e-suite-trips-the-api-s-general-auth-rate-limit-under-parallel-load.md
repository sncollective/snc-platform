---
id: "w0t52ptt-full-e2e-suite-trips-the-api-s-general-auth-rate-limit-under-parallel-load"
title: "Full e2e suite trips the API's general auth rate limit under parallel load"
created: "2026-12-21T18:39:42Z"
updated: "2026-12-21T19:11:36Z"
workflow: "dev"
tags: ["bug"]
surfaces: ["e2e","api"]
stage: "done"
kind: "story"
domain: ["ops"]
---
# Full e2e suite trips the API's general auth rate limit under parallel load

## Observed

Running the whole Playwright suite locally (`bash scripts/check-e2e.sh`, 4 workers against the
staging stack) fails specs on `trackPageHealth(...).assertClean()`: the browser's own
`GET /api/auth/get-session` answered `429`. Which spec fails moves with timing. On 2026-12-21,
seven full runs were made while delivering the mailing-list and minimal-launch-mode specs: five
failed on this 429 and two did not. It landed on `studio-inquiry.spec.ts:74` (three runs, both
runs with the two new specs excluded and one with them included), `studio-inquiry.spec.ts:112` and
`:165`, `creator-manage-press-photos.spec.ts`, and `mailing-list.spec.ts`. Every named test passed
on a targeted rerun. The baseline suite (the two new specs excluded) failed 2 of 2 runs on
`studio-inquiry.spec.ts:74`, so the collision predates them; they add page loads and make it
somewhat more likely.

## Root-cause path

Every page load makes the Better Auth client fetch `/api/auth/get-session`. All Playwright traffic
reaches the API from one client address (Caddy forwards `127.0.0.1`), and `docs/auth.md` puts
session lookup in the general auth bucket: 60 requests a minute per client, in memory, "not relaxed
by any profile". Four workers loading pages in bursts exceed that within one fixed window, and the
refusal surfaces as a failed `/api/` response on a page whose product behaviour is otherwise
correct.

The `chromium-minimal` project runs after the desktop and mobile suites (its `dependencies` in
`apps/e2e/playwright.config.ts`) so it no longer stacks a fifth browser onto that peak, but the
desktop and mobile workers alone still trip the bucket.

## Done when

A full local run of `bash scripts/check-e2e.sh` passes three consecutive times without a
`get-session` 429, and `docs/auth.md` states whichever mechanism was chosen. Candidates, none of
them decided here: relax the general auth bucket under `AUTH_RATE_LIMIT_PROFILE=e2e` the way the
strict auth paths already are (API change; production unaffected); stop the client re-fetching the
session on every page load when SSR already resolved it; or lower the local worker count.

## Acceptance

- **A1:** `apps/api/src/middleware/rate-limit.ts` exports `GENERAL_AUTH_RATE_LIMIT_MAX = 60` and `apps/api/src/app.ts` wires `authGeneralLimiter` through `getScopedRateLimitMax(config, GENERAL_AUTH_RATE_LIMIT_MAX)` so production/strict stays at 60 requests/minute while `AUTH_RATE_LIMIT_PROFILE=e2e` relaxes to `E2E_AUTH_RATE_LIMIT_MAX` (`1_000`).
- **A2:** `apps/api/tests/middleware/rate-limit.test.ts` covers `GENERAL_AUTH_RATE_LIMIT_MAX` in both `strict` and `e2e` profiles, and `docs/auth.md` is updated in place to document the profile-aware general auth bucket.
- **A3:** Full Playwright suite (`bash scripts/check-e2e.sh`) passes cleanly against the restarted dev API without `GET /api/auth/get-session` 429s.
