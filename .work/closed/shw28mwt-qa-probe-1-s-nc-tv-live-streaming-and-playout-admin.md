---
id: "shw28mwt-qa-probe-1-s-nc-tv-live-streaming-and-playout-admin"
title: "QA Probe 1: S/NC TV, live streaming, and playout admin"
created: "2026-12-20T03:03:46Z"
updated: "2026-12-20T03:41:17Z"
workflow: "qa"
stories: ["docs/user-stories.md"]
stage: "done"
parent: "80vmy3sx-full-application-exploratory-qa-sweep-for-release-0-5-0"
kind: "probe"
---
# QA Probe 1: S/NC TV, live streaming, and playout admin

## Charter

### Persona & perspective
Cold outsider evaluating live streaming, 24/7 S/NC TV playout, and broadcast editorial controls (`docs/user-stories.md`: `US-06`, `US-21`, `US-27`, `US-28`, and `US-02` live-banner behavior) as:
1. A public viewer watching `/live` on desktop (`1440×900`) and mobile (`390×844`) in light and dark themes.
2. A creator team member (`maya@snc.demo` / `password123`) configuring streaming & simulcasts on `/creators/maya-chen/manage/streaming`.
3. A platform admin / broadcast editor (`admin@snc.demo` / `password123`) operating `/admin/playout` and `/admin/simulcast`.

### Isolated target & external evidence directory
- **Target:** `http://localhost:3082`
- **External evidence directory:** `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1` (`scripts/`, `logs/`, `screenshots/`)
- **Product checkout (strictly read-only):** `/home/agent/projects/snc-platform`

### Journeys in scope
1. **Public `/live` viewing (`US-06`):** Load `/live` in desktop & mobile, light & dark. Verify honest airing badge/state (`scheduled-playout` vs `live` vs `offline`), channel switching (`S/NC TV` ↔ `S/NC Classics`), playback stability (video element mounts, currentTime advances over ~10–15s without reload flashes or error banners), chat panel state on scheduled playout, and clean URL deep-link `/live?channel=<id>`.
2. **Creator streaming & simulcast management (`US-21`):** Log in as `maya@snc.demo`, open `/creators/maya-chen/manage/streaming`. Verify separated RTMP Server URL and masked OBS stream key (`creator-<id>?key=...`), reveal/copy controls, and simulcast destination CRUD + invalid/internal URL rejection (e.g. `rtmp://127.0.0.1/live/bad` rejected with actionable error); clean up any created test destination afterward. Also verify Creator Manage nav does NOT show the unused `Programming` tab.
3. **Admin playout & opt-in S/NC TV carry (`US-27`):** Log in as `admin@snc.demo`, open `/admin/playout`. Switch between curated channels (`S/NC TV`, `S/NC Classics`), inspect Now Playing / Queue / Content Pool (check for header count mismatches, queue/timer flicker, keyboard Escape/focus on pickers), test selecting a featured live carry creator and reverting back to `"None (own channel only)"` + reload persistence.
4. **Admin platform simulcast (`US-28`):** Open `/admin/simulcast` as `admin@snc.demo`. Inspect listing, validation on invalid destination URL, create + delete round-trip (clean up afterward).

### Explicit bounds
- Hermetic only: do NOT push to external Twitch/YouTube or trigger real external OBS streams; route live RTMP ingest / Twitch / YouTube delivery to `### Needs prerequisites`.
- Non-destructive: restore `S/NC TV` featured live carry back to `None`, delete any test simulcast destinations created, and do NOT modify `jordan-ellis` (must remain unprovisioned).
- Preserve Phase 1 (black-box outsider discovery + visual inspection of captured PNGs) BEFORE Phase 2 (oracle comparison against existing tests). Do NOT modify any files in `/home/agent/projects/snc-platform`.

## Findings

### Blockers

1. **`GET /api/playout/channels/:channelId/content` returns HTTP `500 INTERNAL_ERROR` for any channel with played pool items, breaking `/admin/playout` Content Pool and `+ Add to Queue` (`US-27`)**
   - **Preconditions:** Signed in as `admin@snc.demo` (`password123`) on `http://localhost:3082`; curated playout channel `S/NC Classics` (`02e8fa83-67fd-4b41-99ae-1e15a1c6acc3`) has 3 seeded pool items that have been played by Liquidsoap.
   - **Actions:** Open `/admin/playout` on desktop (`1440×900`, light/dark) and mobile (`390×844`, light/dark), inspect **Content Pool**, and click **`+ Add to Queue`**; replay from a fresh browser context capturing `/api/playout/*` responses.
   - **Expected:** Content Pool lists the 3 assigned items matching the header count, `+ Add to Queue` offers those pool items for queueing, and any API failure surfaces a visible error alert rather than a misleading empty state.
   - **Observed:** `GET /api/playout/channels/02e8fa83-67fd-4b41-99ae-1e15a1c6acc3/content` fails on every load with HTTP `500` (`{"error":{"code":"INTERNAL_ERROR","message":"Internal server error"}}`). By contrast, `GET /api/playout/channels/895e30b6-0a84-4f01-816a-4cee881c1a31/content` (`S/NC TV`, empty pool) returns `200 {"items":[]}`. The UI shows no error banner; instead it displays a contradictory header **`Content Pool (3 items)`** directly above **`No content in pool. Add content using the buttons above.`**, and **`+ Add to Queue`** displays **`No items in pool. Add content or playout items to the pool, then queue them here.`** — making content-pool curation and queueing completely unusable on active channels.
   - **Evidence:**
     - Logs: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j3-j4-admin.json`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j5-replays-and-roles.json`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j5b-maya-role-check.json`
     - Screenshots: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j3-playout-desktop-light.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j3-playout-desktop-dark.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j3-playout-picker--add-to-queue.png`

2. **Unknown `?channel=<id>` deep-link on `/live` renders a blank void with no error/fallback while the dropdown misleads the user (`US-06`)**
   - **Preconditions:** Public (unauthenticated) desktop session (`1440×900`, light theme).
   - **Actions:** Navigate directly to `http://localhost:3082/live?channel=nonexistent-qa-channel-999` (replayed from a fresh context).
   - **Expected:** Either fall back cleanly to the default channel (`S/NC TV`) or show a clear "Channel not found" state with a working recovery action, and keep the URL/dropdown in sync when selecting a valid channel.
   - **Observed:** The page renders a blank empty void with zero `<video>` element, no status badge, no Now Playing, no chat state, and no error/not-found message, while the `<select>` visually displays option 0 (`S/NC TV — Scheduled (...)`). Because `selectedIndex` is already `0`, a human trying to click `S/NC TV` in the native dropdown cannot trigger `change` without first choosing another channel; even after choosing a valid channel, the URL remains stuck on `?channel=nonexistent-qa-channel-999`.
   - **Evidence:**
     - Logs: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j1-live.json`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j1b-live-interactions.json`
     - Screenshot: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j1-live-unknown-channel.png`

### Usability

1. **Desktop `/live` reserves a blank 340 px right-hand chat rail during scheduled playout, clips the footer, and leaves Theater mode off-center (`US-06`)**
   - **Preconditions:** Public desktop session (`1440×900`, light and dark themes) watching `/live` while channels are in `scheduled-playout`.
   - **Actions:** Load `/live`, inspect layout geometry and footer visibility, and toggle Theater mode (top-right expand button / `t`).
   - **Expected:** Either the scheduled chat card portals into the right rail or the right rail collapses so the player uses available width, Theater mode expands the video cleanly across the viewport without overlay misalignment, and the footer is not clipped.
   - **Observed:** `_chatPortal_w0ist_28` reserves a 340×836 px empty column on the right (`childCount: 0`) while the `CHAT — Chat opens when S/NC TV is live.` card renders stacked *below* the player in `_outletColumn_w0ist_20`. `<main>` has `overflow: hidden; height: 836px`, clipping the `<footer>` (`top: 892.89px`) below the fold even in full-page screenshots. Enabling Theater mode keeps the 340 px empty right rail intact and renders the floating `S/NC TV · 1 viewer` header bar starting at `x=0` bleeding left of the video edge (`x=32`). Additionally, `/live` renders no `<h1>` heading when channels are present (`headings: []` across desktop and mobile).
   - **Evidence:**
     - Logs: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j1-live.json`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j1b-live-interactions.json`
     - Screenshots: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j1-live-desktop-light.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j1-live-desktop-dark.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j1b-live-theater-mode.png`

2. **Vidstack player controls display a bright red `LIVE` badge during `SCHEDULED` playout (`US-06`)**
   - **Preconditions:** Public desktop session (`1440×900`, light theme) on `/live` while `S/NC TV` is in `scheduled-playout`.
   - **Actions:** Hover over the video player to reveal controls.
   - **Expected:** Player controls align with the honest 3-state airing contract (`SCHEDULED`, not `LIVE`) so viewers are not told a 24/7 loop is a live creator broadcast.
   - **Observed:** Directly above the teal `SCHEDULED` pill, the Vidstack control bar renders a bright red **`LIVE`** badge next to `• S/NC TV`.
   - **Evidence:**
     - Log: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j1b-live-interactions.json`
     - Screenshot: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j1b-live-player-controls-hover.png`

3. **`Connect Twitch` and `Connect YouTube` fail silently when OAuth is unconfigured (`US-21`)**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/streaming` in an environment without Twitch/YouTube OAuth credentials configured.
   - **Actions:** Click **`Connect Twitch`** and **`Connect YouTube`** (replayed from a fresh session).
   - **Expected:** Either disable/hide unconfigured OAuth connectors or display an actionable inline error/toast explaining that Twitch/YouTube OAuth is not configured and to add a destination manually below.
   - **Observed:** `POST /api/streaming/connect/twitch/start` returns `503` (`{"error":{"code":"TWITCH_NOT_CONFIGURED","message":"Twitch is not configured"}}`), and the UI catches and swallows the error silently with zero visible toast, alert, or status change (`textChangedAfterTwitch: false`, `textChangedAfterYoutube: false`).
   - **Evidence:**
     - Logs: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j2c-simulcast-crud-clean.json`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j5-replays-and-roles.json`
     - Screenshot: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j5-connect-twitch-503.png`

4. **Internal/SSRF simulcast URL rejection shows an unactionable `"Request validation failed"` message on both creator and admin simulcast pages (`US-21`, `US-28`)**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/streaming` and as `admin@snc.demo` on `/admin/simulcast`.
   - **Actions:** Open **Add Destination**, choose Platform `Custom`, enter `rtmp://127.0.0.1/live/bad` (or `rtmp://localhost/live/bad` or `rtmp://169.254.169.254/live/bad`), fill Label and Stream Key, and click **Save**.
   - **Expected:** The URL is rejected (HTTP `400`) with an actionable user-facing message explaining which field failed and why (e.g., private/loopback/internal RTMP hosts are not allowed).
   - **Observed:** The API correctly rejects all three with HTTP `400`, but returns `{"error":{"code":"VALIDATION_ERROR","message":"Request validation failed","details":[{"path":["rtmpUrl"],"message":"Invalid value"},{"path":["rtmpUrl"],"message":"Invalid value"}]}}`, and the UI displays only the generic banner **`Request validation failed`** without naming the field or reason.
   - **Evidence:**
     - Logs: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j2b-creator-streaming-crud.json`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j3-j4-admin.json`
     - Screenshots: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j2b-simulcast-ssrf-rejected.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j4-admin-simulcast-ssrf-rejected.png`

5. **Queue rows on `/admin/playout` display raw 6-digit monotonic DB positions that collide directly into track titles (`US-27`)**
   - **Preconditions:** Signed in as `admin@snc.demo` on `/admin/playout` (`1440×900` and `390×844`, light and dark themes).
   - **Actions:** Inspect the **Queue** list.
   - **Expected:** Upcoming queue rows display clean 1-based ordinal positions (`1`, `2`, ...) with spacing separating position and track title.
   - **Observed:** Queue rows render raw monotonic DB `position` values (`610071`, `610072`, ...) in a fixed narrow slot so the digits physically collide with the title text (`610071Live at The Basement — Full Set`, `610076Studio Tour...` on mobile).
   - **Evidence:**
     - Logs: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j3-j4-admin.json`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j5-replays-and-roles.json`
     - Screenshots: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j3-playout-desktop-light.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j3-playout-mobile-light.png`

6. **Keyboard focus and `Escape` handling missing on `+ New Channel` and `+ Create New` inline forms on `/admin/playout` (`US-27`)**
   - **Preconditions:** Signed in as `admin@snc.demo` on `/admin/playout` (`1440×900`).
   - **Actions:** Focus and activate **`+ New Channel`** and **`+ Create New`**, then press `Escape`.
   - **Expected:** Opening an inline creation form moves focus to its first field and pressing `Escape` dismisses it and returns focus to the trigger (matching `+ Add to Queue` and `+ Add Content`, which do support `Escape` + focus return).
   - **Observed:** Neither `+ New Channel` nor `+ Create New` moves focus into the opened form (focus remains on the trigger button), and pressing `Escape` does not close either form (`stillHasCancel: true`).
   - **Evidence:**
     - Logs: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j3-j4-admin.json`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j5-replays-and-roles.json`
     - Screenshots: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j3-playout-picker--new-channel.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j5-playout-create-new-picker.png`

7. **Mobile card layout on `/admin/simulcast` hides `RTMP URL` and renders an oversized subtitle; Creator Manage sidebar sets `aria-current="page"` on three links simultaneously (`US-28`, `US-14`)**
   - **Preconditions:** `/admin/simulcast` on `390×844` (light & dark) and `1440×900`; `/creators/maya-chen/manage/streaming` on `1440×900`.
   - **Actions:** Inspect `/admin/simulcast` across desktop/mobile and inspect sidebar link `aria-current` attributes on `/creators/maya-chen/manage/streaming`.
   - **Expected:** Mobile simulcast destination cards show the RTMP URL alongside Label/Status, the page subtitle uses body/lead typography rather than heading scale, and only the active route link (`Streaming`) carries `aria-current="page"`.
   - **Observed:** On mobile (`390×844`), `/admin/simulcast` cards display only Platform, Label, Stream Key, and Status — omitting the RTMP URL completely — and the subtitle `"Manage external RTMP destinations for S/NC TV simulcasting."` renders at ~24 px heading scale (wrapping to 4 lines on mobile). On `/creators/maya-chen/manage/streaming`, three sidebar links simultaneously carry `aria-current="page"` (`← View public page`, `Overview`, and `Streaming`).
   - **Evidence:**
     - Logs: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j2-creator-streaming.json`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j3-j4-admin.json`
     - Screenshots: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j4-admin-simulcast-mobile-light.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j4-admin-simulcast-mobile-dark.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j4-admin-simulcast-desktop-light.png`

### Copy

1. **Literal `\u2026` escape sequence rendered in Active and Revoked Stream Keys (`US-21`)**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/streaming` with at least one active or revoked stream key.
   - **Actions:** Create a stream key (`QA Probe Temp Key`), inspect the **Active Keys** list, revoke it, and inspect the **Revoked Keys** list.
   - **Expected:** Key prefix renders with a typographic ellipsis (`sk_35a0a04e…`).
   - **Observed:** Both active and revoked key rows render literal backslash-escape text **`sk_35a0a04e\u2026`**.
   - **Evidence:**
     - Log: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j2b-creator-streaming-crud.json`
     - Screenshots: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j2b-stream-key-created.png`, `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j2b-stream-key-after-reload.png`

2. **Directly contradictory simulcast timing copy on `/creators/:id/manage/streaming` (`US-21`)**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/streaming`.
   - **Actions:** Read the **Simulcast Destinations** section.
   - **Expected:** Consistent explanation of when creator simulcast changes take effect.
   - **Observed:** The intro paragraph states **`Changes apply the next time you start streaming.`**, while a helper note two lines below states **`Changes to active destinations take effect immediately on the live stream.`** — directly contradicting each other on the same screen.
   - **Evidence:**
     - Log: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j2-creator-streaming.json`
     - Screenshot: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j2-creator-streaming-desktop-light.png`

3. **Status label inconsistency on `/admin/playout` (`● Live` vs `On Air` vs `SCHEDULED`) (`US-27`)**
   - **Preconditions:** Signed in as `admin@snc.demo` on `/admin/playout` while both channels run 24/7 scheduled playout (no creator live stream).
   - **Actions:** Compare the status badges on `/admin/playout` (`S/NC TV` top card and `S/NC Classics` tab panel) with `/live`.
   - **Expected:** Terminology distinguishes scheduled playout from live creator streams consistently.
   - **Observed:** `/live` labels `S/NC Classics` as `SCHEDULED`, `/admin/playout` labels `S/NC TV` as `On Air`, and `/admin/playout` labels `S/NC Classics` as **`● Live`** (green dot) while running scheduled playout. Also on `/admin/playout`, the top `S/NC TV` card's `Now Playing` text remained static over a 10 s sample window while the `S/NC Classics` panel below updated across two track transitions.
   - **Evidence:**
     - Log: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/logs/j3-j4-admin.json`
     - Screenshot: `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe1/screenshots/j3-playout-desktop-light.png`

### Needs prerequisites

1. **Live RTMP ingest (OBS/FFmpeg push), creator-takeover transition on `S/NC TV`, `"Live Now"` creator profile banner (`US-02`), live chat during creator broadcast (`US-06`), live-carry lock & force-clear confirmation (`US-27`), and external Twitch/YouTube OAuth & simulcast forwarding (`US-21`, `US-28`)**
   - **Reason:** Hermetic probe bounds exclude external Twitch/YouTube OAuth credentials, live RTMP encoder ingest, and third-party RTMP forwarding. Uncarried vs. carried live creator ingest, live-carry lock / 502-kick failure UX, live chat messaging, and real `"Live Now"` banner display on `/creators/:handle` require an active RTMP publisher or external vendor sandbox / operator-at-station verification.

### Story candidates

1. **Non-admin RBAC probe on `/admin/playout` and `/admin/simulcast`:** In this demo seed database, `maya@snc.demo` carries `roles: ["admin", "stakeholder"]` (verified via `/api/me`), so Maya legitimately accessed `/admin/playout` and `/admin/simulcast`. Unauthenticated redirects to `/login?returnTo=...` were verified clean; testing a non-admin signed-in fan/creator account against `/admin/playout` and `/admin/simulcast` belongs in Probe 3.
2. **`S/NC TV` broadcast fallback queue curation surface:** On `/admin/playout`, `S/NC TV` appears only as a status + carry-selector card while only `S/NC Classics` appears in the channel tab bar (`role: "playout"` vs `role: "broadcast"`). If broadcast editors expect to curate `S/NC TV`'s own fallback scheduled playlist from `/admin/playout`, clarify whether `S/NC TV` intentionally mirrors/draws from a playout channel or needs its own editable tab.

### Test gaps

| Area / Defect | Expected | Observed | Tested (Oracle & Coverage Gap) |
| --- | --- | --- | --- |
| **Playout content pool `GET /api/playout/channels/:channelId/content` (`US-27`)** | Returns `200` with pool items including played items (`last_played_at IS NOT NULL`); UI surfaces errors if fetch fails | Returns `500 INTERNAL_ERROR` on `S/NC Classics` because `apps/api/src/services/playout/content-pool.ts:221` calls `row.lastPlayedAt?.toISOString()` on a string timestamp from raw `db.execute(sql...)` (unlike `createdAt` two lines below, which guards `instanceof Date`); UI swallows the error and renders `Content Pool (3 items)` + `"No content in pool"` | **Mocked boundary + absent integration & E2E coverage.** `apps/api/tests/routes/playout-channels.routes.test.ts` mocks `orchestrator.listContent`; `apps/api/tests/integration/playout/content-pool-search.test.ts` tests only `searchAvailableContent` (never `listContent`); `apps/web/tests/unit/routes/admin/playout.test.tsx` and `editorial-surface.test.tsx` mock `fetchChannelContent` with `lastPlayedAt: null` and never assert an error alert on initial pool fetch failure. Zero Playwright E2E specs exist for `/admin/playout`. |
| **Unknown `?channel=<id>` deep-link on `/live` (`US-06`)** | Falls back to default channel or renders a not-found state; URL stays in sync with selector | Renders a blank void with `selectedChannel === null` because `apps/web/src/routes/live.tsx:312` sets `selectedChannelId` from `channelFromUrl` without checking membership in `channels` | **Fixture omits invalid param.** `apps/web/tests/unit/routes/live.test.tsx:248` tests only a matching `?channel=url-channel`, never an unknown/stale channel ID. `apps/e2e/tests/live-streaming.spec.ts` never tests `?channel=` query params or channel switching. |
| **Desktop `/live` empty 340 px right rail, clipped footer, Theater mode, Vidstack `LIVE` badge & missing `<h1>` (`US-06`)** | Right rail collapses (or holds scheduled chat card) during scheduled playout; footer unclipped; Theater mode expands cleanly; no red `LIVE` badge on scheduled playout; page has `<h1>` | 340 px empty `_chatPortal` rail on desktop; footer clipped by `<main overflow: hidden>`; Theater mode leaves 340 px rail empty and bleeds top overlay to `x=0`; Vidstack receives `streamType: "live"` unconditionally (`live.tsx:328`) and shows a red `LIVE` badge; `headings: []` | **Mocks hide root layout & player.** `live.test.tsx` mocks `@vidstack/react`, mocks `useGlobalPlayer` (`chatPortalRef.current = null`), and never renders the root grid shell or checks `<h1>` when channels exist. `live-streaming.spec.ts` has no bounding-box/layout, Theater-toggle, player-control, or `currentTime`-advancement assertions. |
| **Literal `\u2026` in Active/Revoked stream keys (`US-21`)** | Renders `sk_…` ellipsis | Renders literal `sk_35a0a04e\u2026` (`apps/web/src/routes/creators/$creatorId/manage/streaming.tsx:343,371`) | **Oracle blind to prefix text.** `apps/web/tests/unit/routes/creators/manage/streaming.test.tsx:198` asserts only key name and heading, never checking rendered `<code>` prefix text. Zero E2E coverage for `/creators/:id/manage/streaming`. |
| **Silent `503` failure on `Connect Twitch` / `Connect YouTube` (`US-21`)** | Actionable UI feedback when `/api/streaming/connect/:platform/start` fails | `ConnectButton` (`streaming.tsx:95-97`) catches and discards errors with zero UI feedback | **Uncovered interaction.** `streaming.test.tsx` mocks `apiMutate` and never clicks `Connect Twitch` or `Connect YouTube`. |
| **Contradictory simulcast timing copy (`US-21`)** | Single consistent timing statement | Renders both `"Changes apply the next time you start streaming."` and `"Changes to active destinations take effect immediately on the live stream."` | **Assertion only checks positive match.** `streaming.test.tsx:332` asserts positive text without asserting absence of the conflicting `"take effect immediately"` copy from `SimulcastDestinationManager`. |
| **Unactionable `"Request validation failed"` on SSRF-blocked RTMP URLs (`US-21`, `US-28`)** | Actionable field/reason error for loopback/private RTMP URLs | API returns generic `"Request validation failed"` with duplicate `Invalid value` details; UI shows only `"Request validation failed"` | **Weak schema-refusal oracle + no E2E.** `apps/api/tests/integration/simulcast-destinations.test.ts:238` checks only `code === "VALIDATION_ERROR"` and `details[].path === "rtmpUrl"`, not human-readable messages; `simulcast-destination-manager.test.tsx` never tests server `400` validation errors. Zero E2E specs exist for `/admin/simulcast` or `/creators/:id/manage/streaming`. |
| **Queue position collision (`610071Title`) & missing `Escape` on `+ New Channel` / `+ Create New` (`US-27`)** | Readable ordinal queue positions with spacing; `Escape` + focus management on inline creation forms | 6-digit DB `position` collides into titles; `+ New Channel` and `+ Create New` ignore `Escape` and don't focus input | **Unrealistic single-digit fixture + partial picker matrix.** `playout.test.tsx:559` and `editorial-surface.test.tsx:78` hardcode `position: 0`/`1` in jsdom; `editorial-surface.test.tsx:419` tests `Escape` + focus restoration only for `+ Add to Queue` and `+ Add Content`. |

### Verified clean

1. **Public `/live` scheduled playback stability & channel switching (`US-06`):** Desktop `1440×900` (light & dark) and Mobile `390×844` (light & dark), unauthenticated. Single `<video>` element mounted (`1280×720`, `readyState: 4`, `error: null`) with continuous `currentTime` advance over 12 s on `S/NC TV` (`28.48 s → 40.53 s`) and 10.5 s on `S/NC Classics` (`28.28 s → 38.86 s`), smooth track transitions, zero reload flashes, zero app console errors, zero `pageerror`s, zero HTTP `>= 400` errors, honest `SCHEDULED` badge and scheduled chat placeholder, working valid `?channel=<id>` deep-links, and zero horizontal overflow.
2. **Public `/creators` & `/creators/maya-chen` live-banner posture (`US-02`, `US-14`):** Desktop `1440×900` light (unauthenticated and signed in as `maya@snc.demo`). No false `"Live Now"` banner while offline; `"Manage"` link present when signed in as Maya; zero `401`/`503` API errors.
3. **Creator Manage Streaming navigation, OBS credential separation/masking, and simulcast CRUD (`US-21`, `US-14`):** Desktop `1440×900` & Mobile `390×844` (light & dark) as `maya@snc.demo`. Unused `Programming` tab absent from desktop sidebar and mobile chip bar; separated Server URL and masked OBS stream key (`creator-<id>?key=...`) with reveal/hide/copy; one-time banner clears after reload; revocation persists; non-RTMP scheme rejected client-side and loopback/localhost/metadata SSRF URLs rejected server-side (`400`); full create → reload → activate → edit → delete round-trip persists cleanly; zero horizontal overflow.
4. **Admin Playout opt-in `S/NC TV` live carry persistence & picker Escape on `+ Add to Queue` / `+ Add Content` (`US-27`):** Desktop `1440×900` & Mobile `390×844` (light & dark) as `admin@snc.demo`, plus unauthenticated redirect to `/login?returnTo=%2Fadmin%2Fplayout`. Selecting Maya Chen persists across reload, keeps `/live` honestly `SCHEDULED`, and reverts cleanly to `None (own channel only)`. `+ Add to Queue` and `+ Add Content` focus filter inputs on open, dismiss on `Escape`, and restore focus to triggers. Zero horizontal overflow.
5. **Admin Platform Simulcast CRUD, dark/light contrast, and auth redirect (`US-28`):** Desktop `1440×900` & Mobile `390×844` (light & dark) as `admin@snc.demo`, plus unauthenticated redirect. Client-side non-RTMP rejection, server-side loopback block (`400`), full create → reload → delete round-trip verified clean; zero horizontal overflow.

## Triage

Every finding, test gap, prerequisite, and story candidate from Probe 1 (`shw28mwt`) is dispositioned below:

| Finding | Status | Disposition & Item |
| --- | --- | --- |
| Blocker #1 — `GET /api/playout/channels/:id/content` HTTP `500` on played pool items (`content-pool.ts:221`) + silent empty state | **Existing** (root cause isolated) | Enriched existing backlog item `esvbp66g` (*Playout admin UI — Content Pool header count vs empty list mismatch*) with exact root cause and test-gap requirements. |
| Blocker #2 — Unknown `/live?channel=<id>` blank void + dropdown/URL desync | **New** | Routed to backlog story `fjce28b3` (*Return clean 404 and fallback states instead of 500 on unknown `/content/*`, invalid `/invite/:token`, and unknown `/live?channel=`*). |
| Usability #1–#4 & #7 (simulcast mobile) + Copy #1–#2 — `/live` 340px empty rail/footer clip/Theater offset/red `LIVE` badge/`<h1>`, literal `\u2026` stream key, contradictory simulcast copy, silent OAuth `503`, generic SSRF validation banner, mobile `/admin/simulcast` RTMP URL + subtitle | **New** | Routed to backlog story `498g0581` (*Fix `/live` desktop layout and scheduled LIVE badge, stream-key escape, simulcast copy, and silent OAuth/SSRF errors*). |
| Usability #5–#6 + Copy #3 — `/admin/playout` 6-digit queue position collision, missing `Escape`/focus on `+ New Channel` / `+ Create New`, status label inconsistency (`● Live` vs `On Air` vs `SCHEDULED`) & static `S/NC TV` Now Playing | **New** | Routed to backlog story `yht4g9g1` (*Fix `/admin/playout` queue position overlap, Escape focus and status labels, and `/admin/creators` unstyled buttons and mobile table*). |
| Usability #7 (Creator Manage sidebar 3× `aria-current="page"`) | **New** | Clustered with Creator Manage a11y polish in `qsgnb6rp`. |
| Needs prerequisites — Live RTMP ingest, `"Live Now"` banner, live carry lock/force-clear, live Twitch/YouTube OAuth & forwarding | **Existing** | Already tracked in open operator verification items `0t1d965g`, `zm3830a5`, and `hjwwcanr`. |
| Story candidates — Non-admin RBAC on `/admin/playout` & `/admin/simulcast` | **Verified** | Verified clean by Probe 3 (`y7m784tn`) using non-admin `pat@snc.demo` (`403 Access denied`). `S/NC TV` fallback curation question surfaced to operator in sweep summary. |
| Test gaps | **Routed** | Folded directly into `esvbp66g`, `fjce28b3`, `498g0581`, and `yht4g9g1`. |
