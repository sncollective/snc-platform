---
id: "5kr1h24f-serialize-playwright-chromium-minimal-after-chromium-playout"
title: "Serialize Playwright chromium-minimal after chromium-playout"
created: "2026-12-21T20:18:31Z"
updated: "2026-12-21T20:18:31Z"
stage: "backlog"
---
Observed while verifying minimal launch mode: in `apps/e2e/playwright.config.ts`, `chromium-minimal` and `chromium-playout` both declare `dependencies: ["chromium", "mobile"]`, so Playwright can execute them concurrently. Because `chromium-playout` restarts the `snc-liquidsoap` container on the shared Docker host, concurrent `chromium-minimal` browser navigations can intermittently fail with `net::ERR_NETWORK_CHANGED`.

Idea: serialize `chromium-minimal` after `chromium-playout` (or otherwise prevent overlap with container-restarting playout specs). Related note for a future `tune` pass: mention `--no-deps` when running a single Playwright project locally.

Pointers:
- `apps/e2e/playwright.config.ts` (`chromium-minimal` and `chromium-playout` project definitions)
- `.work/briefs/e2e.md`
