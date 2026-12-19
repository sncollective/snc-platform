---
id: "wwgjg5jd-playout-channels-flash-black-reload-every-5-10s"
title: "Honest airing state, watchable 24/7 /live playout, and playback stability"
created: "2026-12-01T01:08:04Z"
updated: "2026-12-19T00:40:41Z"
workflow: "dev"
stage: "done"
domain: ["streaming","playout"]
tags: ["bug","design-review"]
kind: "feature"
surfaces: ["api","ui","e2e"]
---
Playout channels flash black + show loading spinner and reload every 5-10 seconds on `/live`. Undetermined whether live streams also affected. Possibly related to the AAC 128k→256k bump landed yesterday in `playout-liq-256k-audio-bump`, or to liquidsoap/SRS HLS segment rotation cadence.

Surfaced 2026-04-22 during review of `live-page-auto-scroll` (acceptance-tested `/live` and observed the flash cycle on playout channels).

## Acceptance

- **A1 — Honest 3-state `liveState` across broadcast and playout channels:** `GET /api/streaming/status` queries Liquidsoap Harbor `/channels/{id}/now-playing` (reading `selected`) alongside SRS publish presence uniformly across active `broadcast` and `playout` channels so:
  - active RTMP live creator (or broadcast carrying live) → `"live-creator"`,
  - real queue/pool/carried media airing (not `mksafe`/`blank`) with active SRS publish → `"scheduled-playout"` (including pool-fed playout channels and real `nowPlaying` metadata),
  - `mksafe`/`blank` silence or no active SRS publish → `"offline"`.
- **A2 — Watchable 24/7 playout on `/live`:** `/live` mounts the video player for both `"live-creator"` and `"scheduled-playout"`, showing `LIVE` badge + live chat for `"live-creator"`, `"Scheduled"` badge + Now Playing + `ScheduledChatPanel` (*"Chat opens when {channel} is live"*) for `"scheduled-playout"`, and the `"OFF AIR"` standby slate + `NotifyMeForm` strictly for `"offline"`.
- **A3 — No 5–10s black-flash / reload cycle:** Root cause of the 5–10s flash/reload cycle on playout channels is diagnosed live against real media flowing through Liquidsoap → SRS → Chromium and resolved (encoder GOP/keyframe/HLS cadence alignment and/or player reconciliation stability), with sustained playback verified without reload flashes.
- **A4 — Verification:** Unit tests cover honest `deriveLiveState` / Harbor `selected` handling and `/live` 3-state UI, and Playwright E2E verifies playback (`creator-channel-browser-playback` / `live-streaming` specs).

## Context

Combines `wwgjg5jd` (playout channels flash black + reload every 5–10s) and absorbed `p21v1e44` (channel `liveState` shows "Offline" while streaming), aligned with the 2026-12-18 operator decision that `/live` should be watchable 24/7 whenever real programmed media is airing while keeping chat live-creator-only and `"OFF AIR"` strictly for `blank()`/offline channels.

## Design

### Live Diagnosis Summary (2026-12-18)

1. **5–10s black-flash / reload cycle (`wwgjg5jd`) — root cause confirmed in live SRS + Liquidsoap:**
   - Inspected `snc-liquidsoap` startup logs (`frame.video.framerate set to: 25`), generated `liquidsoap/playout.liq` (`g="60"`), `srs.conf` (`hls_fragment 2; hls_window 10;`), and the live SRS variant playlist (`GET http://localhost:8080/live/snc-tv.m3u8?hls_ctx=...`):
     ```m3u8
     #EXT-X-TARGETDURATION:3
     #EXTINF:2.400, no desc  (only 5 segments in playlist = 12s window)
     ```
   - At `25 fps`, `g="60"` produces keyframes every **`2.400s`** (exceeding `hls_fragment 2` and forcing `EXT-X-TARGETDURATION:3`). With `hls_window 10`, SRS keeps only 4–5 segments (~9.6–12s total) while Vidstack/`hls.js` defaults to `liveSyncDurationCount = 3` (7.2–9s behind live edge). That leaves ~2.5s margin before a buffered/requested segment is evicted from the trailing edge of SRS's playlist every 5–10s → `hls.js` stall/404 → black flash + loading spinner + reload.
2. **False `"Offline"` / false `"Scheduled"` airing state (`p21v1e44`) and silent pool stall:**
   - Live Harbor on `S/NC Classics` (`playout`) returned `{ selected: "mksafe", elapsed: 827674, remaining: -1 }`, while `S/NC TV` (`broadcast`, carrying `Classics`) returned `{ selected: "switch.2", elapsed: 827674, remaining: -1 }`.
   - `Classics` was stuck on `mksafe` because its `request.dynamic` prefetch loop died on `2026/12/09 07:43:54` from an uncaught `http.get` exception (fixed in sibling Feature 1 `7d27ygyx`, which is a prerequisite for real pool playback verification).
   - `apps/api/src/services/srs.ts` only polled Harbor for `broadcast` (ignoring `selected`) and only checked `playout_queue` DB rows for `playout` — making `S/NC TV` report `"scheduled-playout"` on 9.5 days of silence while pool-fed playout channels reported `"offline"`.
   - In addition, `pool/next` returned a bare `s3://` URI with no `annotate:`, `pushTrack` annotated only `s3_uri` without `title`, and `queueStatus.nowPlaying` DB rows stayed `status = 'playing'` even after queue playback fell through to the pool.

### Chosen Approach & Boundaries

#### 1. Deterministic Liquidsoap source IDs, unified `s3_uri`+`title` annotations, and aligned GOP/HLS geometry (A1, A3)
- **Liquidsoap renderer (`apps/api/src/services/liquidsoap-render.ts`):**
  - Align FFmpeg video encoder to Liquidsoap's 25 fps frame clock and 2s HLS fragments (verified via `liquidsoap --check` on 2.4.5):
    `%video(codec="libx264", preset="ultrafast", b="2500k", g=50, keyint_min=50, sc_threshold=0, pixel_format="yuv420p")`
    (`50 frames / 25 fps = exact 2.000s` GOP, zero scene-cut drift, standard `yuv420p`).
  - Assign deterministic `id` parameters to rendered sources (verified via `liquidsoap --check` on 2.4.5):
    - `${vid}_live`: `id="${vid}_live"`
    - `${vid}_pool`: `id="${vid}_pool"`
    - `${vid}_queue_program`: `id="${vid}_queue_program"`
    - `${vid}_source`: `id="${vid}_source"` (on both `switch(...)` and broadcast `fallback(...)`)
    - infallible tail: single `mksafe(id="${vid}_blank", blank())` per channel (in manual mode, if `pinnedVar` is absent, emit a single blank case so Liquidsoap never creates duplicate auto-suffixed blank sources).
  - For playout channels, attach `${vid}_source.on_metadata(synchronous=false, ...)` to update `${vid}_uri` and `${vid}_title` for **both** queue and pool tracks, while keeping the `track-event` HTTP POST strictly on `${vid}_queue.on_metadata` (operator queue pushes only).
- **Unified `annotate:` URI+title formatting for BOTH queue pushes AND `pool/next` (`apps/api/src/services/liquidsoap-client.ts`, `apps/api/src/services/playout/prefetch.ts`, `apps/api/src/services/editorial-control.ts`):**
  - Export a shared `formatAnnotatedLiquidsoapUri(uri: string, title?: string | null): string` helper (safely escaping `\`, `"`, `,`, and control characters in `annotate:` values) emitting `annotate:s3_uri="...",title="...":s3://...` (omitting `title` only when empty/null).
  - Use it in **both**:
    1. `resolvePoolNextUri` (fetching `title` alongside keys from `playoutItems` / `content`), AND
    2. `LiquidsoapClient.pushTrack(channelId, uri, title?)` + `pushPrefetchBuffer` (resolving DB title alongside URI when prefetching queue items), so operator queue pushes on BOTH `playout` AND `broadcast` (`S/NC TV`) channels carry real DB titles into Harbor even when media files have empty container tags!
- **SRS HLS window (`srs.conf` and `deploy/srs.conf.prod.example`):**
  - Bump `hls_window 10;` → **`hls_window 30;`** (keeping `hls_fragment 2;`), giving 15 × 2.0s segments in the rolling playlist with zero extra live-edge latency.

#### 2. Resilient, Harbor-backed honest 3-state `liveState` (A1)
- **Short-TTL read-through cache + last-known grace state (`apps/api/src/services/srs.ts` + `apps/api/src/services/liquidsoap.ts`):**
  - Add `getChannelNowPlaying(channelId: string)` in `apps/api/src/services/liquidsoap.ts` returning `LiquidsoapNowPlaying | null` **with `selected` preserved**.
  - In `srs.ts`:
    - Cache/coalesce the combined SRS streams + per-channel Harbor snapshot for **2 seconds** (`STATUS_PROBE_CACHE_TTL_MS = 2_000`) so concurrent `/api/streaming/status` viewer polls do not fan out N Harbor HTTP calls per request.
    - Keep a per-channel **last-known probe cache** (`LAST_KNOWN_GRACE_MS = 30_000`) for transient probe failures:
      - If the SRS `/api/v1/streams/` fetch fails (network error / timeout / non-OK), reuse the last-known SRS active-stream set within the 30s grace window instead of abruptly marking every channel offline.
      - Classify Harbor `selected` into five explicit states:
        - `"live"`: `selected` matches `/_live(\.\d+)?$/`
        - `"blank"`: `selected` matches `/(_blank|mksafe)(\.\d+)?$/`
        - `"carried"`: `selected` matches `/^(ch_[A-Za-z0-9_]+)_source(\.\d+)?$/` → recurse (cycle-guarded via `visited` set) into that carried channel's Harbor state; if the carried channel is missing from the Harbor map, classify as `"unknown"`.
        - `"media"`: `selected` matches `/(_queue_program|_pool)(\.\d+)?$/` or `channel-<id>`
        - `"unknown"`: Harbor returned `null` (timeout/unreachable), `"(none)"`, or an opaque pre-restart ID like `"switch.2"`.
      - When a channel's Harbor classification is `"unknown"`, fall back to its last-known non-unknown Harbor classification within the 30s grace window (if any); only if no recent media state exists AND `queueStatus?.nowPlaying` is absent does it default conservatively to `"offline"` (never tearing down a healthy playing channel on a single 2s timeout, and never falsely labeling pre-restart `switch.2` silence as `"scheduled-playout"`).
      - For `broadcast`: `"live"` (from Harbor `_live` OR `getAiringSource() === "live"`) → `"live-creator"`; else if `hasActiveSrsSession && harborMode === "media"` → `"scheduled-playout"`; else `"offline"`.
      - For `playout`: if `hasActiveSrsSession && harborMode === "media"` → `"scheduled-playout"`; if `hasActiveSrsSession && harborMode === "unknown" && queueStatus?.nowPlaying != null` → `"scheduled-playout"`; else `"offline"` (explicit `"blank"` always produces `"offline"`).
      - For `live-ingest`: `hasActiveSrsSession ? "live-creator" : "offline"` (unchanged).
  - **Accurate `nowPlaying` metadata (no stale queue title over pool/carried content, no S3 key leakage):**
    - Resolve the DB `queueStatus.nowPlaying` row's S3 URI **strictly server-side** inside `srs.ts` via `resolveContentUri` (never exposing raw S3 keys on public or admin `PlayoutQueueEntrySchema` payloads).
    - On `playout` channels, prefer DB `queueStatus.nowPlaying` (richer `itemId`/`duration`) **only when** Harbor is `"unknown"` OR `harborNp.uri` matches that server-side resolved S3 URI; otherwise build `nowPlaying` directly from Harbor (`title`, `elapsed`, `remaining`).
    - On `broadcast` channels carrying another channel (`"carried"`), inherit the resolved carried channel's `nowPlaying` metadata when its own Harbor `title` is empty.

#### 3. Seamless 24/7 `/live` player & takeover contract (A2, A3)
- **Single `contentType: "live"` across `scheduled-playout` ↔ `live-creator` (`apps/web/src/routes/live.tsx` + `apps/web/src/components/media/global-player.tsx`):**
  - Keep **one consistent `contentType: "live"`** and `streamType: "live"` for ALL `/live` channels (both `scheduled-playout` and `live-creator`). Because `mediaNeedsUpdate` compares `id`, `streamType`, and `source.src`, a `scheduled-playout` ↔ `live-creator` takeover/release on `S/NC TV` swaps badges and chat UI **in place without calling `actions.clear()` or remounting `<MediaPlayer>`**.
  - Split `live.tsx`'s gating cleanly:
    - `rawIsOnAir = selectedChannel?.hlsUrl != null && (selectedChannel.liveState === "live-creator" || selectedChannel.liveState === "scheduled-playout")`.
    - `isOnAir`: holds `true` across up to `OFFLINE_CLEAR_THRESHOLD = 3` distinct `"offline"` observations (spaced by at least `OFFLINE_MISS_MIN_INTERVAL_MS = 5_000` so SSE refetches inside the 2s server cache cannot burn all 3 misses from one probe!) whenever the selected channel is already loaded in the player, resetting immediately when the user switches channels or the channel returns on-air. This holds BOTH the player mount AND the live layout together (preventing an `OffAirStandby` flash around a still-mounted player!).
    - `isLiveChatOpen = selectedChannel?.hlsUrl != null && selectedChannel.liveState === "live-creator"` — mounts `ChatProvider` / `ChatPanel` / mobile Chat tab; when `isOnAir && !isLiveChatOpen` (`scheduled-playout`), renders `ScheduledChatPanel` (*"Chat opens when {channel.name} is live"*).
    - Render the `Now Playing` bar for **both** `playout` AND `broadcast` channels whenever `selectedChannel.nowPlaying?.title` is non-empty.
  - **Mini-player background cleanup (`GlobalPlayer`):**
    - Update `global-player.tsx:71` from `status.channels.some((c) => c.id === mediaId)` to `status.channels.some((c) => c.id === mediaId && c.liveState !== "offline")` so a mini-player left running after leaving `/live` cleanly dismisses after 3 consecutive offline polls when a playout channel goes off-air.

#### 4. Production Rollout & Full-Stack Verification Plan (A3, A4)
- **Prerequisite:** Feature 1 (`7d27ygyx`) passes design review and lands first (or alongside) so `request.dynamic`'s `try ... catch` + `retry_delay=5.0` keeps `S/NC Classics` and `S/NC TV` actively airing real pool media instead of stalling on `mksafe`.
- **Unit tests:**
  - `apps/api/tests/services/srs.test.ts` + `liquidsoap.test.ts` + `liquidsoap-client.test.ts`: cover `"live"`, `"media"`, `"blank"`, `"carried"` (both media and blank carried child), `"unknown"` grace cache (Harbor timeout & SRS failure), opaque pre-restart `switch.2`, server-side URI matching (no stale queue title), and `formatAnnotatedLiquidsoapUri` on both `pushTrack` (broadcast + playout queues) and `resolvePoolNextUri`.
  - `apps/api/tests/services/liquidsoap-config.test.ts`: assert deterministic IDs, single `_blank` tail in manual mode, `g=50`, `keyint_min=50`, `sc_threshold=0`, `pixel_format="yuv420p"`, and `on_metadata` on playout `${vid}_source`.
  - `apps/web/tests/unit/routes/live.test.tsx`: cover all 3 states (`live-creator` → player + LIVE + chat; `scheduled-playout` → player + Scheduled + Now Playing + ScheduledChatPanel; `offline` → OffAirStandby + no player), seamless `scheduled-playout` ↔ `live-creator` transition with zero `actions.clear()` remounts, and 3-miss time-gated offline hysteresis holding both `isOnAir` and player mount.
- **Full-stack live verification (recorded locally, since CI sets `E2E_PLAYOUT=skip`):**
  - Regenerate `liquidsoap/playout.liq`, restart `snc-srs` and `snc-liquidsoap` in dev.
  - Verify SRS variant `.m3u8` emits `#EXTINF:2.000` with ~15 segments (`hls_window 30`).
  - Run a **>= 60s sustained Chromium playback test** on `/live` against live airing playout media (well past the 30s `hls_window` and spanning multiple 8s pool track boundaries): assert continuous `currentTime` advancement, zero `<video>` errors, zero `playerSkeleton`/`playerError` remounts, and live `Now Playing` title display.
  - Run `apps/e2e/tests/live-streaming.spec.ts` and `apps/e2e/tests/creator-channel-browser-playback.spec.ts`.
  - **Production deploy note:** deploying this feature requires regenerating/restarting production Liquidsoap (not just startup `writeConfigOnly`) AND updating/reloading production SRS with `hls_window 30` (`deploy/srs.conf.prod.example`).
