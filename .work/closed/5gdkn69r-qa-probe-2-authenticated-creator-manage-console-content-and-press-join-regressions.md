---
id: "5gdkn69r-qa-probe-2-authenticated-creator-manage-console-content-and-press-join-regressions"
title: "QA Probe 2: Authenticated Creator Manage console, content, and Press/Join regressions"
created: "2026-12-20T03:03:49Z"
updated: "2026-12-20T03:41:27Z"
workflow: "qa"
stories: ["docs/user-stories.md"]
stage: "done"
parent: "80vmy3sx-full-application-exploratory-qa-sweep-for-release-0-5-0"
kind: "probe"
---
# QA Probe 2: Authenticated Creator Manage console, content, and Press/Join regressions

## Charter

### Persona & perspective
Cold outsider evaluating the authenticated creator workflow, content feed/detail, and post-sweep soft-launch regressions (`docs/user-stories.md`: `US-03`, `US-14` – `US-20`, `US-22`, plus regression verification of `US-02` `"Press Kit"` link, `US-04`, and `US-05` returning-follower state) as:
1. A public reader/fan browsing `/feed`, `/content/maya-chen/*`, `/creators/animalfuture`, and `/creators/animalfuture/press`.
2. A signed-in returning follower (`pat@snc.demo` / `password123`) revisiting `/join/animalfuture`.
3. An authenticated creator owner (`maya@snc.demo` / `password123`) operating `/creators/maya-chen/manage/*` across desktop (`1440×900`) and mobile (`390×844`), light and dark themes.

### Isolated target & external evidence directory
- **Target:** `http://localhost:3082` (Mailpit: `http://localhost:8025`)
- **External evidence directory:** `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2` (`scripts/`, `logs/`, `screenshots/`)
- **Product checkout (strictly read-only):** `/home/agent/projects/snc-platform`

### Journeys in scope
1. **Public content feed & detail (`US-03`):** Visit `/feed`, exercise type filters (All/Video/Audio/Written), open public audio/video/written posts (`/content/maya-chen/midnight-frequencies`, `studio-tour-2026`, `on-co-ops-and-creative-freedom`), check subscriber-only locked view (`synthesis-lab-episode-3`), and check unknown slug 404.
2. **Post-sweep soft-launch regressions (`US-02`, `US-04`, `US-05`):** Verify `/creators/animalfuture` now renders `"Press Kit"` link → `/creators/animalfuture/press` cleanly with zero 401/503 errors; verify `/creators/maya-chen` omits `"Press Kit"` when disabled; verify signed-in `pat@snc.demo` following Animal Future sees the already-following state on `/join/animalfuture` (and restores unfollow afterward).
3. **Creator Manage shell, Overview, Settings & Members (`US-14`, `US-15`):** Log in as `maya@snc.demo`. Verify `"Manage"` link on `/creators/maya-chen`, walk desktop sidebar and mobile chip bar (confirming no `Programming` tab), inspect Overview, Settings (save + restore bio/field), and Members (confirm last-owner demotion/removal protection).
4. **Content publishing & Library (`US-16`):** Inspect `/creators/maya-chen/manage/content` (including mobile layout check for title visibility!) and `/creators/maya-chen/manage/library`, test creating a draft written post + editing + deleting it cleanly.
5. **Photo Studio, Press Editor, Calendar/Bandsintown, Join Config & Projects (`US-17`, `US-18`, `US-19`, `US-20`, `US-22`):** Walk `/creators/maya-chen/manage/{photos,press,calendar,join,projects}` in desktop & mobile, light & dark. Exercise form controls, validation, draft save + discard on Press editor (restoring original state), Join page config read/preview, Calendar/Bandsintown UI validation (without hitting live Bandsintown API), and Creator Projects create/view/delete (clean up afterward).

### Explicit bounds
- Hermetic only: do NOT make live Bandsintown API calls or assume a live remote LXC photo-treatment worker; route live worker / Bandsintown API key tests to `### Needs prerequisites`.
- Non-destructive: restore any edits to `maya-chen` profile/press/content/projects and restore `pat` follow state; do NOT touch `jordan-ellis`.
- Preserve Phase 1 (black-box outsider discovery + visual inspection of captured PNGs) BEFORE Phase 2 (oracle comparison against existing tests). Do NOT modify any files in `/home/agent/projects/snc-platform`.

## Findings

### Blockers

1. **Creating a Written Post from Creator Manage Content fails with HTTP `400` and swallows the error silently (`US-16`).**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/content` (desktop `1440×900`, light theme).
   - **Actions:** Click `Create New` → select `Written Post`.
   - **Expected:** Opens a draft written-post editor (or creates an empty draft and navigates to `/creators/maya-chen/manage/content/:slug`), or surfaces an actionable error if creation fails.
   - **Observed:** Frontend immediately submits `POST /api/content` without a `body`, which the API rejects with HTTP `400 Bad Request`: `{"error":{"code":"VALIDATION_ERROR","message":"Body is required for written content"}}`. The UI displays no toast, alert, or error message and stays stuck on `/creators/maya-chen/manage/content`. Confirmed on fresh-state replay. Creators cannot create written posts through the UI.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/logs/script5-interactive-crud-and-replays.json` (`results.contentCrud`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/screenshots/64-manage-content-create-written-desktop-light.png`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/logs/script6-replays-and-cleanup.json`

2. **Opening any creator project detail crashes with HTTP `500 Something went wrong` (`US-22`).**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/projects` (desktop `1440×900` and mobile `390×844`).
   - **Actions:** Click `New Project`, create `"QA Probe 2 Temp Project"`, then click the newly created project link (`/creators/00000000-0000-4000-a000-000000000002/manage/projects/qa-probe-2-temp-project`), or visit `/creators/maya-chen/manage/projects/qa-probe-2-temp-project` directly.
   - **Expected:** Loads the creator project detail page with description, tasks/timeline, edit controls, and delete action.
   - **Observed:** Both URLs crash with HTTP `500` and render the `500 / Something went wrong` error boundary (`ApiServerError: Request validation failed`). The route loader passes the project slug to `GET /api/projects/:id`, which enforces UUID format and returns HTTP `400 VALIDATION_ERROR`. (Temporary project was cleaned up via `DELETE /api/projects/...` → `204`.)
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/logs/script5-interactive-crud-and-replays.json` (`results.projectsCrud`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/screenshots/67-manage-project-detail-desktop-light.png`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/screenshots/68-manage-project-detail-mobile-light.png`

3. **Unknown public content URLs return HTTP `500 Something went wrong` instead of a clean `404` (`US-03`).**
   - **Preconditions:** Unauthenticated visitor on desktop (`1440×900`, light/dark) and mobile (`390×844`, light).
   - **Actions:** Navigate directly to `/content/maya-chen/nonexistent-slug-qa-probe`, `/content/nonexistent-creator-xyz/nonexistent-slug`, and `/content/00000000-0000-0000-0000-000000000000`.
   - **Expected:** Clean `404` status and Not Found page (never `500`).
   - **Observed:** Every unknown slug/ID route responds with HTTP `500`, renders `500 / Something went wrong`, and logs `ApiServerError: Content not found` through `RouteErrorBoundary` on both `/content/$creatorSlug/$contentSlug` and `/content/$contentId`.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/logs/script5-interactive-crud-and-replays.json` (`results.unknownContentSlugsReplay`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/screenshots/09-content-404-desktop-light.png`

4. **Mobile Creator Manage Content table collapses every post title to `0px` width and overflows the viewport by `156px` (`US-16`).**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/content` at mobile viewport `390×844` (light and dark).
   - **Actions:** Open `/creators/maya-chen/manage/content` and inspect the `Published` table.
   - **Expected:** Post titles remain readable and tappable on mobile without horizontal overflow.
   - **Observed:** Every content title link collapses to `width: 0` (header reads `TitleType`), while `Access` and actions spill `156px` past the `390px` viewport (`scrollWidth: 546`).
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/logs/script5-interactive-crud-and-replays.json` (`results.mobileOverflowReplays.mobileContentMetrics`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/screenshots/35-manage-content-mobile-light.png`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/screenshots/36-manage-content-mobile-dark.png`

### Usability

1. **React hydration mismatch `pageerror` fires on every load/reload of `/creators/maya-chen/manage/join` (`US-20`).**
   - **Preconditions:** Signed in as `maya@snc.demo` on desktop (`1440×900`) or mobile (`390×844`).
   - **Actions:** Navigate to `/creators/maya-chen/manage/join` and reload.
   - **Expected:** Clean SSR-to-client hydration with zero console/page errors.
   - **Observed:** Every load throws `Uncaught Error: Hydration failed because the server rendered text didn't match the client` inside `<ManageJoinPage>` `<code className="_url_...">` (SSR renders `/join/maya-chen`, client renders `http://localhost:3082/join/maya-chen`).
   - **Evidence:** `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/logs/script5-interactive-crud-and-replays.json` (`results.joinConfig`)

2. **Renaming a content draft and saving leaves the browser on the stale slug URL — reloading crashes with HTTP `500` (`US-16`).**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/content`.
   - **Actions:** Click `Create New` → `Audio`, rename Title to `"QA Probe 2 Rename Check"`, click `Save`, then reload.
   - **Expected:** Browser URL updates to the regenerated slug (or reload resolves cleanly).
   - **Observed:** URL stays at `/creators/maya-chen/manage/content/untitled-audio`; reloading returns HTTP `500 Something went wrong`.
   - **Evidence:** `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/logs/script8-cleanup-and-rename-check.json`

3. **Locked subscriber-only post displays active `$4.99 / mo` `"Subscribe"` checkout CTA while `subscription` flag is OFF, failing silently with HTTP `503` for signed-in fans (`US-03` / `US-29`).**
   - **Preconditions:** `subscription` flag is OFF; signed in as `pat@snc.demo` on `/content/maya-chen/synthesis-lab-episode-3`.
   - **Actions:** Click `Subscribe`.
   - **Expected:** Respect `subscription` OFF posture (explain coming soon / hide checkout CTA) rather than firing a silent `503` checkout call.
   - **Observed:** `POST /api/subscriptions/checkout` returns HTTP `503` (`BILLING_NOT_CONFIGURED`) and UI swallows the error with zero feedback.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/logs/script6-replays-and-cleanup.json` (`results.patLockedCtaCheck`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/screenshots/69-locked-content-after-subscribe-click.png`

4. **Mobile Creator Manage Settings overflows horizontally by `98px` (`scrollWidth: 488` at `390px`) (`US-15`).**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/settings` at `390×844`.
   - **Actions:** Inspect the `Social Links` input row.
   - **Expected:** Controls stack/wrap within `390px`.
   - **Observed:** `Add` button extends to `right: 440px`, pushing `scrollWidth` to `488px`.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/screenshots/29-manage-settings-mobile-light.png`

5. **Press Editor desktop section tab bar clips `"Links & contact"` at `1440×900`, and unpublished press workspace shows misleading `"Complete"` badges plus enabled `"Unpublish"` / `"View live"` actions (`US-18`).**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/creators/maya-chen/manage/press` (unpublished empty press kit).
   - **Actions:** Inspect Press Editor header, status chips, and tab strip at `1440×900`.
   - **Expected:** All 6 tabs fit cleanly on `1440px` desktop; unpublished kits disable `"Unpublish"` / `"View live"` and do not mark empty sections `"Complete"`.
   - **Observed:** Tab strip (`901px` vs `1062px` scrollWidth) clips `"Links & contact"` to `"Links &"`; all 4 status chips render simultaneously; all 6 empty sections say `"Complete"`; `"Unpublish"` is enabled and `"View live ↗"` links to a `404`.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe2/screenshots/46-manage-press-desktop-light.png`

6. **Minor Manage layout & accessibility polish issues observed visually:**
   - **Content Edit desktop overlap (`1440×900`):** `Upload Audio` dropzone overlaps behind `DETAILS` sidebar (`70-manage-content-edit-audio-desktop-light.png`).
   - **Missing `<h1>` landmark on 5 Manage pages:** Overview, Content, Settings, Members, and Projects report `h1: null`.
   - **Mobile chip bar does not scroll active tab into view** on tabs past `Photo studio`.
   - **Desktop Manage sidebar empty double-border strip** below `Maya Chen` (`23-manage-overview-desktop-light.png`).
   - **Photo Studio `Surface tier` select truncates mid-word** (`42-manage-photos-desktop-light.png`).

### Copy

1. **Photo Studio leaks internal engineering/protocol terminology (`/creators/maya-chen/manage/photos`, `US-17`):** `"W3C DTCG band palette"`, `"No cutout mask cached yet — Stage 1..."`, `"fast-union (Apache-2.0 default)"`, `"served strictly as an attachment download, never rendered inline"`, `"Deterministic seed"` (`42-manage-photos-desktop-light.png`).
2. **Press Editor exposes internal design-system and gated-off federation vocabulary (`/creators/maya-chen/manage/press`, `US-18`):** `"This setting is not draft-isolated."`, `"Eligible federated creators..."`, `"Records voice"`, `"Entity images stay with the content they describe"`, `"No gallery delivery yet"` (`46-manage-press-desktop-light.png`).

### Needs prerequisites

1. **Photo Studio live treatment execution & cutout mask generation (`US-17`):** Requires live remote LXC photo-treatment worker.
2. **Bandsintown live artist connection, sync, and cooldown (`US-19`):** Requires valid Bandsintown artist API key and live external API access.
3. **Media Library resumable tusd upload & transcode progression (`US-16`):** Live file upload/transcode progression not exercised in this non-destructive probe.

### Test gaps

| Area / Defect | Expected | Observed | Tested (Existing Suite & Oracle Gap) |
| --- | --- | --- | --- |
| **Create Written Post (`US-16`)** | Creates draft or opens written editor. | `POST /api/content` without `body` → `400` swallowed silently. | `content-manage.spec.ts` never clicks `Create New`; `manage-content.test.tsx` tests only `Video` with mocked `createContent`. |
| **Creator Project Detail (`US-22`)** | Project link opens detail cleanly. | HTTP `500` because loader passes slug to UUID-only `GET /api/projects/:id`. | Zero E2E for `/manage/projects*`; unit tests mock loader and API separately, never checking the slug-vs-UUID contract. |
| **Unknown Content Slugs (`US-03`)** | HTTP `404` + Not Found page. | HTTP `500 Something went wrong`. | `content-detail.spec.ts` L40–49 uses `.or(getByText(/error/i))` which passes on the `500` screen's `"An unexpected error occurred"`, and never checks `response.status() === 404`. |
| **Mobile Content Manage Table (`US-16`)** | Readable titles, `0px` overflow. | Titles `width: 0`, `+156px` overflow. | Explicitly skipped in `content-manage.spec.ts`; omitted from `no-horizontal-scroll.spec.ts`. |
| **Join Config Hydration Mismatch (`US-20`)** | Clean SSR hydration, zero `pageerror`s. | `Uncaught Error: Hydration failed` on every load. | Zero E2E for `/manage/join`; unit test runs jsdom only (no SSR hydration). |
| **Content Draft Rename & Reload (`US-16`)** | URL updates to new slug or reload resolves. | Stale slug URL crashes `500` on reload. | Absent E2E edit/rename/reload lifecycle. |
| **Locked Content CTA when `subscription` OFF (`US-03`/`US-29`)** | No silent `503` checkout call. | Clicking `Subscribe` fires `POST /api/subscriptions/checkout` → `503` silently. | `feature-gates.spec.ts` checks `/pricing` only, not embedded locked-content CTAs. |
| **Mobile Manage Settings Overflow (`US-15`)** | `scrollWidth <= 390`. | `+98px` overflow on `Social Links` row. | `creator-manage.spec.ts` checks `Bio` visibility only; `/manage/*` omitted from `no-horizontal-scroll.spec.ts`. |
| **Press Editor UI (`US-18`)** | Desktop tabs fit; honest unpublished controls. | Clips `"Links & contact"` at `1440px`; misleading `"Complete"` / `"Unpublish"` / `"View live"`. | E2E mutates press via API; manage spec only checks tablist presence. |

### Verified clean

1. **Public content feed & valid public post details (`US-03`):** `/feed` (desktop & mobile, light & dark, 12 thumbnails loaded, All/Video/Audio/Written filters accurate, `0px` overflow) and `/content/maya-chen/{midnight-frequencies,studio-tour-2026,on-co-ops-and-creative-freedom}` verified HTTP `200`, readable, zero broken images, zero API errors.
2. **Post-sweep soft-launch regressions (`US-02`, `US-04`, `US-05`):** `/creators/animalfuture` shows `"Press Kit"` link → `/creators/animalfuture/press` (12/12 images, `/one-pager.pdf` & `/one-sheet.pdf` valid `%PDF-`, zero 401/503 errors); `/creators/maya-chen` omits `"Press Kit"` and `/press` returns `404`; signed-in `pat@snc.demo` sees returning-follower state on `/join/animalfuture` across desktop & mobile, light & dark, and restores unfollow cleanly.
3. **Creator Manage shell, Overview, Settings persistence & Members (`US-14`, `US-15`):** `"Manage"` visibility (shown for Maya, hidden for Pat), all 11 manage tabs without `Programming`, Overview clean, Settings bio save → reload → public sync → restore clean, Members clean with last-owner protection enforced.
4. **Media Library (`US-16`), Manage Content desktop filter + Audio draft delete (`US-16`), Press Editor draft save/discard (`US-18`), Calendar/Bandsintown validation (`US-19`), and Join Config persistence (`US-20`):** Verified clean across desktop & mobile (light & dark) aside from the specific items logged above.

## Triage

Every finding, test gap, prerequisite, and clean regression check from Probe 2 (`5gdkn69r`) is dispositioned below:

| Finding | Status | Disposition & Item |
| --- | --- | --- |
| Blocker #1 (Create Written Post `400` swallowed), Blocker #2 (Creator Project Detail slug-vs-UUID `500`), Usability #2 (Draft rename stale slug reload `500`) | **New** | Routed to backlog story `ye41bf7k` (*Fix Creator Manage Written Post creation 400, draft rename reload 500, and Project Detail slug-vs-UUID 500*). |
| Blocker #3 — Unknown `/content/:creatorSlug/:contentSlug` and `/content/:contentId` HTTP `500` instead of `404` + permissive `content-detail.spec.ts` oracle | **New** | Routed to backlog story `fjce28b3` (*Return clean 404 and fallback states instead of 500 on unknown `/content/*`, invalid `/invite/:token`, and unknown `/live?channel=`*). |
| Blocker #4 — Mobile Manage Content table collapses titles to `0px` + `+156px` overflow | **Existing** | Linked to existing backlog item `hrzcd1tf` (*Creator content-management list is not responsive at mobile — title link collapses to width:0*); not duplicated. |
| Usability #1 (`/manage/join` SSR hydration mismatch), #3 (locked post `subscription` OFF `503` CTA), #4 (mobile Manage Settings `+98px` overflow), #5 (Press Editor 1440px tab clip & unpublished controls), #6 (Content Edit dropzone overlap, missing `<h1>`s, mobile chip bar scroll, sidebar divider, Photo Studio select truncation), Copy #1–#2 (Photo Studio & Press Editor internal copy leaks) | **New** | Routed to backlog story `qsgnb6rp` (*Fix `/manage/join` hydration mismatch, locked-content subscription-OFF 503 CTA, mobile Settings overflow, Press Editor clip, and Manage/Auth polish*); copy terms also cross-referenced for operator copy pass `13wwh50d`. |
| Needs prerequisites — Live LXC photo worker, live Bandsintown API key, live tusd upload/transcode | **Existing** | Already tracked in open operator verification items `grc1hgaw`, `dw6y6dy6`, and `54gp2vsj`. |
| Test gaps | **Routed** | Folded directly into `ye41bf7k`, `fjce28b3`, `hrzcd1tf`, and `qsgnb6rp`. |
| Verified clean — Post-sweep soft-launch regressions (`US-02` Press Kit link, `US-04` Animal Future EPK + PDFs, `US-05` `/join` returning-follower state) | **Clean** | Confirmed regression-free across desktop & mobile (light & dark); no action needed. |
