---
id: "e1qtfxsz-january-soft-launch-release-exploratory-qa-sweep"
title: "January soft-launch release exploratory QA sweep"
created: "2026-12-18T01:21:07Z"
updated: "2026-12-18T01:38:58Z"
workflow: "qa"
stage: "done"
kind: "sweep"
---
# January soft-launch release exploratory QA sweep

## Charter

### Persona & perspective
Cold outsider evaluating the January soft-launch release candidate on `main` as:
1. A first-time music fan discovering S/NC and Animal Future (desktop and mobile, light and dark themes).
2. A concertgoer scanning a live-show QR code to follow Animal Future and get notified of upcoming shows.
3. A prospective recording/production client submitting an inquiry to S/NC Studio.
4. An unauthenticated visitor and an ordinary signed-in fan testing role/permission boundaries and email unsubscribe flows.

### Isolated target & external evidence directory
- **Web + API target (staging flag posture — subscriptions, merch, and Phase 2 studio booking off):** `http://localhost:3082`
- **Local email emulator (Mailpit):** `http://localhost:8025` (REST API `http://localhost:8025/api/v1/messages`)
- **Seeded public creators:** `animalfuture` (Animal Future, with Press EPK), `maya-chen`, `jordan-ellis`, `sam-okafor`
- **External evidence directory (all scratch scripts, logs, downloads, and PNG screenshots MUST live here, never inside the repo):** `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-january-soft-launch-sweep`
- **Product checkout (strictly read-only during discovery; never modify product source, tests, fixtures, or config):** `/home/agent/projects/snc-platform`

### User-language promises & journeys in scope
1. **Public discovery & site navigation (`/`, `/creators`, `/creators/animalfuture`, `/about`, `/privacy`, `/terms`):**
   - Clear orientation on first visit, working navigation on desktop and mobile, clean light and dark themes, no console errors or uncaught page errors, no broken images/links, no horizontal overflow or overlapping controls, and feature-gated domains (subscriptions/merch/booking) stay cleanly absent or gracefully gated without broken navigation.
2. **Animal Future Press Kit & Live Show Dates (`/creators/animalfuture/press`):**
   - Readable hero/photo credits in light and dark themes, complete bio/members/highlights/gallery/listening links, Live Dates section, press PDF / one-sheet download links return valid responses, and missing/unknown handles (`/creators/nonexistent-band/press`, `/join/nonexistent-band`) fail gracefully with user-friendly 404/not-found states rather than raw 500 errors or stack traces.
3. **Live-show fan capture & consent (`/join/animalfuture`):**
   - Anonymous fan email/OTP capture via Mailpit, visible consent wording linked to `/privacy`, clear validation on malformed email or wrong OTP, reload persistence; plus fresh signed-in fan one-tap follow/notify consent and inverse unfollow/opt-out behavior.
4. **S/NC Studio client interest intake (`/studio`, `/studio/inquire`, `/studio/inquiries`):**
   - Clear preamble/service overview on `/studio` and `/studio/inquire`, one-rule-at-a-time validation for invalid inputs, full inquiry submission covering Audio/Podcast production and Live field recording options, Mailpit confirmation + stakeholder notification emails, and strict refusal when anonymous or non-stakeholder signed-in users visit `/studio/inquiries` or call `GET /api/studio/inquiries`.
5. **One-click email unsubscribe (`/unsubscribe`):**
   - Landing without a token, invalid/malformed token error clarity, and end-to-end unsubscribe round-trip if a marketing/notification email carrying an unsubscribe link is captured in Mailpit.
6. **Creator Manage & Photo Studio permission boundaries (`/creators/animalfuture/manage`, `/creators/animalfuture/manage/photos`, `/creators/animalfuture/manage/press`):**
   - Anonymous visitor redirect/denial and ordinary signed-in non-member access denial on both UI routes and underlying `/api/creators/.../photo-treatments/*` API endpoints.

### Viewports, themes & verification requirements
- Exercise representative **desktop (`1440×900`)** and **mobile (`390×844`)** viewports in both **light** and **dark** themes using headless Playwright Chromium (already installed in `~/.cache/ms-playwright/`).
- Save screenshots to `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-january-soft-launch-sweep/screenshots/` and **visually inspect them** directly for contrast, overlap, clipping, overflow, broken media, and leaked internal/developer vocabulary.
- Confirm every suspected defect with one clean replay from a fresh state.
- Follow Phase 1 (pure black-box outsider discovery — do not read `src/` or `tests/`) BEFORE Phase 2 (compare Expected ↔ Observed ↔ Tested against existing unit/integration/e2e tests).

### Explicit bounds
- **Hermetic only:** Make zero live calls to third-party APIs (Bandsintown, Stripe, Twitch, YouTube, external SMTP). Route any live-account/credential check (such as live Bandsintown sync, live SMTP delivery, or LXC photo-treatment worker execution) to `### Needs prerequisites`.
- **Non-destructive:** Do not modify or delete existing seeded creator records or shared press configs; use clearly tagged throwaway emails (e.g., `qa-sweep-<ts>@example.test`) for sign-up, fan capture, and studio inquiry submissions.
- **No product fixes during audit:** Record all findings in `## Findings` (with required `### Test gaps` and `### Verified clean` subsections) and submit the item without modifying any product code or tests.

## Findings

All Phase 1 black-box discovery, screenshot visual inspections (16 PNGs viewed directly), and fresh-state replays were completed on `http://localhost:3082` + Mailpit `http://localhost:8025` before opening any product `src/` or `tests/` files for Phase 2 oracle comparison. External evidence lives in `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-january-soft-launch-sweep/` (`scripts/`, `logs/`, `screenshots/`).

### Blockers

1. **Unknown creator/join handles return HTTP 500 `Something went wrong` instead of 404 Not Found (J2, J3).**
   - **Preconditions:** Unauthenticated visitor on desktop (`1440×900`, light).
   - **Actions:** Navigate to `/creators/nonexistent-band/press`, `/creators/nonexistent-band`, and `/join/nonexistent-band`. Replayed from fresh context (`logs/phase1d-replays.json`).
   - **Expected:** User-friendly 404 / "Press kit unavailable" or "Page not found" state with HTTP 404.
   - **Observed:** All three routes return HTTP **500** and render `"500 / Something went wrong / An unexpected error occurred. Please try again."` with console errors `[client-error] ... RouteErrorBoundary ... Error: Creator not found`.
   - **Root cause (Phase 2):** Parent route `apps/web/src/routes/creators/$creatorId.tsx` and `apps/web/src/routes/join/$handle.tsx` call `fetchApiServer()` without catching 404 and throwing TanStack Router `notFound()`. For `/creators/nonexistent-band/press`, the parent loader throws before child `press.tsx`'s 404 handler ever executes.
   - **Evidence:** `logs/phase1a-j1-j2.json`, `logs/phase1d-replays.json`, `screenshots/j2-notfound-creators-nonexistent-band-press-desktop-light.png`.

2. **Signed-in unauthorized visitors hit HTTP 500 `Something went wrong` instead of 403 Access Denied across protected UI routes (J4, J6).**
   - **Preconditions:** Freshly registered ordinary signed-in fan (`role = subscriber`, neither stakeholder/admin nor Animal Future team member).
   - **Actions:** Navigate to `/studio/inquiries`, `/creators/animalfuture/manage`, `/creators/animalfuture/manage/photos`, and `/creators/animalfuture/manage/press`. Replayed from fresh context (`logs/phase1d-replays.json`).
   - **Expected:** Clean 403 "Access denied" UI state (or explicit access refusal) without a 500 server-crash screen. (No private data leaked; access was blocked.)
   - **Observed:** All four routes return HTTP **500** and render `"500 / Something went wrong / An unexpected error occurred. Please try again."` with `[client-error] {"source":"error-boundary","location":"RouteErrorBoundary","error":"You don't have access to this page","errorType":"Error"}`.
   - **Root cause (Phase 2):** `beforeLoad` throws `AccessDeniedError`, but across the TanStack Start SSR-to-client error boundary it serializes as a plain `Error` (`errorType: "Error"`), so `error instanceof AccessDeniedError` in `RouteErrorBoundary` evaluates to `false` and falls through to 500.
   - **Evidence:** `logs/phase1b-interactive.json`, `logs/phase1c-j6-probes.json`, `logs/phase1d-replays.json`, `screenshots/j6-nonmember-creators-animalfuture-manage-photos.png`.

3. **Freshly registered signed-in fans get a dead-end error (`403 Email not verified`) on `/join/animalfuture` one-tap follow (J3).**
   - **Preconditions:** New user signs up at `/register` (which auto-signs-in with `requireEmailVerification: false` and `emailVerified: false`) and visits `/join/animalfuture` before clicking the verification link in email.
   - **Actions:** Click `Follow Animal Future` on `/join/animalfuture`. Replayed twice from fresh accounts (`logs/phase1d-replays.json`, `logs/phase1e-mailpit-example-com.json`).
   - **Expected:** Either one-tap follow succeeds, or the UI clearly explains that email verification is required and offers a verification/resend action.
   - **Observed:** `POST /api/join/375328a0-b99f-4961-80c5-65f8140cf35b/complete` returns `403 {"error":{"code":"FORBIDDEN","message":"Email not verified"}}`, and the UI swallows the reason, showing only a generic dead-end `"Couldn't follow. Please try again."`. (Once the user clicks the Mailpit verification link, retrying the same button returns `200 {"ok":true}` and advances to notification preferences.)
   - **Evidence:** `logs/phase1c-j6-probes.json`, `logs/phase1d-replays.json`, `logs/phase1e-mailpit-example-com.json`, `screenshots/j3-signedin-join-after-tap.png`, `screenshots/j3-signedin-verified-onetap-success.png`.

4. **Anonymous visits to any creator profile fire an unhandled `ApiServerError: Unauthorized` `pageerror` (401) and a `503 Service Unavailable` merch API call (J1).**
   - **Preconditions:** Unauthenticated visitor on desktop or mobile, light or dark theme.
   - **Actions:** Navigate to `/creators/animalfuture` and `/creators/sam-okafor`. Replayed from fresh context (`logs/phase1d-replays.json`).
   - **Expected:** Zero console/page errors and zero failed feature-gated API calls on public creator profiles.
   - **Observed:** Every anonymous load fires:
     1. `GET /api/creators/<id>/follow` → `401 Unauthorized`, producing an uncaught browser `pageerror: ApiServerError: Unauthorized` and `[client-error] {"source":"unhandled-rejection",...}` (`FollowButton` calls `apiGet` unconditionally with no `catch` block even when `isAuthenticated === false`).
     2. `GET /api/merch?creatorId=<id>&limit=6` → `503 Service Unavailable` (fires for both anonymous and signed-in visitors because `CreatorDetailPage` calls `fetchProducts()` without checking `isFeatureEnabled("merch")`).
   - **Evidence:** `logs/phase1a-j1-j2.json`, `logs/phase1d-replays.json`, `logs/phase1e-mailpit-example-com.json`, `screenshots/j1-animalfuture-desktop-light.png`.

5. **S/NC Studio client inquiry form (`/studio/inquire`) is unreachable from site navigation and `/studio` when Phase 2 booking is off (J1, J4).**
   - **Preconditions:** Staging flag posture (`booking` off, Studio Client Interest Form live for January soft launch).
   - **Actions:** Click `Studio` in desktop top nav or mobile `More` drawer → `/studio`.
   - **Expected:** Prospective recording/production clients can discover the Studio overview and navigate to `/studio/inquire`.
   - **Observed:** In desktop header nav (`light` and `dark`), `Studio` is dimmed identically to `Merch` (`_navLinkDisabled_*`, `opacity: 0.4`, low contrast on dark navy). Clicking it opens `/studio`, which displays only `"Studio — Coming Soon / Recording studio, podcast production, practice space, and venue hire. / Back to Home"` with **no link or CTA** to `/studio/inquire`.
   - **Evidence:** `logs/phase1b-surfaces.json`, `logs/phase1d-replays.json`, `screenshots/p1b-studio-desktop-light.png`, `screenshots/j2-press-hero-desktop-dark.png`.

### Usability

1. **Mobile fixed bottom tab bar overlaps footer text on short pages (`390×844`) (J1, J3, J4, J5).**
   - **Actions:** Open `/join/animalfuture`, `/studio`, or `/unsubscribe` at `390×844` (light and dark).
   - **Observed:** Footer (`top: 724, bottom: 938`) collides with fixed bottom nav (`top: 788, bottom: 844`), visually slicing `"S/NC — A worker-cooperative platform"` behind the tab bar (`screenshots/p1b-join-mobile-dark.png`, `logs/phase1d-replays.json`).
2. **`/join/animalfuture` does not reflect already-following state on reload (J3).**
   - **Actions:** Complete OTP join (or follow Animal Future on `/creators/animalfuture`) as a signed-in user, then reload or revisit `/join/animalfuture`.
   - **Observed:** Page resets to `"Follow Animal Future and we'll keep you in the loop. / Follow Animal Future"` instead of showing an already-following / manage-preferences state, even though `/creators/animalfuture` correctly shows `"Following"` (`logs/phase1c-j6-probes.json`, `logs/phase1e-mailpit-example-com.json`).
3. **No discovery link from `/creators/animalfuture` to Animal Future's Press Kit (`/creators/animalfuture/press`) or Join page (`/join/animalfuture`) (J1, J2).**
   - **Observed:** `/creators/animalfuture` renders only empty placeholder banner/avatar, `"No content yet."`, and one `Instagram` social link (`screenshots/j1-animalfuture-desktop-light.png`).
4. **Notification toggle controls on `/settings/notifications` render as unstyled native browser `<button>On</button>` controls (J3).**
   - **Observed:** Toggles function and persist across reload (`On` → `Off` → reload `Off`), but appear as raw unstyled HTML buttons (`screenshots/j3-signedin-settings-notifications.png`).
5. **Routes `/about` and `/terms` named in the charter return 404 (J1).**
   - **Observed:** Neither route exists in the application (both render a clean `404 Page not found` page, and neither is linked from the footer or nav; only `/privacy` exists). Confirm at triage whether `/about` and `/terms` are intentionally deferred post-soft-launch or missing.

### Copy

1. **Raw internal enum identifier `channel_go_live` leaked in `/settings/notifications` (J3).**
   - **Observed:** Table rows show `Creator goes live`, `New content published`, and **`channel_go_live`** (`screenshots/j3-signedin-settings-notifications.png`, `logs/phase1b-interactive.json`). `EVENT_TYPE_LABELS` in `apps/web/src/routes/settings/notifications.tsx` is typed as `Record<string, string>` rather than exhaustive over notification event types and omits `channel_go_live`.
2. **`/privacy` displays developer/placeholder banner copy and lacks a page-specific `<title>` (J1, J3).**
   - **Observed:** Top paragraph reads *"Placeholder — operator-supplied content pending. This page exists so the consent flow has a policy to link to; the cooperative's legal text replaces this copy."* and `<title>` falls back to bare `S/NC` (`screenshots/j1-privacy-desktop-light.png`, `logs/phase1a-j1-j2.json`).

### Environment & target limits

- **RFC 2606 `.test` email suppression:** `apps/api/src/email/send.ts` intentionally skips SMTP delivery for `*.test` recipient domains (`email_skipped_reserved_domain`). Initial Phase 1 probes using `@example.test` therefore delivered zero OTP/confirmation emails to Mailpit (only the stakeholder copy to `noreply@s-nc.org` arrived). Switching throwaway addresses to `@example.com` (still caught 100% locally by Mailpit, zero external SMTP) enabled full end-to-end verification of OTP, verification, and studio confirmation emails (`logs/phase1e-mailpit-example-com.json`).
- **Dev-server Vite HMR WebSocket noise:** The isolated target on `http://localhost:3082` attempts `ws://localhost:3001/?token=...`, emitting `[vite] failed to connect to websocket` and `pageerror: Error: WebSocket closed without opened.` on every page load. This harness artifact was filtered separately from product errors (`ApiServerError: Unauthorized`, `RouteErrorBoundary` 500s).
- **Email link base URL mismatch on isolated target:** Emails captured in Mailpit linked to `http://localhost:3080` (`BETTER_AUTH_URL` / `PUBLIC_BASE_URL`) rather than the isolated target port `3082`.
- **Shared DB test-fixture residue:** `/` and `/creators` displayed four leftover `Photo integration creator` / `Other photo integration creator` profiles alongside seeded creators (`screenshots/j1-home-desktop-light.png`), originating from prior runs of `apps/api/tests/integration/photo-treatment.test.ts` on the shared dev DB.
- **Headless emoji font:** `You're in! 🎉` rendered `🎉` as a missing-glyph box in headless Linux Chromium (`screenshots/j3-anon-verified-complete-desktop-light.png`).

### Needs prerequisites

1. **Operator legal copy for `/privacy` (and decision on `/terms` / `/about`):** Replace the placeholder text on `apps/web/src/routes/privacy.tsx` with cooperative-approved legal copy before public January soft launch.
2. **Live Bandsintown sync on `/creators/animalfuture/press`:** Hermetic target has no synced Bandsintown shows (Live Dates section shows only `More on Bandsintown ↗`); live Bandsintown API credentials and show-list rendering require an operator check.
3. **Marketing email carrying RFC 8058 `/unsubscribe?token=...` link:** No J3/J4 flow in the hermetic sweep emitted a bulk notification email (OTP, verification, and studio inquiry mail are transactional and intentionally omit `List-Unsubscribe`). End-to-end live-email unsubscribe click-through requires triggering a creator `go_live` / `new_content` notification dispatch job in a live/staged notification run.
4. **Live SMTP delivery & LXC photo-treatment worker execution:** Not exercised per hermetic bounds; requires operator verification against real SMTP and LXC worker host.

### Story candidates

- Add a clear discovery link from `/creators/:handle` to `/creators/:handle/press` when a creator's Press Kit is enabled.
- Consider an explicit already-following state on `/join/:handle` for returning signed-in fans who scan a show QR code a second time.

### Test gaps

| Finding / Journey | Expected | Observed | Tested (Phase 2 Oracle Analysis) |
|---|---|---|---|
| **Unknown handles → 500** (`/creators/nonexistent-band/press`, `/creators/nonexistent-band`, `/join/nonexistent-band`) | HTTP 404 + friendly not-found UI | HTTP 500 + `Something went wrong` error boundary | **Isolated-child mock blinds oracle:** `apps/web/tests/unit/routes/creators/press.test.tsx` (lines 164–178) mocks `mockParentLoader` to succeed and tests `pressRoute.loader` in isolation, never running parent `routes/creators/$creatorId.tsx`'s loader (which lacks 404→`notFound()`). `apps/web/tests/unit/routes/join-flow.test.tsx` never tests `join/$handle.tsx`'s loader at all. Zero E2E coverage in `apps/e2e/tests/` for `/press` or `/join`. |
| **Forbidden UI routes → 500** (`/studio/inquiries`, `/creators/animalfuture/manage*`) | HTTP 403 + `Access denied` UI | HTTP 500 + `Something went wrong` error boundary | **In-memory prototype mock blinds SSR serialization gap:** `apps/web/tests/unit/routes/studio_.inquiries.test.tsx` (lines 126–139) only asserts `beforeLoad()` rejects with `AccessDeniedError` in-process, and `apps/web/tests/unit/components/error/route-error-boundary.test.tsx` (lines 26–40) passes an in-memory `new AccessDeniedError()` prop directly. Neither exercises TanStack Start SSR-to-client error serialization, where `AccessDeniedError` loses its prototype. `apps/e2e/tests/auth-guards.spec.ts` only tests unauthenticated redirects (never signed-in non-authorized 403 UI). |
| **Unverified signed-in fan on `/join/:handle` → 403 dead-end** | Smooth follow or actionable verify-email guidance | `403 Email not verified` → dead-end `"Couldn't follow. Please try again."` | **Mocked API + no E2E:** `apps/web/tests/unit/routes/join-flow.test.tsx` mocks `mockApiMutate.mockResolvedValue({ ok: true })` and never tests the 403 `Email not verified` branch against a real `/register` session (`requireEmailVerification: false` in `auth.ts` vs `emailVerified` gate in `services/join.ts`). No Playwright E2E spec exists for `/join/:handle`. |
| **Anon creator profile 401 `pageerror` + 503 merch call** | Zero console/page errors and zero 503 calls when merch is off | Unhandled `ApiServerError: Unauthorized` + `GET /api/merch` 503 on every profile load | **Inverted unit mock + error-blind E2E:** `apps/web/tests/unit/components/follow-button.test.tsx` (lines 73–95) mocks `mockApiGet.mockResolvedValue(...)` for `isAuthenticated={false}`, inverting the real API's `401` response. `apps/e2e/tests/creator-profile.spec.ts` checks only text/link visibility and never fails on `pageerror`, `console.error`, or `4xx/5xx` network responses. |
| **`/studio` hides `/studio/inquire`** | Prospective clients can reach `/studio/inquire` from nav or `/studio` | `Studio` nav is dimmed (`opacity: 0.4`); `/studio` shows Coming Soon with only `Back to Home` | **Stale gate assertion:** `apps/web/tests/unit/routes/studio.test.tsx` (lines 72–85) and `apps/e2e/tests/feature-gates.spec.ts` explicitly lock `/studio` to the `"Coming Soon"` stub when `booking` is off and never test discoverability of `/studio/inquire` (which has zero E2E tests). |
| **Leaked `channel_go_live` on `/settings/notifications`** | Human-readable label for every notification event type | Raw snake_case `channel_go_live` rendered in table | **Absent test + non-exhaustive type:** `apps/e2e/tests/settings.spec.ts` only visits `/settings` (password form) and never visits `/settings/notifications`. No unit test covers `routes/settings/notifications.tsx`, and `EVENT_TYPE_LABELS` uses `Record<string, string>` instead of exhaustive `Record<NotificationEventType, string>`. |
| **Mobile footer overlap (`390×844`)** | Footer clear of fixed bottom tab bar | Bottom tab bar overlaps footer text on short pages | **Overflow-only oracle:** `apps/e2e/tests/responsive/no-horizontal-scroll.spec.ts` checks only `scrollWidth <= clientWidth` on `/`, `/live`, `/creators`; it never checks vertical fixed-element collision with `<footer>` and omits `/join`, `/studio`, `/unsubscribe`. |
| **Clean journeys lacking E2E coverage** | End-to-end browser proofs for soft-launch surfaces | Worked cleanly when exercised directly (see Verified clean) | **No E2E specs exist** in `apps/e2e/tests/` for `/creators/:handle/press` (incl. PDF downloads), `/join/:handle` (Mailpit OTP round-trip), `/studio/inquire` (validation + Mailpit emails), `/studio/inquiries`, `/unsubscribe`, or `/creators/:handle/manage/{photos,press}`. Coverage currently rests on unit tests with mocked fetch/email and API integration tests (`studio-inquiries.test.ts`, `photo-treatment.test.ts`, `email-unsubscribe.test.ts`) that mock `sendEmail`. |

### Verified clean

- **J1 — Public discovery, themes, responsive layout, & feature-gated stubs (desktop `1440×900` + mobile `390×844`, light + dark):**
  - `/`, `/creators`, `/feed`, `/live`, `/emissions`, `/merch`, `/pricing` all load with HTTP 200, zero horizontal overflow (`scrollWidth === innerWidth` on both `1440px` and `390px`), working light and dark themes (`data-theme="light"|"dark"`), working mobile `More` navigation drawer, and zero broken images (`logs/phase1a-j1-j2.json`, `logs/phase1b-surfaces.json`, `screenshots/j1-home-desktop-light.png`, `screenshots/j1-home-mobile-dark.png`, `screenshots/j1-mobile-more-drawer-light.png`).
  - Feature-gated routes stay cleanly gated: `/merch` renders `Merch — Coming Soon`; subscriber-locked content (`/content/sam-okafor/writing-process-from-freestyle-to-final-draft`) links cleanly to `/pricing`, which renders `Subscriptions — Coming Soon` (`screenshots/p1b-lockedPost-desktop-light.png`, `screenshots/p1d-locked-post-subscribe-target.png`).
  - Seeded creator profiles (`maya-chen`, `jordan-ellis`, `sam-okafor`) render bios, content, and links without broken images.
- **J2 — Animal Future Press Kit & PDF downloads (desktop `1440×900` + mobile `390×844`, light + dark):**
  - `/creators/animalfuture/press` renders cleanly across all 4 viewport/theme combinations with zero horizontal overflow, readable hero text and `Hayley Herriges` / `Ariana Cord` photo credits in both light and dark themes, complete About/For Fans Of/Members/Highlights/Listen/Press Photos sections, and all 12/12 images loading cleanly (including lazy-loaded carousel images on mobile after scrolling the gallery) (`screenshots/j2-press-hero-desktop-light.png`, `screenshots/j2-press-hero-desktop-dark.png`, `screenshots/j2-press-desktop-light.png`, `screenshots/j2-press-desktop-dark.png`, `screenshots/j2-press-mobile-light.png`, `logs/phase1b-surfaces.json`).
  - Both press PDF downloads return valid `application/pdf` responses with `%PDF-1.4` headers and attachment filenames: `one-pager.pdf` (`200`, `3,553,802` bytes, `animalfuture-press-kit.pdf`) and `one-sheet.pdf` (`200`, `5,005,986` bytes, `animalfuture-one-sheet.pdf`) (`logs/phase1a-j1-j2.json`).
- **J3 — Live-show fan capture happy path, validation, & follow/unfollow inverse (desktop + mobile, light + dark):**
  - Visible consent wording on `/join/animalfuture` links directly to `/privacy`, submit button stays disabled until consent is checked, malformed emails are rejected (native + server 400 `"Couldn't send a code. Check the email and try again."`), and keyboard Tab order cleanly traverses header → name → email → consent checkbox → privacy link (`logs/phase1b-interactive.json`, `logs/phase1d-replays.json`).
  - End-to-end anonymous OTP capture via Mailpit (`@example.com`): OTP email delivered (`Your S/NC sign-in code`), wrong OTP (`000000`) rejected with `"That code didn't work. Please try again."`, valid 6-digit OTP signed in and completed follow (`"You're in!"`), cross-view `/creators/animalfuture` reflected `Following`, and inverse unfollow (`DELETE /api/creators/.../follow` → `204`) persisted across reload (`logs/phase1e-mailpit-example-com.json`, `screenshots/j3-anon-verified-complete-desktop-light.png`).
  - Signed-in fan with a verified email completed one-tap `/join/animalfuture` (`200 {"ok":true}`) and reached notification preferences (`screenshots/j3-signedin-verified-onetap-success.png`); `/settings/notifications` toggles persisted across reload (`On` → `Off` → reload `Off`).
- **J4 — S/NC Studio Client Interest Form validation, submission, Mailpit delivery, & API boundaries (desktop + mobile, light + dark):**
  - `/studio/inquire` renders clearly in desktop/mobile light and dark themes with zero horizontal overflow and an invisible, `aria-hidden="true"`, `tabindex="-1"` honeypot (`screenshots/p1b-studioInquire-desktop-light.png`, `screenshots/p1b-studioInquire-desktop-dark.png`).
  - One-rule-at-a-time validation cleanly enforces required name, valid email, phone number required (`>= 7` chars) when preferred contact is `phone` or `sms`, and at least one service selected (`logs/phase1b-interactive.json`).
  - Full submission selecting `Audio & podcast production` and `Live / field recording (audio & video)` returns `201 {"success":true}`, displays `"Inquiry Sent / Thanks for getting in touch. We'll get back to you soon."`, and delivers both client confirmation (`We received your S/NC Studio inquiry` listing both selected services) and stakeholder notification (`New S/NC Studio client inquiry` with all fields) to Mailpit (`logs/phase1e-mailpit-example-com.json`).
  - Anonymous `/studio/inquiries` redirects cleanly to `/login?returnTo=%2Fstudio%2Finquiries`; `GET /api/studio/inquiries` returns `401 UNAUTHORIZED` anonymously and `403 FORBIDDEN` for ordinary signed-in non-stakeholders (`logs/phase1b-surfaces.json`, `logs/phase1b-interactive.json`).
- **J5 — One-click email unsubscribe error & missing-token states (desktop + mobile, light + dark):**
  - Bare `/unsubscribe` (no token) renders a clear incomplete-link message with no action button and a link to `/settings/notifications` (`logs/phase1b-surfaces.json`).
  - Malformed token (`/unsubscribe?token=invalid-malformed-token-123`) requires explicit button confirmation (no GET side effect), then posts to `POST /api/email/unsubscribe` (`400 VALIDATION_ERROR`) and displays a clear error alert mentioning the 90-day expiry and `/settings/notifications` fallback (`screenshots/j5-unsubscribe-invalid-token-after-click.png`, `logs/phase1b-interactive.json`).
- **J6 — Creator Manage & Photo Studio anonymous UI redirects and API authz boundaries:**
  - Anonymous visits to `/creators/animalfuture/manage`, `/creators/animalfuture/manage/photos`, and `/creators/animalfuture/manage/press` all redirect cleanly to `/login?returnTo=...` with zero console/page errors (`logs/phase1c-j6-probes.json`).
  - Underlying `/api/creators/<id>/photo-treatments/*` API endpoints strictly deny unauthorized access: anonymous `GET /jobs`, `GET /palettes`, `POST /palettes`, `POST /segment` all return `401 UNAUTHORIZED`; signed-in non-members receive non-disclosing `404 NOT_FOUND` on `GET /jobs` & `GET /palettes`, and `403 FORBIDDEN` on `POST /segment` (`logs/phase1e-mailpit-example-com.json`).

## Triage

Cross-checked `.work/backlog/` and `.work/open/` (`AccessDeniedError`, `channel_go_live`, `FollowButton`, `studio`, `footer`, `notification`, `join`, `e2e`, plus full open operator queue) before routing. Every finding and test gap is dispositioned below by root cause:

| Cluster / Finding | New or Existing | Disposition & Target Item | Notes |
| --- | --- | --- | --- |
| **Blocker #1 (Unknown creator/join handles → 500) + Blocker #2 (Signed-in forbidden UI → 500 via SSR `AccessDeniedError` prototype loss) + matching test gaps** | New | **Routed to `dev` story `5r0y2j6n`** (*Fix SSR 404 and 403 error-boundary degradation on public and protected routes*) | Pre-launch blocker; includes parent-loader 404 unit tests, plain serialized error tests for `RouteErrorBoundary`, and E2E 404/403 assertions. |
| **Blocker #4 (Anonymous creator profile 401 `FollowButton` `pageerror` + 503 `GET /api/merch`) + Blocker #5 (`Studio` nav dimmed & `/studio` missing link to `/studio/inquire`) + matching test gaps** | New | **Routed to `dev` story `8j0p520x`** (*Fix anonymous creator profile 401/503 errors and make Studio inquiry reachable from nav and /studio*) | Pre-launch blocker; replaces inverted `FollowButton` mock, adds zero-`pageerror`/4xx/5xx oracle in `creator-profile.spec.ts`, and verifies `/studio` → `/studio/inquire`. |
| **Blocker #3 (Unverified signed-in fan 403 dead-end on `/join/:handle`) + Copy #1 (Raw `channel_go_live` enum) + Usability #4 (Unstyled notification toggles) + Usability #1 (Mobile `390×844` bottom tab bar overlapping `<footer>`) + matching test gaps** | New | **Routed to `dev` story `4zz5cg0v`** (*Fix unverified /join one-tap error, notification enum label/buttons, and mobile footer overlap*) | Pre-launch blocker + quick copy/UI polish; enforces exhaustive `NotificationEventType` labels, semantic toggle styling, mobile footer clearance, and `/privacy` `<title>` metadata. |
| **Story candidates / Usability #2 (Returning fan on `/join/:handle`) & Usability #3 (Press Kit link on `/creators/:handle`)** | New | **Parked as `s9jpn4yq`** (*Add Press Kit link on creator profiles and already-following state on /join/:handle*) | Non-blocking discovery/returning-fan polish; ready to promote if desired before or after soft launch. |
| **Clean-journey E2E coverage gaps (`/press`, `/join`, `/studio/inquire`, `/unsubscribe`, `/manage/photos`) + shared dev DB `Photo integration creator` residue** | New | **Parked as `emgqvksv`** (*Expand Playwright E2E coverage for soft-launch journeys and clean photo-treatment integration fixtures*) | Defect-specific regressions live in `5r0y2j6n`, `8j0p520x`, and `4zz5cg0v`; broader golden-path E2E expansion and integration cleanup tracked cleanly without inflating the bug stories. |
| **Copy #2 (`/privacy` placeholder legal text) + Usability #5 (`/about` & `/terms` 404 question)** | Existing | **Tracked by `13wwh50d`** (*Site-wide public copy pass and brand-voice QA*, `operator/waiting`) & **`x10hvbyq`** (*Pre-prod copy pass and sign-off: S/NC Studio client interest intake form*, `operator/waiting`) | `/about` and `/terms` are not linked from nav/footer; operator to confirm during `13wwh50d` whether standalone `/about` and `/terms` routes are needed for January or deferred. |
| **Needs prerequisites #2 (Live Bandsintown show sync)** | Existing | **Tracked by `dw6y6dy6`** (`operator/waiting`) | Requires Animal Future's live Bandsintown API key at operator station. |
| **Needs prerequisites #3 & #4 (Live marketing email `/unsubscribe?token=...`, live SMTP, LXC photo worker)** | Existing | **Tracked by `2f9mb9mq`** (`operator/waiting`) and **`grc1hgaw`** (`operator/waiting`) | Intentionally out of hermetic QA scope; exercised during operator prod verification. |
| **Studio full marketing landing page copy** | Existing | **Tracked by `rzec0bke`** (`dev/backlog`) | Full `/studio` marketing copy awaits human-authored studio assets; `8j0p520x` unblocks `/studio/inquire` discovery immediately. |
| **Environment/harness notes (RFC 2606 `.test` suppression, Vite HMR `ws://localhost:3001`, Mailpit `:3080` base URL, headless emoji font)** | Environment only | **Intentionally unfixed (expected dev-harness behavior)** | Documented in Findings; no product defect. |
