---
id: "y7m784tn-qa-probe-3-auth-account-settings-calendar-governance-studio-triage-admin-and-gated-domains"
title: "QA Probe 3: Auth, account settings, calendar, governance, Studio triage, Admin, and gated domains"
created: "2026-12-20T03:03:53Z"
updated: "2026-12-20T03:41:37Z"
workflow: "qa"
stories: ["docs/user-stories.md"]
stage: "done"
parent: "80vmy3sx-full-application-exploratory-qa-sweep-for-release-0-5-0"
kind: "probe"
---
# QA Probe 3: Auth, account settings, calendar, governance, Studio triage, Admin, and gated domains

## Charter

### Persona & perspective
Cold outsider evaluating auth/account flows, public & governance calendar/projects, Studio triage inbox, Admin console, role boundaries, and feature-flagged domains (`docs/user-stories.md`: `US-09` – `US-13`, `US-23`, `US-24`, `US-26`, `US-29` – `US-32`) as:
1. An unauthenticated visitor and a newly registered throwaway user (`qa-probe3-<ts>@example.com`).
2. An ordinary subscriber (`pat@snc.demo` / `password123`) testing settings and `403` boundaries.
3. A platform admin / stakeholder (`admin@snc.demo` / `password123`) operating `/dashboard`, `/studio/inquiries`, `/governance/*`, `/admin`, and `/admin/creators`.

### Isolated target & external evidence directory
- **Target:** `http://localhost:3082` (Mailpit: `http://localhost:8025`)
- **External evidence directory:** `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3` (`scripts/`, `logs/`, `screenshots/`)
- **Product checkout (strictly read-only):** `/home/agent/projects/snc-platform`

### Journeys in scope
1. **Auth, password reset & invalid invite (`US-10`, `US-11`):** Exercise `/login` (bad credentials error + valid login + reload persistence + logout), `/forgot-password` (submit email + verify Mailpit reset email if sent + clean UI), and `/invite/invalid-token-probe` (graceful error, never 500).
2. **Account settings & notification preferences (`US-12`):** As `pat@snc.demo`, inspect `/settings` and `/settings/notifications` on desktop & mobile, light & dark. Verify human-readable event labels (no raw enum identifiers), styled pill toggles, toggle persistence across reload (restore original values).
3. **Permission boundaries (`US-13`):** As `pat@snc.demo` (non-member subscriber) and anonymously, verify `/admin`, `/admin/creators`, `/admin/playout`, `/admin/simulcast`, `/studio/inquiries`, `/governance`, and `/creators/maya-chen/manage` all render clean redirect or `403` Access Denied (never `500`).
4. **Public & governance calendar, projects & dashboard (`US-09`, `US-24`):** Visit `/calendar` and `/projects` publicly (desktop `1440×900` + mobile `390×844`, light & dark — check mobile responsiveness!); then as `admin@snc.demo`, inspect `/dashboard`, `/governance`, `/governance/calendar` (including Timeline view), and `/governance/projects`.
5. **Studio triage inbox & Admin console (`US-23`, `US-26`):** As `admin@snc.demo`, inspect `/studio/inquiries`, `/admin`, and `/admin/creators` (pagination/Load more, creator list, role controls, zero console/API errors).
6. **Feature-flagged domains gated-off posture (`US-29` – `US-32`):** Verify `/merch`, `/pricing`, `/checkout/success`, `/checkout/cancel`, `/settings/subscriptions`, `/settings/bookings`, and `/api/merch` / `/.well-known/webfinger` behave cleanly per staging flags with zero broken links or 500s.

### Explicit bounds
- Hermetic only: do NOT test live Seafile SSO or live Stripe Checkout; route those to `### Needs prerequisites`.
- Non-destructive: do NOT delete/demote seeded users (`admin@snc.demo`, `maya@snc.demo`, `pat@snc.demo`, `jordan@snc.demo`) or seeded creators; restore any toggled preference on `pat`.
- Preserve Phase 1 (black-box outsider discovery + visual inspection of captured PNGs) BEFORE Phase 2 (oracle comparison against existing tests). Do NOT modify any files in `/home/agent/projects/snc-platform`.

## Findings

### Blockers

1. **Signed-in `/invite/:token` returns HTTP 500 error boundary for invalid/expired/used tokens (`US-11`)**
   - **Preconditions:** Signed in as `pat@snc.demo` (or visiting `/invite/invalid-token-probe` anonymously, getting redirected to `/login?returnTo=%2Finvite%2Finvalid-token-probe`, and signing in).
   - **Actions:** Navigate to `http://localhost:3082/invite/invalid-token-probe` and `http://localhost:3082/invite/00000000-0000-0000-0000-000000000000` on desktop (`1440×900`) and mobile (`390×844`) in light and dark themes.
   - **Expected:** Graceful invalid/expired/already-used invite error screen with clear guidance (never HTTP `500` or generic crash screen).
   - **Observed:** Direct navigation returns **HTTP 500** and renders the generic `500 Something went wrong — An unexpected error occurred. Please try again.` error boundary in all viewports/themes. Console logs an uncaught `ApiServerError: Invite is invalid, expired, or already used` from `RouteErrorBoundary` (hiding the actual cause from the user). Reconfirmed in fresh-state replay for both non-UUID and UUID-formatted invalid tokens.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j1b-auth-completion.json`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j-replays.json` (`replay1_invite500`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j1b-invite-invalid-signed-in-desktop-light.png`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j1b-invite-invalid-signed-in-mobile-dark.png`

2. **Public `/calendar`, `/projects`, and `/projects/:projectSlug` are inaccessible to public visitors (and `/dashboard` + `/governance/*` return `403` to `admin@snc.demo`) (`US-09`, `US-24`)**
   - **Preconditions:** (a) Unauthenticated visitor; (b) signed in as `pat@snc.demo` (no roles); (c) signed in as `admin@snc.demo` (`admin` role only, without `stakeholder`).
   - **Actions:** Visit `/calendar`, `/projects`, `/projects/test-slug` publicly, and visit `/dashboard`, `/governance`, `/governance/calendar`, `/governance/projects` as `admin@snc.demo`, `maya@snc.demo`, `jordan@snc.demo`, and `pat@snc.demo`.
   - **Expected:** Per `docs/user-stories.md` (`US-09`), unauthenticated visitors view public calendar events on `/calendar` and inspect public projects on `/projects` and `/projects/:projectSlug`. Per Charter item 4, `admin@snc.demo` can inspect `/dashboard` and `/governance/*` (or role expectations are aligned with `docs/user-stories.md`).
   - **Observed:** `GET /calendar` → `301 /governance/calendar`, `GET /projects` → `301 /governance/projects`, `GET /projects/test-slug` → `301 /governance/projects/test-slug`. Because `/governance` strictly requires `stakeholder`, unauthenticated visitors are redirected to `/login?returnTo=%2Fgovernance%2F...`, and both `pat@snc.demo` and `admin@snc.demo` (no `stakeholder` role) receive HTTP `403 Access denied` on `/dashboard` and `/governance/*`. Only `stakeholder` accounts (`maya@snc.demo`, `jordan@snc.demo`) can load them.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j4-calendar-projects-gov.json`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j-deep-probe.json` (`govAccessMatrix`, `userSessions`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j-replays.json` (`replay2_publicCalendarProjects`, `replay5_adminUsersAllPagesAndRoles`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j4-public-calendar-desktop-light.png`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j4-governance-desktop-dark.png`

### Usability

1. **`/governance/calendar` overflows horizontally by `+96px` on mobile (`390×844`) in Month and Timeline views (`US-24`)**
   - **Preconditions:** Signed in as a stakeholder (`maya@snc.demo`) at mobile viewport `390×844` (light and dark themes).
   - **Actions:** Open `/governance/calendar` in Month view and switch to Timeline view.
   - **Expected:** Zero horizontal page overflow (`scrollWidth <= 390px`); filter dropdowns and month navigation fit cleanly within the mobile viewport.
   - **Observed:** `document.documentElement.scrollWidth` is **`486px`** (`+96px` overflow) in both Month and Timeline views, light and dark. The three filter `<select>` controls sit in a `flex-wrap: nowrap` container (`_filterRow`), pushing `All projects` to `right: 486px` and `Next` to `right: 393px`.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j-replays.json` (`replay3_govCalendarMobileAndContrast.mobileMetrics`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j4b-governance-calendar-mobile-light.png`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j4b-gov-cal-timeline-mobile-light.png`

2. **`/governance/calendar` active `Month` / `Timeline` view-toggle button fails WCAG AA contrast on `:hover` in light and dark themes (`US-24`)**
   - **Preconditions:** Signed in as `maya@snc.demo` on `/governance/calendar` (`1440×900`, light and dark themes).
   - **Actions:** Click `Timeline` (leaving the pointer hovered over the active toggle button) and inspect button text vs background contrast.
   - **Expected:** Active toggle text maintains `>= 4.5:1` WCAG AA contrast on hover/focus in both light and dark modes.
   - **Observed:** `.toggleButton:hover { color: var(--color-text) }` overrides `.toggleButtonActive`'s `color: var(--color-on-accent)` while keeping `background: var(--color-accent)` — yielding **1.71:1** in dark mode and **3.09:1** in light mode.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j-replays.json` (`replay3_govCalendarMobileAndContrast`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/replay-gov-cal-timeline-desktop-dark.png`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/replay-gov-cal-timeline-desktop-light.png`

3. **`/admin/creators` renders four unstyled native browser `<button>` controls and hides row action buttons off-screen on mobile (`US-26`)**
   - **Preconditions:** Signed in as `admin@snc.demo` on `/admin/creators`, desktop (`1440×900`) and mobile (`390×844`), light and dark themes.
   - **Actions:** Inspect `Invite Creator`, `Create Creator`, `Create`, and `Cancel` buttons; inspect row action buttons (`Deactivate`, `Archive`) on mobile `390×844`.
   - **Expected:** All primary/secondary action buttons use design-system button styling; row actions remain usable on mobile.
   - **Observed:** `Invite Creator`, `Create Creator`, `Create`, and `Cancel` carry no CSS class (`className=""`) and render as raw OS-default grey buttons in both light and dark modes. On `390×844` mobile, the `<table>` (`scrollWidth: 504px` in `326px` container) pushes the entire `Deactivate` / `Archive` column off-screen with no scroll cue or card layout.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j-replays.json` (`replay4_adminCreatorsMobileClipAndButtons`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j5-admin-creators-desktop-dark.png`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j5b-admin-creators-mobile-light.png`

4. **Feature-flagged API routes remain mounted in staging while web UI gates `merch`, `subscription`, and `booking` OFF (`US-29` – `US-31`)**
   - **Preconditions:** Staging target `http://localhost:3082` where `merch`, `subscription`, `booking`, and `federation` are gated OFF on `web-staging`.
   - **Actions:** Request `GET /api/merch`, `GET /api/subscriptions/plans`, `GET /api/services`, `GET /.well-known/webfinger`, and `GET /ap/users/maya-chen`.
   - **Expected:** Disabled feature API route groups return HTTP `404` matching web gating.
   - **Observed:** Federation returns `404` on both layers, but `GET /api/merch` returns `503 MERCH_NOT_CONFIGURED` and `GET /api/subscriptions/plans` + `GET /api/services` return `200` (because `ecosystem.config.cjs` only sets `VITE_FEATURE_*="false"` on `web-staging`, not `FEATURE_*="false"` on `api`).
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j6-feature-gates.json`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j-replays.json` (`replay8_featureGateApi`)

5. **`/admin` Users console provides pagination (`Load more`) but no user search input (`US-26`)**
   - **Preconditions:** Signed in as `admin@snc.demo` on `/admin`.
   - **Actions:** Inspect `/admin` controls and paginate through users (`Load more`).
   - **Expected:** Per `US-26`, admins can paginate and search users.
   - **Observed:** `/admin` renders zero search inputs (unlike `/admin/creators` which has `Search creators...`), requiring repeated `Load more` clicks to find older accounts.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j-deep-probe.json` (`adminClean.users`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j5-admin-desktop-light.png`

6. **Minor visual distinction issue on `/settings/notifications` `Off` pill state and `/forgot-password` success CTA styling (`US-10`, `US-12`)**
   - **Preconditions:** Signed in as `pat@snc.demo` on `/settings/notifications`; completed password reset on `/forgot-password`.
   - **Actions:** Toggle `"Creator goes live"` `On` → `Off`; complete a password reset with a valid Mailpit code.
   - **Expected:** Clear visual distinction between `On` and `Off` beyond text alone; centered, non-underlined primary `Log in` button on password-reset success.
   - **Observed:** `Off` pill retains amber border in dark mode and near-identical beige fill in light mode; `/forgot-password` success `Log in` CTA is left-aligned and underlined with redundant `"Remember your password? Log in"` immediately below.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/replay-settings-notifications-off-desktop-dark.png`
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j1b-forgot-pw-success-desktop-light.png`

### Copy

1. **`/forgot-password` leaks technical `"OTP"` jargon and omits code-sent confirmation / resend guidance (`US-10`)**
   - **Preconditions:** Unauthenticated visitor on `/forgot-password` using registered throwaway account `qa-probe3-reset-1797736249197@example.com`.
   - **Actions:** Submit email (`Send reset code`), then submit an invalid code (`000000`) with matching passwords.
   - **Expected:** Confirmation that a 6-digit reset code was sent (plus resend/back action), and user-language error matching `"Reset code"`.
   - **Observed:** Transitions immediately to the reset-code form with no sent confirmation and no `Resend code` or `Back` action; invalid code displays `"Invalid OTP"`.
   - **Evidence:**
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/logs/j1b-auth-completion.json` (`forgot-password-otp-e2e`)
     - `/home/agent/.gemini/antigravity-cli/brain/938933c8-f99b-4250-8c26-a3db22b70ccf/scratch/qa-050-full-sweep/probe3/screenshots/j1b-forgot-pw-wrong-otp-desktop-light.png`

### Needs prerequisites

1. **Live Seafile SSO authentication (`US-25`):** Requires external Seafile instance and live OIDC redirect (verified `Files` menu link visibility only).
2. **Feature-flagged ON-states (`US-29` – `US-32`) & live Stripe/Shopify/Fediverse credentials:** Staging intentionally gates these domains OFF.
3. **Production SMTP relay delivery & `BETTER_AUTH_URL` (`US-10`, `US-11`):** Verified hermetically via Mailpit; live SMTP relay and production origin verification links require operator confirmation after deploy.

### Story candidates

1. **Clarify `admin` vs `stakeholder` governance access (`US-24` / `US-26`):** `admin@snc.demo` holds `admin` without `stakeholder` and gets `403` on `/dashboard` and `/governance/*`. Confirm whether `US-09` public calendar/projects are intentionally retired (stakeholder-only `/governance/*`) and whether admins without `stakeholder` should stay excluded.
2. **Account profile editing on `/settings` (`US-12`):** `/settings` currently exposes only `Appearance` and `Change password` (no display-name or avatar editor). Clarify whether `US-12` should match the current scope or whether account profile editing is a backlog feature.

### Test gaps

| Finding / Journey | Expected | Observed | Tested (Existing Suites) | Exact Oracle / Coverage Gap |
| --- | --- | --- | --- | --- |
| **`/invite/:token` invalid token (`US-11`)** | Graceful invalid/expired/used invite error; never HTTP `500`. | Signed-in `/invite/invalid-token-probe` returns HTTP `500` because `apps/web/src/routes/invite/$token.tsx` does not catch `ApiServerError` in `loader`. | API-only tests (`invite.routes.test.ts`); zero E2E or web unit tests for `routes/invite/$token.tsx`. | **Absent web route coverage.** Add loader unit test + E2E signed-in invalid-token assertion. |
| **Public `/calendar`, `/projects` (`US-09`) & `/dashboard` role boundary (`US-24`)** | `US-09` describes public access. | 301 to `/governance/*` (`stakeholder`-only). | `calendar.spec.ts` runs only as `stakeholder` on `/governance/calendar`; no anon `/calendar` or `/projects` test, no `admin`-only `/dashboard` test. | **Absent coverage & spec drift.** Reconcile `US-09` vs route redirects and add E2E assertions for the intended contract. |
| **`/governance/calendar` mobile overflow (`+96px`) (`US-24`)** | `scrollWidth <= 390px` at `390×844`. | `scrollWidth = 486px` (`flex-wrap: nowrap` on `.filterRow` in `calendar.module.css`). | `no-horizontal-scroll.spec.ts` checks only `/`, `/live`, `/creators`; `calendar.spec.ts` runs desktop-only without `scrollWidth` checks. | **Route omitted from responsive suite.** Add `/governance/calendar` (Month & Timeline) to `no-horizontal-scroll.spec.ts`. |
| **`/governance/calendar` active toggle hover contrast (`US-24`)** | `>= 4.5:1` WCAG AA contrast on hover. | `1.71:1` dark / `3.09:1` light (`.toggleButton:hover` specificity beats `.toggleButtonActive`). | `calendar.spec.ts` never clicks/hovers `Timeline`; `token-contrast.test.ts` checks static pairs only. | **Oracle blind to `:hover` specificity override.** Add Playwright hover-contrast assertion on active view toggle. |
| **`/admin/creators` unstyled buttons & mobile table overflow (`US-26`)** | Design-system buttons; usable mobile actions. | 4 unclassed `<button>` elements in `apps/web/src/routes/admin/creators.tsx`; mobile row actions clipped off-screen. | Zero Playwright E2E for `/admin/creators`; `creators.test.tsx` tests jsdom behavior only; `button-module-contract.test.ts` audits `manage/streaming.tsx` only. | **Absent E2E + narrow CSS contract test.** Add E2E for `/admin/creators` and extend button-class audit. |
| **Feature-flag API ↔ Web parity (`US-29` – `US-32`)** | Disabled features return `404` on API routes too. | Staging `web-staging` gates OFF while shared dev `api` leaves `merch`/`subscription`/`booking` mounted. | `feature-gates.spec.ts` checks only 3 web routes; integration test mocks `features` in-process. | **Boundary omitted in E2E.** Add API gate assertions and `/checkout/*` + `/settings/{subscriptions,bookings}` redirects to `feature-gates.spec.ts`. |
| **`/forgot-password` OTP flow (`US-10`)** | Clear sent confirmation, resend, non-jargon errors, clean CTA. | Functional via Mailpit, but leaks `"Invalid OTP"` and lacks confirmation/resend. | Zero E2E tests; `forgot-password.test.tsx` only tests initial guest render and mocks legacy `forgetPassword`. | **Absent E2E & outdated unit test.** Add Mailpit OTP reset E2E + update `forgot-password.test.tsx`. |
| **`/settings/notifications` reload persistence (`US-12`)** | Toggling persists across reload. | Works cleanly (minor visual distinction polish on `Off`). | `settings.spec.ts` asserts labels and button height only — never toggles or reloads. | **Oracle omits mutation & reload persistence.** Add toggle → reload → restore cycle to `settings.spec.ts`. |

### Verified clean

1. **Auth login, registration, reload persistence, and logout (`US-10`):** Desktop `1440×900` & mobile `390×844` (light & dark). Bad credentials return `401` with inline error; valid login redirects to `/feed`, persists across reload, and logs out cleanly; new registration creates account and dispatches Mailpit verification email; `/forgot-password` Mailpit OTP reset succeeds end-to-end; `0px` horizontal overflow.
2. **Account settings, notification preferences & creator follow/unfollow (`US-12`):** Desktop & mobile (light & dark). `/settings` and `/settings/notifications` render cleanly with human-readable labels (zero raw enums), `>=44px` pill toggles, keyboard `Space` support, reload persistence + clean restore, and creator follow/unfollow persistence.
3. **Permission boundaries (`US-13`):** Anonymous redirects to `/login?returnTo=...` and signed-in non-member (`pat@snc.demo`) HTTP `403 Access denied` screens (never `500`) verified across all 10 protected routes (`/admin`, `/admin/creators`, `/admin/playout`, `/admin/simulcast`, `/studio/inquiries`, `/governance`, `/governance/calendar`, `/governance/projects`, `/dashboard`, `/creators/maya-chen/manage`) on desktop & mobile, light & dark.
4. **Governance desktop Month view & Governance Projects (`US-24`):** Desktop `1440×900` light/dark `/governance/calendar` Month view + `New Event` + `Calendar Feed`, and desktop/mobile light/dark `/governance/projects` render cleanly with `0px` overflow and zero console/API errors.
5. **Studio triage inbox & Admin Users console (`US-23`, `US-26`):** Desktop & mobile (light & dark) `/studio/inquiries` (filter chips, detail view, triage controls) and `/admin` Users (role badges, `Load more`, responsive mobile cards) verified clean with `0px` overflow and zero console/API errors.
6. **Feature-flagged web routes & Federation gating (`US-29` – `US-32`):** Desktop & mobile (light & dark). `/merch`, `/merch/maya-chen`, `/pricing` show clean Coming Soon; `/checkout/*` and `/settings/{subscriptions,bookings}` redirect cleanly to `/` for anon and signed-in users; `/creators/maya-chen` makes zero `/api/merch` calls and hides Fediverse UI; `/.well-known/webfinger`, `/.well-known/nodeinfo`, and `/ap/users/maya-chen` return `404`.

## Triage

Every finding, test gap, story candidate, and prerequisite from Probe 3 (`y7m784tn`) is dispositioned below:

| Finding | Status | Disposition & Item |
| --- | --- | --- |
| Blocker #1 — Signed-in `/invite/:token` HTTP `500` on invalid/expired/used tokens | **New** | Routed to backlog story `fjce28b3` (*Return clean 404 and fallback states instead of 500 on unknown `/content/*`, invalid `/invite/:token`, and unknown `/live?channel=`*). |
| Blocker #2 + Story candidates #1–#2 — `/calendar` & `/projects` 301 to stakeholder-only `/governance/*` vs `US-09`, `admin` without `stakeholder` `403` on `/dashboard`/`/governance/*`, `/settings` scope (`US-12`), `/admin` user search (`US-26`) | **Product/spec clarification** | Surfaced to operator in sweep summary to confirm whether `docs/user-stories.md` should align with the current stakeholder-only `/governance/*` + Appearance/Password `/settings` scope or whether new dev items are desired; left unmutated pending operator confirmation. |
| Usability #1–#2 — `/governance/calendar` `+96px` mobile overflow (`.filterRow` `flex-wrap: nowrap`) & active `Month`/`Timeline` `:hover` WCAG AA contrast failure (`1.71:1` dark / `3.09:1` light) | **Existing** (enriched) | Enriched existing backlog item `erxy4jx6` (*Calendar page mobile responsive pass*) with exact CSS selectors, hover-contrast root cause, and responsive E2E requirements. |
| Usability #3 — `/admin/creators` 4 unstyled native `<button>` elements (`className=""`) & mobile table clipping row actions off-screen | **New** | Routed to backlog story `yht4g9g1` (*Fix `/admin/playout` queue position overlap, Escape focus and status labels, and `/admin/creators` unstyled buttons and mobile table*). |
| Usability #4 — Local staging `web-staging` gates `merch`/`subscription`/`booking` OFF while shared dev `api` leaves routes mounted | **Environment note** | Local dev `ecosystem.config.cjs` intentionally keeps dev API flags ON for `web` (`localhost:3001`) while `web-staging` (`localhost:3082`) tests gated UI; CI & production set both `FEATURE_*` and `VITE_FEATURE_*` together. Recorded in `qsgnb6rp` for locked-content web gating & E2E parity checks. |
| Usability #6 + Copy #1 — `/forgot-password` `"Invalid OTP"` jargon, missing sent confirmation/resend, left-aligned underlined success CTA, and `/settings/notifications` `Off` pill contrast | **New** | Routed to backlog story `qsgnb6rp` (*Fix `/manage/join` hydration mismatch, locked-content subscription-OFF 503 CTA, mobile Settings overflow, Press Editor clip, and Manage/Auth polish*). |
| Needs prerequisites — Live Seafile SSO (`US-25`), flagged ON-states (`US-29`–`US-32`), production SMTP relay | **Existing** | Tracked by existing operator verification tasks (`2f9mb9mq`, `hjwwcanr`, `npw6hzvb`) and feature-flag retirement milestones. |
| Test gaps | **Routed** | Folded into `fjce28b3`, `erxy4jx6`, `yht4g9g1`, and `qsgnb6rp`. |
