# January Soft Launch Plan & Checklist

Captured: 2026-12-17 (operator-requested working checklist to revisit across QA and delivery sessions).

## Target Soft-Launch Scope

Public website + Animal Future press kit & show dates + live-show fan capture (`/join/$handle`) + S/NC Studio client interest intake (`/studio/inquire` & stakeholder inbox `/studio/inquiries`). Subscriptions, merch, and Phase 2 authenticated studio booking remain behind feature flags until incorporation.

## Already Shipped (2026-12-17)

- [x] **S/NC Studio client interest intake form and stakeholder inbox** (`0rtgd4b6`, `closed/done`, pushed to `main`) — standalone `/studio/inquire`, Postgres `studio_inquiries`, abuse-hardened emails, `/studio/inquiries` stakeholder/admin triage inbox, restored preamble & free-demo copy.
- [x] **Events integration — pull show data from Bandsintown as source of truth** (`98jhcbsv`, `closed/done`, pushed to `main`) — per-creator encrypted API key + optional `BANDSINTOWN_APP_ID` fallback, SSRF-pinned client, fenced Postgres sync, Press Live Dates, Creator profile shows, Landing *Coming Up* merge, and Manage Calendar UI.
- [x] **Marketing emails: List-Unsubscribe + List-Unsubscribe-Post headers** (`1cytkwxh`, `closed/done`, pushed to `main`) — RFC 8058 one-click headers, HKDF/HMAC-SHA256 90-day stateless tokens, public `POST`/`GET /api/email/unsubscribe`, plain email footers on marketing templates, and zero-login `/unsubscribe` page.
- [x] **Align logged-in one-tap join and notify consent copy with `consent_text_version`** (`z54syg5y`, `closed/done`) — Option A exact `CONSENT_TEXT_REGISTRY` copy + `/privacy` link + `aria-describedby` on logged-in `/join/$handle` and `NotifyMeForm`, plus real-Postgres `consent_log.consent_text_version` integration tests.
- [x] **Clear the critical and high dependency advisories** (`axb5sd2g`, `closed/done`, pushed to `main`) — cleared all 24 critical/high advisories (`bun audit --audit-level=high` exits 0), preserved Node 24 `undici` major-7 alignment and Vite 7 (`@tanstack/react-start@~1.168.61`), migrated Better Auth 1.7 to `@better-auth/oauth-provider` + additive Drizzle migration `0040_jazzy_zarek.sql` (note: Seafile users will re-authenticate once after deploy).
- [x] **Public screen audit fixes** (`rk37vth9`, `closed/done`) — fixed Press light-hero contrast & photo credit z-index + grouped primary/secondary PDF footer pair (removed duplicate floating pin), Studio dark-mode legibility & mobile density, Creators bordered initials monogram + `"No posts yet"` + word-boundary bio truncation, Home Fresh Drops featured excerpt/CTA + compact empty Coming Up band, Auth left-aligned headings + 44–46px touch targets + `:focus-visible`/tinted invalid states, and `--storage-state`/`--states` in `capture-screens.mjs` (`/merch` intentionally left for `pxpbjnh2`/`wsxzze9d`).
- [x] **Site-wide public copy pass prep packet** (`13wwh50d`, `operator/waiting`) — audited every public route, standing page, fan-capture step, and outbound email; rendered stakeholder review packet in `.memory/scratchpad/snc-site-copy-review.{html,png,pdf}`.
- [x] **Creator Studio photo-treatment workflow, interactive subject picker, and composable asset export** (`64y40abe`, `closed/done`, pushed to `main`) — `/creators/$creatorId/manage/photos` Photo Studio with recipe controls, `web_safe_fallback` enforcement, `Adjust Cutout` subject picker + `active_mask.png` round-trip, server-persisted post-EXIF `workingFrame` + scaled source fallback, composable raster inspector, strictly attachment-only SVG links, explicit anti-clobber Press attach handoff, and `Treated` tab in `PressImagePicker` (pairs with operator LXC provisioning `grc1hgaw`).
- [x] **January soft-launch release exploratory QA sweep** (`e1qtfxsz`, `qa/closed/done`) — cold Playwright + Mailpit + multimodal visual audit on `http://localhost:3082` across all 6 soft-launch journeys (desktop `1440×900` + mobile `390×844`, light + dark). Verified Press Kit + PDFs, Mailpit OTP join, Studio intake + Mailpit emails, unsubscribe error handling, and API authz; surfaced 5 pre-launch blockers + 4 usability/copy defects routed into 3 focused bug stories (`5r0y2j6n`, `8j0p520x`, `4zz5cg0v`).
- [x] **Fix SSR 404 and 403 error-boundary degradation on public and protected routes** (`5r0y2j6n`, `closed/done`, local `main`) — TanStack Start `serializationAdapters` (`apps/web/src/start.ts`) preserving `ApiServerError` + `AccessDeniedError` over RPC/SSR, custom 403 SSR response wrapper (`apps/web/src/server.ts`), structural `isAccessDeniedError` in `RouteErrorBoundary`, and 404 `notFound()` handling in creator/manage/join loaders; verified with unit + Playwright SSR 403/404 and SPA `/_serverFn/` 404 tests.
- [x] **Fix anonymous creator profile 401/503 errors and make Studio inquiry reachable from nav and `/studio`** (`8j0p520x`, `closed/done`, local `main`) — skipped unauthenticated `FollowButton` status fetch, gated creator profile merch/subscription fetches behind feature flags, removed `feature: "booking"` from `Studio` nav, and added `"Submit a Studio inquiry"` CTA to `/studio`; verified with unit + `networkidle` Playwright E2E assertions.
- [x] **Fix unverified `/join` one-tap error, notification enum label/buttons, and mobile footer overlap** (`4zz5cg0v`, `closed/done`, local `main`) — actionable email-verification notice + working `"Resend verification email"` button on `/join/:handle`, exhaustive `NotificationEventType` labels (`channel_go_live` → `"Channel goes live"`) and semantic 44px pill toggles on `/settings/notifications`, initial-viewport mobile footer clearance in `global.css`, and `/privacy` head metadata; verified with unit + Playwright desktop/mobile E2E checks.

## Tier A — Agent-Runnable Pre-Launch Pickups

- [ ] **Empty-state pattern rollout** (`pxpbjnh2`, blocked on operator decision `wsxzze9d`) — component extraction and rollout of `/merch` & cross-surface empty states once operator selects direction from `.mockups/design-system/empty-states/index.html`.

## Tier B — Conditional (Only If S/NC TV / Live Streaming Launches in January)

- [ ] **Playout channels flash black + reload every 5–10s** (`wwgjg5jd`, `dev/backlog`)
- [ ] **Channel `liveState` shows "Offline" while the channel is actually streaming** (`p21v1e44`, `dev/backlog`)
- [ ] **SRS `on_publish` retry loop × API rate limiter = permanent playout wedge** (`7d27ygyx`, `dev/backlog`)
- [ ] **Liquidsoap `pool/next` callback hot-loops (~9 req/s)** (`eq81jh4z`, `dev/backlog`)

## Tier C — Operator QA, Copy & Production Deploy Gates

- [ ] **Block the tusd hook path at the production proxy** (`wgmybc05`, `operator/waiting`) — verify prod Caddy blocks `/api/tusd/*` (or prod API runs with `TUSD_HOOK_SECRET`).
- [ ] **Select empty-state pattern direction for production rollout** (`wsxzze9d`, `operator/waiting`) — review `.mockups/design-system/empty-states/index.html` to unblock `pxpbjnh2`.
- [ ] **Pre-prod copy pass and sign-off: S/NC Studio client interest intake form** (`x10hvbyq`, `operator/waiting`) — finalize `/studio/inquire` copy, confirmation email, `/privacy` inquiry retention/deletion section + `PRIVACY_POLICY_VERSION` bump, and live SMTP test.
- [ ] **Site-wide public copy pass and brand-voice QA** (`13wwh50d`, `operator/waiting`) — settle `/privacy`, `/emissions` draft wording, `/` hero, `/join/$handle` explainer, co-op terminology, `FEATURE_LABELS` contradictions, and canonical domain (`s-nc.org` vs. `snc.coop`).
- [ ] **Prod verification: connect Animal Future Bandsintown API key and verify show sync** (`dw6y6dy6`, `operator/waiting`) — generate Animal Future's per-artist Bandsintown API key, connect under `/creators/animal-future/manage/calendar`, and verify live shows on Press, Creator profile, and Landing *Coming Up*.
- [ ] **Prod verification: SMTP relay, invites, show OTP, and follower notifications** (`2f9mb9mq`, `operator/waiting`).
- [ ] **UAT release/0.4.1 on Demo and ship to Production** (`k4gxetfq`, `operator/waiting`) — or roll forward into the January soft-launch release tag.
- [ ] *(Optional when studio assets are ready)* **Studio Landing Page Polish and Content Details** (`rzec0bke`, `dev/backlog`) — human-authored `/studio` marketing copy and studio photography; `/studio/inquire` already launches independently.
