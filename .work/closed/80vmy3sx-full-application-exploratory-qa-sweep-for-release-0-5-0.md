---
id: "80vmy3sx-full-application-exploratory-qa-sweep-for-release-0-5-0"
title: "Full-application exploratory QA sweep for release/0.5.0"
created: "2026-12-20T03:03:42Z"
updated: "2026-12-20T03:42:14Z"
workflow: "qa"
stories: ["docs/user-stories.md"]
stage: "done"
kind: "sweep"
---
# Full-application exploratory QA sweep for release/0.5.0

## Charter

### Persona & perspective
Cold outsider audit of the full S/NC platform ahead of `release/0.5.0` Demo UAT, decomposed across three focused child probes covering all 32 standing stories in `docs/user-stories.md`:
1. **Probe 1 (Live, S/NC TV & Playout Admin):** Viewer + Creator streamer + Broadcast Editor (`US-06`, `US-21`, `US-27`, `US-28`, plus `"Live Now"` banner in `US-02`).
2. **Probe 2 (Creator Manage Console, Content & Soft-Launch Regressions):** Creator team member (`maya-chen`) + Public reader/fan (`US-03`, `US-14` – `US-20`, `US-22`, plus post-sweep regression checks for `US-02` Press Kit link, `US-04`, and `US-05` `/join` returning-follower state).
3. **Probe 3 (Auth, Account, Calendar, Governance, Studio Triage, Admin & Feature Gates):** Visitor, newly registered member, subscriber (`pat`), and admin/stakeholder (`alex`) (`US-09` – `US-13`, `US-23`, `US-24`, `US-26`, `US-29` – `US-32`).

### Isolated target & external evidence directory
- **Web + API target (staging flag posture):** `http://localhost:3082`
- **Local email emulator (Mailpit):** `http://localhost:8025`
- **External evidence root:** `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep`
- **Product checkout (strictly read-only during discovery):** `/home/agent/projects/snc-platform`

### Explicit bounds
- Hermetic only: zero live external third-party API calls (Bandsintown live keys, Stripe, Twitch/YouTube ingest, external SMTP, Seafile SSO, private LXC photo worker route to `### Needs prerequisites`).
- Non-destructive: restore any toggled state on seeded creators/channels (keep `jordan-ellis` channel unprovisioned, `S/NC TV` broadcast carry reset to `None`).
- All product fixes belong to triaged `dev` follow-up items after auditing finishes.

## Findings

Consolidated across all three cold, read-only child probes against `http://localhost:3082` + Mailpit `http://localhost:8025` across desktop (`1440×900`) and mobile (`390×844`) in light and dark themes (109+ screenshots directly inspected):
- **Probe 1 (`shw28mwt` — S/NC TV, live streaming & playout admin):** 2 blockers, 7 usability findings, 3 copy findings (`scratch/qa-050-full-sweep/probe1/`).
- **Probe 2 (`5gdkn69r` — Authenticated Creator Manage, content & Press/Join regressions):** 4 blockers, 6 usability findings, 2 copy findings; all post-sweep soft-launch regressions clean (`scratch/qa-050-full-sweep/probe2/`).
- **Probe 3 (`y7m784tn` — Auth, account settings, calendar, governance, Studio triage, Admin & gated domains):** 2 blockers (1 bug + 1 spec/routing mismatch), 6 usability findings, 1 copy finding; all 10 `403` permission boundaries clean (`scratch/qa-050-full-sweep/probe3/`).

### Blockers (Consolidated)
1. **`GET /api/playout/channels/:id/content` HTTP `500` on played pool items** (`content-pool.ts:221` calling `.toISOString()` on raw SQL string timestamp), breaking `/admin/playout` Content Pool & `+ Add to Queue` (`shw28mwt`, existing backlog `esvbp66g`).
2. **HTTP `500` / blank void on invalid or missing routes:** unknown `/content/*` (`5gdkn69r`), signed-in invalid `/invite/:token` (`y7m784tn`), and unknown `/live?channel=<id>` blank void (`shw28mwt`).
3. **Broken Creator Manage CRUD flows:** `Create New → Written Post` fails with silently swallowed HTTP `400` (`Body is required`), draft rename reload crashes `500`, and Creator Project Detail crashes `500` passing slug to UUID-only `GET /api/projects/:id` (`5gdkn69r`).
4. **Mobile Creator Manage Content `0px` title collapse & `+156px` overflow** (`5gdkn69r`, existing backlog `hrzcd1tf`).
5. **Spec/routing mismatch on `/calendar` & `/projects` (`US-09`):** both `301`-redirect to stakeholder-only `/governance/*`, redirecting anon to `/login` and returning `403` to `admin@snc.demo` (`y7m784tn`).

### Test gaps
Consolidated oracle and coverage gaps across all three probes (full matrices in child probes `shw28mwt`, `5gdkn69r`, `y7m784tn`):
- Zero Playwright E2E specs currently cover `/admin/playout`, `/admin/simulcast`, `/admin/creators`, `/creators/:id/manage/streaming`, `/creators/:id/manage/projects*`, `/creators/:id/manage/join`, `/invite/:token`, or `/forgot-password`.
- `apps/e2e/tests/content-detail.spec.ts` L40–49 uses a permissive `.or(getByText(/error/i))` oracle that passes on HTTP `500` error pages without asserting HTTP `404`.
- `apps/e2e/tests/responsive/no-horizontal-scroll.spec.ts` covers only `/`, `/live`, `/creators`, missing `/governance/calendar` (`+96px`), `/creators/:id/manage/content` (`+156px`), `/creators/:id/manage/settings` (`+98px`), and `/admin/creators`.
- `listContent` in `apps/api/src/services/playout/content-pool.ts` has no real-DB integration test with non-null `last_played_at`; `manage-content.test.tsx` and `manage-project-detail.test.tsx` mock away the API boundary.

### Verified clean
- All post-sweep soft-launch regressions (`US-02` Animal Future `"Press Kit"` link, `US-04` Press Kit + 12/12 images + both `%PDF-` downloads, `US-05` `/join/animalfuture` returning-follower state, `/creators/maya-chen` zero 401/503 noise).
- Public `/live` continuous scheduled playback (zero reload flashes, honest `SCHEDULED` badge, valid `?channel=` deep-links, channel switching), `/admin/playout` opt-in `S/NC TV` live carry persistence, and Creator/Admin simulcast CRUD + SSRF blocking.
- Public `/feed`, valid audio/video/written post details, Creator Manage nav (11 tabs, `Programming` hidden), Overview, Settings persistence, Members last-owner protection, Media Library, Press draft save/discard, and Calendar/Bandsintown empty validation.
- Auth login/register/logout/Mailpit OTP password reset, `/settings` & `/settings/notifications` persistence, all 10 `403` permission boundaries, `/studio/inquiries` desktop & mobile triage, `/admin` Users pagination, and all feature-flagged web routes (`merch`, `pricing`, `checkout`, `settings/{subscriptions,bookings}`, `federation` 404).

## Triage

All findings across Probes 1, 2, and 3 were deduplicated against `.work/backlog/` and clustered by root cause into 3 enriched existing backlog items + 5 new backlog stories, plus 3 operator/spec alignment questions:

- **Existing backlog items enriched (not duplicated):**
  - `esvbp66g` — Playout Content Pool `500` on `lastPlayedAt.toISOString()` + silent empty state (Probe 1 Blocker #1).
  - `hrzcd1tf` — Mobile Creator Manage Content `0px` title collapse & `+156px` overflow (Probe 2 Blocker #4).
  - `erxy4jx6` — `/governance/calendar` `+96px` mobile overflow & active `Month`/`Timeline` hover WCAG AA contrast failure (Probe 3 Usability #1–#2).
- **New root-cause backlog stories created:**
  - `fjce28b3` — Return clean 404/fallback states instead of 500 on unknown `/content/*`, invalid `/invite/:token`, and unknown `/live?channel=`.
  - `ye41bf7k` — Fix Creator Manage Written Post creation 400, draft rename reload 500, and Project Detail slug-vs-UUID 500.
  - `498g0581` — Fix `/live` desktop layout & scheduled LIVE badge, stream-key `\u2026` escape, contradictory simulcast copy, silent OAuth 503, and generic SSRF validation / mobile simulcast card.
  - `yht4g9g1` — Fix `/admin/playout` queue position overlap, Escape focus & status labels, and `/admin/creators` unstyled buttons & mobile table.
  - `qsgnb6rp` — Fix `/manage/join` SSR hydration mismatch, locked-content subscription-OFF 503 CTA, mobile Settings overflow, Press Editor tab clip & unpublished controls, and Manage/Auth/Photo Studio polish.
- **Operator/spec clarifications surfaced directly to operator:** `US-09` (`/calendar` & `/projects` stakeholder-only redirect), `US-24` (`admin` without `stakeholder` `403`), `US-12` (`/settings` profile editor scope) & `US-26` (`/admin` user search), and `S/NC TV` fallback playlist curation surface.
- **Prerequisites:** Live RTMP/Twitch/YouTube, Bandsintown key, LXC photo worker, live SMTP/Seafile remain tracked in existing open `operator` verification tasks.
