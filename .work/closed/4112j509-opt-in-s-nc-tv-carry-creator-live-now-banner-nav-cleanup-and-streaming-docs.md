---
id: "4112j509-opt-in-s-nc-tv-carry-creator-live-now-banner-nav-cleanup-and-streaming-docs"
title: "Opt-in S/NC TV carry, creator Live Now banner, nav cleanup, and streaming docs"
created: "2026-12-18T22:01:00Z"
updated: "2026-12-19T01:47:59Z"
workflow: "dev"
tags: ["design-review","integration"]
surfaces: ["schema","api","ui","docs"]
stage: "done"
kind: "feature"
domain: ["streaming","playout","creators"]
---
## Context

Implements the settled Channel / Editor / Creator streaming model aligned with the operator on 2026-12-18: curated station channels own 24/7 playout, creator channels are live-RTMP-only for now (own HLS + own simulcasts), and `S/NC TV` carries a live creator onto `:1936` only by explicit editor opt-in (`featured_live_creator_id` on the broadcast channel).

## Acceptance

- **A1 — Opt-in `S/NC TV` carry persisted via Drizzle migration:** `channels` gains nullable `featured_live_creator_id` (FK → `creator_profiles.id`, `onDelete: "set null"`), generated via `drizzle-kit`, defaulting to `null` (creators stream to their own channel + own simulcasts only).
- **A2 — `on_forward` enforces opt-in carry:** `handleSrsOnForward` always returns a creator's own active simulcast destinations, and includes `LIQUIDSOAP_RTMP_URL` only when the active `broadcast` channel's `featuredLiveCreatorId === session.creatorId` (preventing unscheduled hijacks and `:1936` collisions).
- **A3 — Admin Broadcast selector in `/admin/playout`:** Admin endpoint and UI control in the `S/NC TV` broadcast banner allow selecting `"None (own channel only)"` or a specific creator as the featured live carry target.
- **A4 — Creator profile `"Live Now"` banner:** Public `/creators/:handle` displays an accessible `"Live Now"` banner/CTA linking to `/live?channel=<id>` when that creator's channel is currently live.
- **A5 — Creator Manage nav cleanup & standing docs:** Hide the unused `Programming` tab from Creator Manage nav (keeping `<EditorialSurface>` and `/admin/playout` intact for curated station channels) and update `docs/streaming.md` to document the settled Channel / Editor / Opt-in Carry / 3-state `/live` model.
- **A6 — Verification:** Unit tests, real-Postgres integration tests (`on_forward` opt-in carry + admin update), and `check-doc-links.py` pass.

## Design

### 1. Schema, Migration & Creator-Status Lifecycle (A1)

- Add two columns in `apps/api/src/db/schema/streaming.schema.ts` in one Drizzle migration:
  1. On `channels`: nullable `featuredLiveCreatorId` (`featured_live_creator_id`, `text`, defaulting to `NULL`, FK referencing `creatorProfiles.id` with `{ onDelete: "set null" }`), plus index `channels_featured_live_creator_idx`.
  2. On `streamSessions`: `carriedOnBroadcast` (`carried_on_broadcast`, `boolean`, `.notNull().default(false)`), recording whether `handleSrsOnForward` actually forwarded that session onto Liquidsoap `:1936`, plus index `stream_sessions_active_carried_idx` on `(carriedOnBroadcast, endedAt)`.
- Generate the SQL migration strictly via `bun run --filter @snc/api db:generate` (never hand-written SQL), verify with `bash apps/api/scripts/validate-migrations.sh`, and apply to dev Postgres via `bun run --filter @snc/api db:migrate`.
- Rollout note: deploy while no creator is live on `:1936` (an already-running pre-migration forward would have `carried_on_broadcast = false`).
- Creator non-active lifecycle cleanup:
  - In `apps/api/src/services/creator-lifecycle.ts` (`archiveCreator`), clear `channels.featuredLiveCreatorId = null` (with `updatedAt = new Date()`) for any channel referencing `creatorId` **before** the `contentIds.length === 0` early return.
  - In `apps/api/src/routes/admin-creators.routes.ts` (`PATCH /:creatorId/status`), whenever `status !== "active"` (covering both `"inactive"` and `"archived"`), call `clearFeaturedLiveCreator(creatorId)` from `apps/api/src/services/broadcast-carry.ts`. Clearing `featuredLiveCreatorId` deliberately does NOT clear `streamSessions.carriedOnBroadcast` on any still-running session, so the `:1936` collision guard in §3 still prevents a second creator from colliding on `:1936` while the deactivated creator's active forward finishes (or is force-cleared).

### 2. Per-Creator Deterministic OBS Stream Names & Legacy Reclaim (A2, A4)

- Export `creatorSrsStreamName(creatorId: string): string => \`creator-${creatorId}\`` in `packages/shared/src/streaming.ts` (matching `ensureCreatorChannel` in `apps/api/src/services/channels.ts:255`).
- Update `apps/web/src/routes/creators/$creatorId/manage/streaming.tsx:74`:
  - Change `obsStreamKeyOf(rawKey)` to `obsStreamKeyOf(creatorId, rawKey)` returning `` `${creatorSrsStreamName(creatorId)}?key=${rawKey}` `` so every creator gets a unique deterministic stream name (`creator-<creatorId>`). Multiple creators can now publish to SRS simultaneously on their own channels without colliding on SRS or on `channels_srs_stream_name_idx`.
- Backward compatibility for legacy OBS setups still configured with `livestream?key=...`:
  - In `deactivateLiveChannel` (`apps/api/src/services/channels.ts`): clear `streamSessionId: null`, set `isActive: false`, and if `channel.ownership === "creator" && channel.creatorId !== null`, reset `srsStreamName` back to `creatorSrsStreamName(channel.creatorId)`.
  - In `activateLiveChannel` (`apps/api/src/services/channels.ts`): **before** both the missing-channel fallback `insert` AND the existing-channel `update`, release any **inactive** creator-owned channel (`ownership = 'creator'`, `isActive = false`, `creatorId != opts.creatorId`) currently holding `srsStreamName = opts.srsStreamName` by resetting its `srsStreamName` to `creatorSrsStreamName(other.creatorId)`.
- Return `{ channelId: string } | null` from `ensureLiveChannelWithChat` (`apps/api/src/services/stream-lifecycle.ts`) and use it in `handleSrsOnPublish` (`apps/api/src/services/streaming-callbacks.ts:184`) so `go_live` notifications link to `${config.BETTER_AUTH_URL}/live?channel=${channelId}` (falling back to `/live` when null).

### 3. Opt-in `S/NC TV` Carry, Atomic `:1936` Guard & Stale-Session Reconciliation (A2, A3)

- **Dedicated module `apps/api/src/services/broadcast-carry.ts`** (avoids any circular dependency between `channels.ts` and `stream-lifecycle.ts`, which already imports `channels.ts`):
  - **`reconcileActiveCarriedSessions()`:**
    - Queries open carried sessions (`isNull(streamSessions.endedAt)` AND `eq(streamSessions.carriedOnBroadcast, true)`).
    - If none exist, returns `[]` immediately (no SRS call on the common path).
    - **15-second startup grace window:** skip reconciling any session whose `startedAt` is younger than `15_000ms` (so a freshly starting `on_forward` session that has not yet appeared in SRS `/api/v1/streams` cannot be prematurely closed by a concurrent poll or another creator's `on_forward`).
    - For sessions at least 15s old, when `config.SRS_API_URL` is configured, fetches `${config.SRS_API_URL}/api/v1/streams?count=100` (5s timeout):
      - When SRS responds `200`, collects active publisher `cid`s (`stream.publish?.active && stream.publish.cid`).
      - Any mature open carried session whose `srsClientId` is **NOT** in SRS's active publisher set is confirmed dead (missed `on_unpublish` during API downtime): closes it via `closeSession({ srsClientId, callbackPayload: { reason: "reconciled_stale_carry" } })` and runs `teardownLiveChannel(srsClientId)`.
      - When SRS is unreachable or returns non-200, fails safe (keeps the session active so no silent `:1936` collision can occur).
    - Returns all remaining open carried sessions (`sessionId`, `creatorId`, `srsClientId`).
  - **Atomic opt-in carry in `handleSrsOnForward` (`apps/api/src/services/streaming-callbacks.ts`):**
    - Always fetch `creatorUrls = await getActiveSimulcastUrls(session.creatorId)`.
    - Run `reconcileActiveCarriedSessions()` before locking if needed, then inside `db.transaction(async (tx) => ...)`:
      - Lock the active broadcast channel row with `.for("update")` (`role = 'broadcast'`, `isActive = true`).
      - Check whether `broadcast?.featuredLiveCreatorId === session.creatorId` AND no *other* open session has `carriedOnBroadcast = true` (`and(isNull(streamSessions.endedAt), eq(streamSessions.carriedOnBroadcast, true), ne(streamSessions.id, session.id))`).
      - If both hold AND `Boolean(config.LIQUIDSOAP_RTMP_URL)`: update `streamSessions.carriedOnBroadcast = true` on `session.id` inside the transaction and include `config.LIQUIDSOAP_RTMP_URL` in `urls`.
      - Otherwise leave `carriedOnBroadcast = false` and return only `creatorUrls`.
    - Log `{ event: "on_forward_creator", clientId, stream, creatorId, carriedOnBroadcast, urlCount }` (never logging RTMP keys or URLs).
  - **Atomic switch/clear guard & fail-closed `force: true` kick-before-clear in `setBroadcastFeaturedLiveCreator(creatorId: string | null, opts?: { force?: boolean })` (`apps/api/src/services/broadcast-carry.ts`):**
    - First run `reconcileActiveCarriedSessions()` so a confirmed-dead stale session self-heals automatically without manual DB edits.
    - When `creatorId !== null`, validate target creator exists (`NotFoundError`) and has `status === "active"` (`ValidationError`).
    - Inspect active carried sessions (`carriedSessions`). If any open carried session has `creatorId !== targetCreatorId`:
      - **When `!opts?.force`:** refuse inside the `FOR UPDATE` transaction with HTTP `409 Conflict` (`new AppError("FEATURED_CREATOR_LIVE", "Cannot change S/NC TV carry while a carried creator stream is live. Wait for it to end or force-clear the active carry.", 409)`).
      - **When `opts?.force === true` (kick-before-clear, fail-closed):**
        - Require `config.SRS_API_URL` to be configured; if unset, leave `carried_on_broadcast = true` and `featured_live_creator_id` untouched and return HTTP `502` (`new AppError("SRS_KICK_FAILED", "Cannot force-clear active carry because SRS_API_URL is not configured.", 502)`).
        - For each conflicting open carried session, call `DELETE ${config.SRS_API_URL}/api/v1/clients/${carriedSession.srsClientId}` (5s timeout). Accept `2xx` or `404` (client already absent in SRS) as confirmed disconnected.
        - If ANY kick fails (network error, timeout, or non-2xx/404 status), **DO NOT** clear `carried_on_broadcast` or update `featured_live_creator_id`: keep the lock intact and return HTTP `502` (`new AppError("SRS_KICK_FAILED", "Failed to disconnect active carried stream from SRS; carry remains locked so you can retry.", 502)`).
        - Only once every conflicting carried publisher is confirmed disconnected from SRS, run `db.transaction(async (tx) => ...)` locking the active broadcast channel row `.for("update")`: re-verify that no *newly arrived* un-kicked carried session appeared in the meantime (returning `409` if one did), clear `carriedOnBroadcast = false` on the confirmed-kicked session IDs, and update `channels.featuredLiveCreatorId = creatorId` + `updatedAt = new Date()`.
    - When no conflicting carried session exists, run `db.transaction` locking the active broadcast channel row `.for("update")`, re-check for any concurrent open carried session (returning `409` if one raced in), update `channels.featuredLiveCreatorId = creatorId` + `updatedAt = new Date()`, and return the refreshed `BroadcastFeaturedLiveCreatorResponse`.
    - Selecting an already-live *unfeatured* creator from `"None"` succeeds immediately and keeps `isFeaturedCreatorLive = false` (`carriedOnBroadcast = false`), so the admin can change or undo it freely and the UI never falsely claims they are live on `S/NC TV`.

### 4. Admin Broadcast Featured-Creator API & `/admin/playout` Selector (A3)

- Shared Zod schemas in `packages/shared/src/streaming.ts` (re-exported from `packages/shared/src/index.ts`):
  - `UpdateFeaturedLiveCreatorSchema`: `z.object({ creatorId: z.string().min(1).nullable(), force: z.boolean().optional() })`.
  - `FeaturedLiveCreatorOptionSchema`: `z.object({ id: z.string(), displayName: z.string(), handle: z.string().nullable() })`.
  - `BroadcastFeaturedLiveCreatorResponseSchema`: `z.object({ featuredLiveCreatorId: z.string().nullable(), isFeaturedCreatorLive: z.boolean(), carriedCreator: FeaturedLiveCreatorOptionSchema.nullable(), creators: z.array(FeaturedLiveCreatorOptionSchema) })`.
- Service functions in `apps/api/src/services/broadcast-carry.ts` (with leading JSDoc contracts):
  - `getBroadcastFeaturedLiveCreator()`, `setBroadcastFeaturedLiveCreator(creatorId, opts?)`, `clearFeaturedLiveCreator(creatorId)`, `reconcileActiveCarriedSessions()`.
- Admin routes on `apps/api/src/routes/playout.routes.ts` (mounted at `/api/playout`, keeping `playout-channels.routes.ts` under the 600-line ceiling):
  - `GET /broadcast/featured-live-creator` (`requireAuth`, `requireRole("admin")`, `describeRoute`).
  - `PATCH /broadcast/featured-live-creator` (`requireAuth`, `requireRole("admin")`, `validator("json", UpdateFeaturedLiveCreatorSchema)`, `describeRoute` documenting `409` and `502`).
- Web client helpers in `apps/web/src/lib/playout-channels.ts`:
  - `fetchBroadcastFeaturedLiveCreator()` (`GET`) and `updateBroadcastFeaturedLiveCreator(creatorId, opts?)` (`PATCH`).
- Admin UI in `apps/web/src/routes/admin/playout.tsx` (`<BroadcastStatus>`):
  - Load `GET /api/playout/broadcast/featured-live-creator` in the `/admin/playout` loader alongside `/api/streaming/status` (fail-soft to `null`), and refresh every 15s while mounted so `isFeaturedCreatorLive` / `carriedCreator` update without a page reload.
  - Derive the `S/NC TV` live-creator display name from `carriedCreator?.displayName` (falling back to the matching `featuredLiveCreatorId` creator, never picking an arbitrary unrelated `live-ingest` channel).
  - Render an accessible labeled `<select>` inside `<BroadcastStatus>`:
    - Label: `Featured live creator (S/NC TV carry)`
    - Default `<option value="">None (own channel only)</option>`
    - One `<option>` per active creator (`Display Name (@handle)` or `Display Name`).
    - Disabled while saving OR when `isFeaturedCreatorLive` is true.
    - When `isFeaturedCreatorLive` is true, display helper copy (*"Carry selection is locked while {carriedCreator.displayName} is live on S/NC TV."*) plus a secondary `"Force clear carry"` button (with `<ConfirmDialog>` confirmation) calling `updateBroadcastFeaturedLiveCreator(null, { force: true })` (if SRS kick returns `502`, surface the error toast and keep the lock intact so the admin can retry).
    - When unlocked, display helper copy: *"Selected creator's live stream is carried onto S/NC TV on their next connection. Unselected creators stream to their own channel only."*
    - Style strictly with semantic tokens in `apps/web/src/routes/admin/playout.module.css`.

### 5. Creator Profile `"Live Now"` Banner (A4)

- In `apps/web/src/routes/creators/$creatorId/index.tsx`:
  - Maintain `liveChannel` state (`Channel | null`), resetting `setLiveChannel(null)` immediately whenever `creatorId` changes so navigating between creator profiles never leaks a stale banner.
  - Fetch `apiGet<ChannelListResponse>("/api/streaming/status")` on mount and every 30s while mounted (cleaned up on unmount / `creatorId` change; fail-soft on error/503).
  - Match: `status.channels.find((ch) => ch.ownership === "creator" && ch.creator?.id === creatorId && ch.liveState === "live-creator" && ch.hlsUrl !== null) ?? null`.
  - When `liveChannel !== null`, render `<section className={styles.liveBanner} aria-label="Live stream status">` directly beneath `<CreatorHeader />` and above the Content section:
    - Live indicator dot + `"Live Now"` badge + `"{creator.displayName} is streaming live"` + viewer count when `viewerCount > 0`.
    - Primary CTA `<Link to="/live" search={{ channel: liveChannel.id }} className={styles.liveBannerCta}>Watch live</Link>`.
  - Style in `apps/web/src/routes/creators/creator-detail.module.css` strictly using semantic tokens (zero raw colors, `color-leaks.test.ts` green).

### 6. Creator Manage Nav Cleanup, E2E Spec Updates & Standing Docs (A5)

- `apps/web/src/routes/creators/$creatorId/manage.tsx`:
  - Remove `{ to: "/programming", label: "Programming", creatorPermission: "manageStreaming" }` from `MANAGE_ITEMS` and update the adjacent comment.
  - Keep `apps/web/src/routes/creators/$creatorId/manage/programming.tsx`, `<EditorialSurface>`, `creator-playout.routes.ts`, and `/admin/playout` intact.
- Update **both** E2E specs that previously clicked the removed `Programming` nav link:
  1. `apps/e2e/tests/creator-programming-provisioning.spec.ts:135-137`: navigate directly via `await page.goto("/creators/sam-okafor/manage/programming")`.
  2. `apps/e2e/tests/creator-programming.spec.ts:87-99`: rewrite `"Programming nav link reaches the provisioned surface"` to first assert that the `"Streaming"` link IS visible in `contextNav(page, testInfo, "Maya Chen")`, then assert `"Programming"` is NOT in `contextNav`, and then verify direct navigation to `/creators/maya-chen/manage/programming` still renders the provisioned surface.
- `docs/streaming.md` and `docs/creators.md`:
  - Update `docs/streaming.md` in current-state prose (no `.work/` IDs): curated station channels at `/admin/playout`, creator channels with per-creator OBS stream name (`creator-<creatorId>?key=<key>`) streaming to own HLS + own simulcasts + `"Live Now"` banner on `/creators/:handle`, opt-in `S/NC TV` carry via `featured_live_creator_id` (`None` by default, locked while carried with SRS stale-session auto-reconciliation and fail-closed admin force-clear), and 3-state `/live` airing (`live-creator`, `scheduled-playout`, `offline`) + `2s` GOP / `30s` HLS window.
  - Update `docs/creators.md` ("Creator Programming Routes") to reflect that Creator Manage exposes the `Streaming` tab for live broadcasts while creator editorial routes remain provisioned at `/manage/programming` for future creator-channel scheduling.

### 7. Verification Plan (A6)

- **Unit tests:**
  - `apps/api/tests/services/streaming-callbacks.test.ts`: update existing `handleSrsOnForward` expectations (keeping no-URL-or-key logging assertions) and cover `featuredLiveCreatorId === null`, mismatched creator, matching creator (stamps `carriedOnBroadcast = true`), and blocked carry when another open carried session exists.
  - `apps/api/tests/routes/streaming.routes.test.ts`: update lines ~700–775 for opt-in broadcast carry.
  - `apps/api/tests/services/channels.test.ts`: update mock ordering for `activateLiveChannel` legacy reclaim (both update and fallback-insert paths) and `deactivateLiveChannel` stream-name reset + `streamSessionId: null`.
  - `apps/api/tests/services/stream-lifecycle.test.ts`: verify `creator-<id>?key=...` and `ensureLiveChannelWithChat` returning `{ channelId }`.
  - `apps/api/tests/services/creator-lifecycle.test.ts`: extend mock db with `update` chain and verify `archiveCreator` clears `featuredLiveCreatorId` even with zero content rows.
  - `apps/api/tests/routes/playout.routes.test.ts` & `apps/api/tests/services/broadcast-carry.test.ts`: happy-path, `401`/`403` auth failure, `404`/`400` creator validation, `409` live carried session guard, 15s startup grace window on stale-session reconciliation, stale-session auto-close when SRS confirms dead, `force: true` confirmed kick/clear (`200`), AND `force: true` kick failure / unset `SRS_API_URL` (`502 SRS_KICK_FAILED`, preserving `carried_on_broadcast = true` and `featured_live_creator_id` lock for retry).
  - `apps/web/tests/unit/routes/creators/manage/manage.test.tsx`: `"Streaming"` visible per permission matrix; `"Programming"` hidden from nav.
  - `apps/web/tests/unit/routes/creators/manage/streaming.test.tsx`: update OBS stream key expectations to `creator-${creatorId}?key=${RAW_KEY}`.
  - `apps/web/tests/unit/routes/creators/creator-detail.test.tsx`: `"Live Now"` banner renders with `/live?channel=<id>` CTA when creator is `live-creator`, resets on `creatorId` change, and stays hidden when offline/`scheduled-playout`/API error.
  - `apps/web/tests/unit/routes/admin/playout.test.tsx`: Broadcast selector renders `"None (own channel only)"` + active creators, locks + offers force-clear while `isFeaturedCreatorLive`, surfaces error and preserves lock on `502` kick failure, derives live creator name from `carriedCreator`, and persists via `PATCH`.
  - `apps/web/tests/unit/styles/color-leaks.test.ts`: zero raw color leaks.
- **Real-Postgres integration tests (`apps/api/tests/integration/streaming/opt-in-broadcast-carry.test.ts`):**
  - Multi-creator `on_publish` + `on_forward` with deterministic `creator-<id>` stream names (simultaneous publish with no unique-index violation, plus legacy `livestream` sequential reclaim after `on_unpublish`).
  - Default `featured_live_creator_id IS NULL` excludes `LIQUIDSOAP_RTMP_URL` while returning creator simulcasts.
  - Admin `PATCH` selects Creator A → `on_forward` stamps `carried_on_broadcast = true` and includes `LIQUIDSOAP_RTMP_URL` for Creator A, excludes it for Creator B.
  - Selecting an already-live *unfeatured* creator leaves `isFeaturedCreatorLive = false` and remains freely editable.
  - Switching or clearing while Creator A has an open `carried_on_broadcast = true` session returns `409 Conflict`.
  - Missed-`on_unpublish` reconciliation against SRS (session >15s old, mocked dead in SRS) auto-closes the stale session and allows the switch; fresh session (<15s old) is NOT prematurely closed.
  - `force: true` when SRS `DELETE /api/v1/clients/{cid}` fails (500/timeout) returns `502 SRS_KICK_FAILED` and preserves `carried_on_broadcast = true` + `featured_live_creator_id` in Postgres; retrying `force: true` once SRS returns `200`/`404` clears carry and updates `featured_live_creator_id`.
  - Deactivating/archiving Creator A while carried clears `featured_live_creator_id`, yet attempting to select + forward Creator B while Creator A's carried session is still open is blocked until A's session ends or is force-cleared.
  - Non-admin returns `403`, unauthenticated returns `401`.
- **Targeted Playwright E2E check:** run both `tests/creator-programming-provisioning.spec.ts` and `tests/creator-programming.spec.ts` against the live dev stack to prove both pass cleanly after hiding the `Programming` nav link.
- **NextUp Checks:** `validate-migrations.sh`, `tests` (typecheck + all 6 unit suites), `platform-lint`, `doc-links`, `integration`.
