---
id: "1x69sj5n-fix-ssr-pino-pretty-crash-globalplayer-suspense-loop-creator-streaming-503-and-e2e-regressions"
title: "Fix SSR pino-pretty crash, GlobalPlayer Suspense loop, creator streaming 503, and E2E regressions"
created: "2026-12-23T20:05:21Z"
updated: "2026-12-23T20:05:39Z"
tags: ["review"]
surfaces: ["ui"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["content","creators","design-system"]
---
## Context

Forgejo CI run #57 (`test-e2e` on `fa90d735`) surfaced 49 failures across `chromium` and `mobile`, all reproduced locally against `:3082` and traced to 5 distinct root causes (including two real live-app regressions from Waves 1–3):
1. **SSR `pino-pretty` transport crash (`apps/web/src/lib/logger.ts`):** Wave 3 made `getSsrLogger()` initialize `pino({ transport: { target: "pino-pretty" } })` lazily inside SSR `createServerFn` / `createIsomorphicFn` frames. Because `pino` resolves string transport targets relative to the runtime caller frame, Vite/Nitro SSR frames fail with `Error: unable to determine transport target for "pino-pretty"` on the first warning — turning every 404/403/503/loader-warning into a 500 (~34 of the 49 failures).
2. **`GlobalPlayer` infinite Suspense loop (`apps/web/src/components/media/global-player.tsx`):** `LazyPlayerSlot` constructs `React.lazy(...)` via `useState(lazyInnerPlayer)`. In React 19, when a component suspends on its initial render before committing, React discards uncommitted `useState` state — so when the chunk resolves, `useState(lazyInnerPlayer)` creates a fresh uninitialized `React.lazy` wrapper and suspends forever (`content-detail.spec.ts` collapsed audio bar + any real browser audio/video playback).
3. **Browser `503 /api/streaming/status` on creator profiles (`apps/web/src/routes/creators/$creatorId/index.tsx`):** `CreatorDetailPage` unconditionally polls `apiGet("/api/streaming/status")` in the browser on mount even when streaming is unconfigured (`503 STREAMING_NOT_CONFIGURED`), breaking `creator-profile.spec.ts` and `creator-press-kit.spec.ts` in CI and any non-SRS deployment.
4. **Pre-hydration form submit race in E2E (`apps/e2e/tests/accessibility.spec.ts`, `apps/e2e/tests/auth-flow.spec.ts`):** Wave 1 eliminated the blank SSR flash on `/login` and `/register`, so Playwright now clicks the SSR `<button type="submit">` before React hydrates unless the spec waits for hydration.
5. **Required-field `*` label matcher in E2E (`apps/e2e/tests/studio-inquiry.spec.ts`):** Wave 2 added `<RequiredMarker />` (`<span aria-hidden="true">*</span>`) inside required `<label>` elements on `/studio/inquire`; Playwright's `getByLabel("Name", { exact: true })` matches `<label>` DOM text (`Name*`) instead of the ARIA accessible name (`Name`).
6. **Mobile footer clearance check on `/join/animalfuture` (`no-horizontal-scroll.spec.ts:26`):** Verify that once #1 fixes the 500 on 404 routes, both 404 and 200 `/join/*` pages clear the `56px` mobile bottom tab bar (`<= 788px` at `390×844`) on initial viewport load; tighten mobile footer spacing if needed while keeping 44px tap targets.

## Scope

- `apps/web/src/lib/logger.ts` (+ unit tests)
- `apps/web/src/components/media/global-player.tsx` (+ unit tests)
- `apps/web/src/routes/creators/$creatorId/index.tsx` (+ unit tests)
- `apps/web/src/components/layout/footer.module.css` (only if needed after #1 so mobile `/join/*` 404 and 200 both clear the bottom tab bar at `390×844`)
- `apps/e2e/tests/accessibility.spec.ts`, `apps/e2e/tests/auth-flow.spec.ts`, `apps/e2e/tests/studio-inquiry.spec.ts`

## Acceptance

- **A1 — Crash-proof SSR `pino-pretty` resolution (`apps/web/src/lib/logger.ts`):**
  - Resolve `"pino-pretty"` eagerly via `createRequire(import.meta.url).resolve("pino-pretty")` inside a `try/catch` (keeping `logger.ts` side-effect free for client tree-shaking — resolve only when `getSsrLogger()` constructs the logger). Pass the resolved absolute path as `transport.target`; if resolution throws (or `pino()` transport creation throws), fall back cleanly to plain JSON `pino` with no `transport` so `getSsrLogger()` can NEVER throw and crash SSR.
  - Keep `pino` and `node:module` 100% out of client bundles (verify `bun run --filter @snc/web build` emits zero `pino` references in client assets).
  - Add unit test coverage in `apps/web/tests/unit/lib/logger.test.ts` verifying fallback to plain `pino` when `pino-pretty` is unresolvable and absolute target resolution when available.
- **A2 — Fix `GlobalPlayer` infinite Suspense loop (`apps/web/src/components/media/global-player.tsx`):**
  - Hold the `React.lazy(...)` inner player reference outside `useState` (module-level `let innerPlayerComponent = lazyInnerPlayer()`, replaced via `resetLazyInnerPlayer()` only when retrying after a chunk error, plus an exported test reset helper if needed). Remove `useState(lazyInnerPlayer)` from inside a suspending component so real asynchronous dynamic imports mount `<MediaPlayer>` on the first play without suspending forever.
  - Preserve chunk error boundary + "Try again" retry behavior and channel-switch non-re-suspension.
  - Add a unit test in `apps/web/tests/unit/components/media/global-player.test.tsx` using a real deferred/async `Promise` (resolving after a macrotask/tick so React actually suspends and discards uncommitted initial render state!) proving `<MediaPlayer>` mounts cleanly and chunk-retry still works.
- **A3 — Avoid browser `503 /api/streaming/status` noise on creator profiles (`apps/web/src/routes/creators/$creatorId/index.tsx`):**
  - Resolve initial creator live-channel state and streaming availability in the route loader via `fetchApiServer({ data: "/api/streaming/status" })` (catching `503` / errors server-side cleanly without throwing and passing `{ liveChannel, streamingAvailable }`).
  - Only run the client 30s `apiGet("/api/streaming/status")` polling interval when `streamingAvailable` is `true` (and stop polling if a later response returns `503`), so creator profile pages emit zero `503` requests in CI or non-SRS environments while still updating live creator channels when streaming is enabled.
  - Update creator profile route unit tests to cover both `streamingAvailable: false` (zero client `/api/streaming/status` fetches) and `streamingAvailable: true` (renders live banner + polls).
- **A4 — E2E hydration & required-label matcher alignment (`apps/e2e/tests/`):**
  - Add `await waitForHydration(page)` before form interaction on SSR-rendered `/login` and `/register` in `apps/e2e/tests/accessibility.spec.ts` and `apps/e2e/tests/auth-flow.spec.ts`.
  - Update `apps/e2e/tests/studio-inquiry.spec.ts` to select required `Name` and `Email` textboxes via `getByRole("textbox", { name: "Name", exact: true })` and `getByRole("textbox", { name: "Email", exact: true })` (matching the ARIA accessible name while preserving the visual `<RequiredMarker />`).
- **A5 — Mobile `/join/*` footer clearance & full verification:**
  - Verify `no-horizontal-scroll.spec.ts` passes on BOTH `chromium` and `mobile` (including `/join/animalfuture` AND `/join/nonexistent` 404 at `390×844` — adjust `footer.module.css` mobile vertical spacing only if a real 404 or 200 page still exceeds `788px`, preserving 44px link tap targets).
  - Run `bun run --filter @snc/web build`, `nextup check` (all 6 `test:unit` suites, `platform-lint`, `doc-links`), Playwright E2E across all previously failing specs on BOTH `chromium` and `mobile` against `:3082`, and cold cross-family closing review.
