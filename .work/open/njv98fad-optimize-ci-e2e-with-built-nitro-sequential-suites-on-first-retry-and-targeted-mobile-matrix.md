---
id: "njv98fad-optimize-ci-e2e-with-built-nitro-sequential-suites-on-first-retry-and-targeted-mobile-matrix"
title: "Optimize CI E2E with built Nitro, sequential suites, on-first-retry, and targeted mobile matrix"
created: "2026-12-24T00:02:11Z"
updated: "2026-12-24T00:02:11Z"
tags: ["review"]
surfaces: ["code","e2e"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["ops"]
---
## Context

Forgejo CI `test-e2e` currently boots five simultaneous dev servers inside one job (`playwright.config.ts`: three Vite + Nitro + React Compiler dev servers on `:3101`, `:3103`, `:3105` plus two `tsx watch` API servers on `:3100`, `:3104`) alongside PostgreSQL and two Chromium workers, records full Playwright video + trace on every passing test (`retain-on-failure`), and runs every non-specialized spec twice (`chromium` + `mobile`). This takes 13–20+ minutes, drives mobile timeout flakes under unbundled Vite dev ESM load, and pushes the Forgejo runner host into swap/stall pressure (as seen in run #489).

## Scope

- `apps/e2e/scripts/e2e-web-proxy.mjs` (new zero-dependency Node reverse proxy + built Nitro server launcher)
- `scripts/tests/e2e/e2e-web-proxy.test.ts` (new unit tests for proxy routing, headers/cookies, WebSocket upgrades, and error handling)
- `apps/e2e/playwright.config.ts` (`E2E_SUITE` selection, built Nitro + proxy in CI, `api start` instead of `api dev`, `on-first-retry` trace/video in CI, targeted `mobile` spec list)
- `.forgejo/workflows/test-and-build.yml` (sequential `main` / `minimal` / `founder` built-Nitro E2E passes in `test-e2e`)
- `apps/e2e/README.md` (document `E2E_SUITE`, built Nitro + proxy in CI, `on-first-retry` CI artifacts, and targeted mobile matrix)

## Acceptance

- **A1 — Zero-dependency built-Nitro + API reverse proxy (`apps/e2e/scripts/e2e-web-proxy.mjs` + unit tests):**
  - Launch the built Nitro Node server (`apps/web/.output/server/index.mjs` by default, overridable via `E2E_NITRO_ENTRY`) on `127.0.0.1:${E2E_WEB_INTERNAL_PORT}` with `PORT`, `HOST=127.0.0.1`, and `API_INTERNAL_URL=${E2E_API_URL}`, wait until the Nitro server is accepting connections, then bind `127.0.0.1:${E2E_PROXY_PORT}`.
  - Route `/api`, `/api/*`, `/uploads`, and `/uploads/*` to `E2E_API_URL` and all other requests to the internal Nitro server, preserving HTTP status codes, streaming request/response bodies, multi-value headers (including `set-cookie`), and `x-forwarded-host`/`x-forwarded-proto`.
  - Tunnel HTTP `upgrade` requests on API paths (e.g. `/api/chat/ws`) cleanly to `E2E_API_URL` via raw TCP socket piping with error cleanup on both ends.
  - Forward `SIGTERM`/`SIGINT` to the Nitro child process and exit cleanly if the Nitro child exits unexpectedly (no orphaned processes).
  - Export pure helpers (`isApiPath`, `createProxyServer`) and add unit tests in `scripts/tests/e2e/e2e-web-proxy.test.ts` (picked up by `bun run test:scripts`) proving `/api/*` and `/uploads/*` routing, `/*` web routing, multi-cookie preservation, upstream error 502 handling, and raw upgrade tunneling.
- **A2 — Suite-scoped servers, non-watching API, built Nitro in CI, and `on-first-retry` diagnostics (`apps/e2e/playwright.config.ts`):**
  - Support `E2E_SUITE` (`"main" | "minimal" | "founder" | "all"`, default `"all"`, throwing on any invalid value). Filter BOTH `projects` and `webServer` to only the selected suite so at most 1 API + 1 web server ever run at once when scoped (`main`, `minimal`, or `founder`).
  - Keep local default (`E2E_SUITE=all`, `!IS_CI`) compatible with existing local PM2 staging (`:3082`) + `:3003` minimal + `:3005/:3006` founder workflows (while allowing `E2E_SUITE=main` locally to skip booting the auxiliary minimal/founder servers).
  - Replace `bun run --filter @snc/api dev` (`tsx watch`) with `bun run --filter @snc/api start` (`node --import tsx src/index.ts`) everywhere in `playwright.config.ts`.
  - When `IS_CI` (or `E2E_USE_BUILT_WEB=true` for local verification against built Nitro), launch web servers via `node apps/e2e/scripts/e2e-web-proxy.mjs` against `apps/web/.output/server/index.mjs` (never `bun run vite`), setting `use.baseURL` and the paired API's `CORS_ORIGIN`/`BETTER_AUTH_URL` to match the active suite origin (`:3101` for `main`, `:3103` for `minimal`, `:3105` for `founder`).
  - Set `trace: IS_CI ? "on-first-retry" : "retain-on-failure"`, `video: IS_CI ? "on-first-retry" : "retain-on-failure"`, keeping `screenshot: "only-on-failure"`.
  - Keep `chromium-founder` independent of `setup` when `E2E_SUITE=founder` (it registers/signs in against its own origin directly); keep `chromium-minimal` depending on `["setup"]` when `E2E_SUITE=minimal` (it uses `auth/admin.json`).
- **A3 — Targeted `mobile` project matrix (`apps/e2e/playwright.config.ts`):**
  - `chromium` continues running 100% of non-specialized specs (zero coverage loss).
  - `mobile` (Pixel 7) uses an explicit `MOBILE_SPECS` `testMatch` covering all 12 mobile/responsive/navigation/public-journey specs: `responsive/no-horizontal-scroll.spec.ts`, `navigation.spec.ts`, `landing.spec.ts`, `content-detail.spec.ts`, `creator-profile.spec.ts`, `creator-press-kit.spec.ts`, `creator-manage-press-photos.spec.ts`, `join-follower.spec.ts`, `studio-inquiry.spec.ts`, `mailing-list.spec.ts`, `auth-flow.spec.ts`, and `accessibility.spec.ts`.
- **A4 — Sequential built-Nitro CI pipeline & documentation (`.forgejo/workflows/test-and-build.yml`, `apps/e2e/README.md`):**
  - Update `test-e2e` in `.forgejo/workflows/test-and-build.yml` to run three sequential build-and-test passes — `main`, `minimal`, and `founder` — each with its exact `VITE_FEATURE_*` / `VITE_LAUNCH_MODE` / `VITE_SITE_URL` build flags (`NODE_OPTIONS='--max-old-space-size=4096'`), `E2E_SUITE=<suite>`, and separate `PLAYWRIGHT_HTML_REPORT=playwright-report/<suite>` paths under `apps/e2e/playwright-report/`.
  - Update `apps/e2e/README.md` to document `E2E_SUITE`, CI built-Nitro + proxy serving, `on-first-retry` CI trace/video behavior, and the targeted `mobile` project list.
- **A5 — End-to-end verification against built Nitro:**
  - Run `bun run test:scripts`, `bun run --filter @snc/e2e typecheck`, and `nextup check`.
  - Empirically verify **all three suites (`main`, `minimal`, `founder`)** locally with `E2E_USE_BUILT_WEB=true` against built Nitro + `e2e-web-proxy.mjs` (using `--retries=0`, `E2E_PLAYOUT=skip`, matching CI's exact serving architecture) to prove zero regressions under the production Nitro bundle!
