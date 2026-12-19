---
id: "7d27ygyx-srs-on-publish-retry-loop-api-rate-limiter-permanent-playout-wedge"
title: "Playout & SRS backend stability: break callback rate-limit wedge, stop pool/next hot-loop, and scope platform simulcast forwarding"
created: "2026-12-01T01:08:24Z"
updated: "2026-12-18T23:43:58Z"
workflow: "dev"
stage: "done"
domain: ["streaming","playout"]
tags: ["bug","security","design-review"]
kind: "feature"
surfaces: ["api"]
---
Observed live in dev (2026-06-12) while bootstrapping the UX-review audit env: when the
on_publish callback fails for any sustained reason (here: empty/unmigrated DB), SRS
rejects the publish, Liquidsoap immediately reconnects and republishes (~1/s), and the
retry storm permanently saturates `srsCallbackLimiter` (30 req / 60s in
`apps/api/src/app.ts`). Even after the underlying failure is fixed, every subsequent
on_publish gets 429 → SRS rejects → Liquidsoap retries → the window never clears. The
playout→SRS chain stays down until an operator manually stops the publisher for >60s.

Evidence: `~/.pm2/logs/api-out.log` continuous 429s on
`/api/streaming/callbacks/on-publish`; `docker logs snc-srs` shows
`on_publish failed ... RATE_LIMIT_EXCEEDED, code=429`; Liquidsoap logs show
`Error while connecting: Avutil.Error(Input/output error)` reconnect loop.

Deeper diagnosis (same session): the wedge has a second persistence mechanism. After
the retry storm, SRS holds **zombie publisher sessions** for the affected streams —
`acquire_publish() ... Resource temporarily unavailable` in `docker logs snc-srs` — so
even once the rate-limit window clears and on_publish returns 200, Liquidsoap's fresh
RTMP connects are bounced at the RTMP layer (`Avutil.Error(Input/output error)` on
output connect), which re-establishes the retry storm and re-saturates the limiter.
Recovery requires restarting BOTH: stop Liquidsoap → restart SRS (clears zombies) →
wait >60s (clears limiter) → start Liquidsoap. Also observed: the generated
`playout.liq` retained a stale third channel (`channel-s-nc-music`) from a pre-wipe DB
state — stale-config drift compounding the storm (one more retry loop than there are
real channels).

Fix directions to weigh at scope time: exempt or key the SRS callback limiter
differently (it's a single trusted caller authenticated by secret — IP-keyed
brute-force limiting may be the wrong tool entirely); or make 429 responses to SRS
return success-with-noop so SRS doesn't treat throttling as rejection; or add backoff
in the generated Liquidsoap config's reconnect policy. Relates to the
`bold-channel-topology` epic's drift-detection feature (this is exactly the class of
silent playout-down state it should surface loudly).

## Acceptance

- **A1 — Valid SRS callbacks cannot self-wedge on rate limits:** `verify-srs-callback` authenticates `SRS_CALLBACK_SECRET` before rate limiting so valid callbacks from the trusted SRS server are never throttled into a `429` retry storm, while unauthenticated or bad-secret requests remain rate-limited.
- **A2 — Liquidsoap RTMP reconnect backoff:** Generated `playout.liq` applies reconnect backoff on `output.url` so transient SRS/API restarts do not hammer SRS at ~1 req/s into zombie publisher sessions.
- **A3 — Platform simulcast forwarding scoped to broadcast only:** `handleSrsOnForward` returns platform-level simulcast destinations (`creatorId IS NULL`) strictly for `role === "broadcast"` (`snc-tv`), never duplicating platform Twitch/YouTube pushes on background `playout` channels (e.g., `channel-classics`).
- **A4 — `pool/next` cannot hot-loop or serve soft-deleted media:** Root cause of the ~9 req/s `pool/next` hot-loop is confirmed in the dev container; rendered `playout.liq` `request.dynamic` checks HTTP `200` status and applies retry/backoff throttling (`retry_delay`) so empty/error/unresolvable responses cannot tight-loop; platform pool selection filters `content.deleted_at IS NULL`; routine playout callback request logs drop from `info` to `debug`.
- **A5 — Regression coverage:** Unit and/or integration tests cover callback auth-before-rate-limit ordering, broadcast-only platform simulcast forwarding, soft-deleted platform pool exclusion, and rendered `.liq` status-code/backoff guards.

## Context

Combines `7d27ygyx` (SRS `on_publish` retry loop × API rate limiter permanent wedge), absorbed `eq81jh4z` (Liquidsoap `pool/next` callback ~9 req/s hot-loop that logged 795 MB in 2.5 days), and the `isPlayoutStream` broadcast-vs-playout simulcast forwarding bug spotted during architecture review on 2026-12-18.

## Design

### Live Diagnosis Summary (2026-12-18)

1. **`pool/next` ~9 req/s hot-loop AND permanent pool stall (`eq81jh4z`):** Verified directly against `snc-liquidsoap` (Liquidsoap 2.4.5) via `liquidsoap -h request.dynamic`, container logs, and `snc` Postgres:
   - Liquidsoap 2.4.5's `request.dynamic` defaults to **`retry_delay = 0.1` seconds (10 req/s)** whenever the callback returns `null` OR when a returned request fails to resolve/decode. `S/NC TV` (`895e30b6...`, empty `channel_content` pool — the exact channel ID from `eq81jh4z`) polled `pool/next` nonstop at ~9 req/s whenever `200 ""` → `null` was returned.
   - Separately, `snc-liquidsoap` logs at `2026/12/09 07:43:54` showed `request.dynamic.1` (`S/NC Classics`, whose 3 Garage MP4s are valid 8s H.264/AAC files that `aws s3 cp` downloads cleanly) played its single startup-prefetched track `RID 0`, then stopped fetching forever when an uncaught `http.get` exception killed its prefetch loop during an API restart — leaving `Classics` on `mksafe(blank())` for 9.5 days.
   - Rendered `http.get(...)` also checked only `uri == ""` without verifying `res.status_code == 200` or catching transport errors, and platform pool selection omitted `c.deleted_at IS NULL` in **both** `editorial-control.ts` (`resolvePoolNextUri`) and `services/playout/auto-fill.ts`, while unpushed `playout_queue` rows whose content is later soft-deleted are never retired before prefetch/promotion.
2. **SRS `on_publish` ↔ `srsCallbackLimiter` permanent wedge (`7d27ygyx`):** `apps/api/src/app.ts:223` mounts `srsCallbackLimiter` (`30 req / 60s`) on `/api/streaming/callbacks/*` **before** `verifySrsCallback` authenticates `?secret=<SRS_CALLBACK_SECRET>`. Because direct SRS calls share one bucket (no `x-forwarded-for` → `"unknown"` key), any transient failure + Liquidsoap's default `restart_delay=2.0` RTMP retry storm permanently saturates the 60s window with `429`s.
3. **Platform simulcast duplication bug (`streaming-callbacks.ts`):** `isPlayoutStream(body.stream)` matches ANY active channel by `srsStreamName` (both `broadcast` AND `playout` roles), causing `handleSrsOnForward` to return platform Twitch/YouTube simulcast URLs for background playout channels (e.g. `channel-classics`) in addition to `snc-tv`.

### Chosen Approach & Boundaries

#### 1. Auth-before-rate-limit on `/api/streaming/callbacks/*` (A1)
- **Single wiring point:** remove `app.use("/api/streaming/callbacks/*", srsCallbackLimiter)` from `apps/api/src/app.ts` and wire a single `createSrsCallbackGuard(limiter)` middleware directly in `apps/api/src/routes/streaming.routes.ts` on the three `/callbacks/*` routes (`on-publish`, `on-unpublish`, `on-forward`), using the same `rateLimiter({ windowMs: 60_000, max: getSrsCallbackRateLimitMax(config) })` config. Keep `verifySrsCallback` exported (default instance or thin wrapper) so existing imports stay valid.
- **Exact control flow inside `createSrsCallbackGuard(limiter)`:**
  - When `config.SRS_CALLBACK_SECRET` is configured:
    1. Verify `?secret=...` in constant time (`timingSafeEqual`) **first**.
    2. If **valid**: call `await next()` directly, bypassing the limiter completely so valid callbacks from the trusted SRS server can never self-wedge on `429`. (Because a valid 32+-char secret bypasses the limiter, the limiter throttles invalid/unauthenticated noise and DoS rather than acting as an online brute-force lock against the 32-char secret; direct SRS calls without `x-forwarded-for` share the `"unknown"` limiter bucket.)
    3. If **missing or invalid**: invoke `await limiter(c, async () => {})` so `RateLimitError` propagates to `errorHandler` (`429`) once invalid attempts exceed the cap; if still under cap, log `srs_callback_rejected` and return `403 { code: 1 }`.
  - When `config.SRS_CALLBACK_SECRET` is unset: return `403 { code: 1 }` in production (unchanged); in development only, invoke `await limiter(c, next)` so unauthenticated dev retains abuse protection (unauthenticated dev without a secret can still hit the limiter, matching A1).

#### 2. Liquidsoap RTMP reconnect backoff (A2)
- In `apps/api/src/services/liquidsoap-render.ts`, emit `restart_delay=5.0` on `output.url(...)` (verified via `liquidsoap -h output.url` and `liquidsoap --check` on 2.4.5):
  `output.url(restart_delay=5.0, url="rtmp://#{srs_host}:${t.srsRtmpPort}/live/${escLiq(ch.srsStreamName)}?key=#{playout_key}", enc, ${vid}_source)`
- Cuts reconnect frequency 2.5× during SRS/API restarts.

#### 3. Broadcast-only platform simulcast forwarding (A3)
- In `apps/api/src/services/streaming-callbacks.ts`, replace `isPlayoutStream(body.stream)` with `lookupActiveChannelRole(body.stream)` returning `"broadcast" | "playout" | "live-ingest" | null` (`eq(channels.srsStreamName, streamName)` + `eq(channels.isActive, true)`).
- In `handleSrsOnForward` (non-session branch — Liquidsoap-originated publishes):
  - If `role === "broadcast"`: query `getActiveSimulcastUrls()` and return `{ code: 0, data: { urls } }` (platform Twitch/YouTube destinations).
  - If `role === "playout"` or `role === "live-ingest"` (covers both background playout channels like `channel-classics` AND E2E-profile Liquidsoap creator channels): return `{ code: 0, data: { urls: [] } }` and log `on_forward_internal_no_simulcast` at `debug` (no duplicate Twitch/YouTube forwarding and no spurious `on_forward_unknown` warnings).
  - Otherwise: keep `on_forward_unknown` warning and `{ urls: [] }`.
- Also narrow `restartPlayoutForward` in `apps/api/src/services/simulcast.ts:494` to kick only active `role === "broadcast"` publishers (matching broadcast-only forwarding) and update its comment + `docs/streaming.md:235`.

#### 4. Harden `request.dynamic`, all soft-deleted pool/queue paths, and callback log levels (A4)
- **Liquidsoap renderer (`apps/api/src/services/liquidsoap-render.ts`):**
  - Update `${vid}_pool` declaration (verified zero-warning with `liquidsoap --check` on 2.4.5):
    ```liquidsoap
    ${poolVar} = request.dynamic(id="${poolVar}", retry_delay=5.0, fun() -> begin
      try
        res = http.get(headers=[("Authorization", "Bearer #{callback_secret}")], timeout=3.0, "${poolNextUrl}")
        body = string.trim(res)
        if res.status_code == 200 and body != "" then request.create(body) else null end
      catch _ do
        null
      end
    end)
    ```
  - Prevents BOTH the 10 req/s empty/error retry storm (`retry_delay=5.0`, `res.status_code == 200`, `string.trim`, `null`) AND permanent prefetch death on API restart (`try ... catch _ do null end`).
- **Soft-deleted content exclusion across ALL playout media paths (without breaking event identity or stalling queues):**
  1. `apps/api/src/services/editorial-control.ts` (`resolvePoolNextUri` platform branch): add `AND c.deleted_at IS NULL`.
  2. `apps/api/src/services/playout/auto-fill.ts`: move `AND c.deleted_at IS NULL` out of `autoFillContentOwnershipFilter` (creator-only) into the unconditional `WHERE` clause so platform auto-fill never queues soft-deleted creator content.
  3. `apps/api/src/services/playout/prefetch.ts` (`pushPrefetchBuffer`): keep `resolveContentUri` **deletion-agnostic** so `eventAlreadyApplied` (`queue-control.ts:49`) can still match URIs for an already-pushed/playing row if its content is soft-deleted mid-playback (already-pushed items in Liquidsoap's in-memory buffer finish airing normally). Before pushing an unpushed `queued` row in `pushPrefetchBuffer`, check via a dedicated eligibility helper (e.g. `resolvePlayableContentUri` / checking `content.deletedAt === null` and non-missing source) — if an unpushed `queued` row is soft-deleted or missing its source, **retire it immediately** via `removeQueued` in `apps/api/src/services/playout-queue-transitions.ts` (looping/re-fetching unpushed queued rows up to `PREFETCH_DEPTH` so 3 deleted rows cannot starve prefetch and `promoteNext` never marks a deleted row `playing`!).
- **Routine playout callback logging (`apps/api/src/middleware/request-logger.ts`):**
  - Import `BROADCAST_INPUT_SWITCH_PATH` (`/api/playout/broadcast/input-switch`) from `../services/playout-topology.js`.
  - Add `http.onResLevel`:
    ```ts
    onResLevel: (c) => {
      if (c.error) return "error";
      if (c.res.status >= 200 && c.res.status < 300 && isRoutinePlayoutCallback(c.req.path)) {
        return "debug";
      }
      return "info";
    }
    ```
  - Preserves `hono-pino` 0.10.3's exact default (`c.error ? "error" : "info"`) for all other routes and thrown errors, while lowering routine `2xx` playout callbacks (`/api/playout/channels/*/pool/next`, `/api/playout/channels/*/track-event`, and `BROADCAST_INPUT_SWITCH_PATH`) to `"debug"`.

#### 5. Verification Plan (A5)
- **Composed-app test** (importing the real `app` from `apps/api/src/app.ts` with `errorHandler` mounted): prove >30 consecutive valid-secret requests to `/api/streaming/callbacks/on-publish` never return `429`, while >30 invalid-secret requests return `403` up to the cap and then `429`.
- **Unit tests:**
  - `apps/api/tests/services/streaming-callbacks.test.ts` + `streaming.routes.test.ts`: `on_forward` returns platform simulcast URLs ONLY for `role === "broadcast"`, returns `urls: []` for `role === "playout"` without unknown-stream warning, and keeps creator `on_forward` intact.
  - `apps/api/tests/services/editorial-control.test.ts`, `auto-fill` test, and `prefetch` test: soft-deleted content is excluded from platform `resolvePoolNextUri` and `autoFill`; unpushed soft-deleted queued rows are retired via `removeQueued` so the queue advances cleanly past deleted entries; `resolveContentUri` retains URI identity for `eventAlreadyApplied` on an already-playing deleted row.
  - `apps/api/tests/services/liquidsoap-config.test.ts`: updated `.liq` expectations assert `retry_delay=5.0`, `try`, `catch _ do`, `res.status_code == 200`, `string.trim`, `null`, and `restart_delay=5.0`; validate generated script with `docker exec snc-liquidsoap liquidsoap --check`.
  - `apps/api/tests/logging/logger.test.ts` (or `request-logger.test.ts`): verify all three routine callback paths (`/api/playout/channels/:id/pool/next`, `/api/playout/channels/:id/track-event`, and `BROADCAST_INPUT_SWITCH_PATH` `/api/playout/broadcast/input-switch`) log at `"debug"` on `200`, while `401`, ordinary routes (`"info"`), and thrown errors (`"error"`) keep existing levels.
- **Live dev recovery check:** in the dev stack, temporarily stop/restart the API while `snc-liquidsoap` is publishing to `snc-srs`, let Liquidsoap retry across the interruption, restore the API, and confirm Liquidsoap + SRS resume publishing cleanly (and `request.dynamic` resumes pool playback) without manually restarting SRS or Liquidsoap.
