---
id: "9xyq6njw-minimal-launch-mode-routing-shared-what-we-offer-launch-landing-privacy-update-admin-ui-deploy-workflows-and-docs"
title: "Minimal launch mode routing, shared What We Offer, launch landing, privacy update, admin UI, deploy workflows, and docs"
created: "2026-12-21T15:33:16Z"
updated: "2026-12-21T17:54:17Z"
surfaces: ["code","ui","docs"]
stage: "done"
release: "0.5.0"
parent: "w3gap404-minimal-production-launch-mode-and-zero-friction-mailing-list"
kind: "story"
domain: ["community","studio","ops"]
depends_on: ["xezm94cm-mailing-list-schema-double-opt-in-and-unified-unsubscribe-api-admin-export-and-test-control-helper"]
---
# Minimal launch mode routing, shared What We Offer, launch landing, privacy update, admin UI, deploy workflows, and docs

## Intent

Deliver the web launch-mode switch (`VITE_LAUNCH_MODE`), minimal-mode routing and chrome, claim-free `/og/launch.png` share card, shared `"What we offer"` component (on both minimal `/` and full `/about`), temporary launch landing page + double-opt-in signup & `/mailing-list/confirm` UI, Privacy Policy & `/unsubscribe` updates, `/admin/mailing-list` UI, deploy workflow guards, and `docs/feature-flags.md` update per parent feature `w3gap404` (A1 web/deploy, A2, A3, A5 UI, A6, A7 web/docs).

## Acceptance

- **C2.1 (A1 web & deploy):**
  - `apps/web/src/vite-env.d.ts` declares `VITE_LAUNCH_MODE?: string`; `apps/web/src/lib/config.ts` exports `LAUNCH_MODE = parseLaunchMode(import.meta.env.VITE_LAUNCH_MODE)` and `isMinimalLaunchMode()`.
  - `.forgejo/workflows/deploy-prod.yml` validates `LAUNCH_MODE` (`minimal` or `full`, default `minimal`), writes `VITE_LAUNCH_MODE`, explicitly runs `set -a; source .env; set +a` before `bun run build`, and runs a post-deploy check waiting for `http://localhost:3001` readiness and asserting (when `LAUNCH_MODE=minimal`) that `/about` redirects and `/` includes `"Work with S/NC"` without `"Limited Cooperative Association"` or `"platform cooperative"`.
  - `.forgejo/workflows/deploy-demo.yml` writes `VITE_LAUNCH_MODE='full'`.
- **C2.2 (A2 routing, metadata, chrome):**
  - `beforeLoad` redirects in `minimal` mode: `/feed`, `/creators/` (index only, preserving `/creators/$creatorId/press` and `/creators/$creatorId/manage`), `/live`, `/about`, `/merch/`, `/merch/$handle`, `/pricing` → `/`; `/studio` → `/studio/inquire`.
  - `scripts/generate-og.mjs` adds a claim-free `launch` card generating `apps/web/public/og/launch.png` (`S/NC` · `"Signal to Noise Collective"` · `"Recording, production, and artist support services"`). `__root.tsx` and `index.tsx` serve `/og/launch.png` and pre-incorporation description in `minimal` mode.
  - Minimal chrome: `NavBar` renders `Studio Inquiry` (`/studio/inquire`) + `Emissions` (`/emissions`) and keeps them visible at mobile widths since `BottomTabBar` is hidden in `minimal` mode; `UserMenu` hides `Sign up` when logged out in `minimal` mode (keeps `Log in`); `Footer` renders `Emissions · Privacy` (omitting `About`) and drops bottom tab-bar clearance padding in `minimal` mode.
- **C2.3 (A3 shared What We Offer & LaunchLanding):**
  - `apps/web/src/components/about/what-we-offer.tsx` (+ `.module.css`) renders `"What we offer"` with the operator's approved copy for **For fans**, **For creators**, and **For industry professionals** using semantic CSS tokens only; rendered on both `LaunchLanding` (minimal `/`) and `apps/web/src/routes/about.tsx` (full `/about`).
  - `apps/web/src/routes/index.tsx` skips full-platform loader fetches in `minimal` mode and renders `LaunchLanding` (approved heading, pre-incorporation About summary, `<WhatWeOffer />`, `"Work with S/NC"` CTA → `/studio/inquire`, `<MailingListSignupForm />`).
- **C2.4 (A6 double-opt-in UI, Privacy Policy, Unsubscribe):**
  - `apps/web/src/components/landing/mailing-list-signup-form.tsx` (+ `.module.css`) uses `zod/mini`, explicit labels, consent checkbox from `CONSENT_TEXT_REGISTRY[CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION]` linking to `/privacy`, posts to `/api/mailing-list/subscribe`, and shows accessible `"Check your email to confirm your subscription."` confirmation.
  - `apps/web/src/routes/mailing-list/confirm.tsx` (+ `.module.css`, `robots: noindex`) reads `?token=...`, requires explicit `"Confirm subscription"` button click (`POST /api/mailing-list/confirm`), and handles confirmed / invalid-or-expired / failure states cleanly.
  - `apps/web/src/routes/privacy.tsx` adds the operator-approved Mailing list bullet under **What we collect** and includes `mailing list` under **Retention, choices, and deletion** (displaying bumped `PRIVACY_POLICY_VERSION = "2026-12-21"`).
  - `apps/web/src/routes/unsubscribe.tsx` broadens copy to cover both notification and mailing-list emails and includes `admin@s-nc.org` recovery instructions on invalid/expired/missing-token states.
- **C2.5 (A5 admin UI):** Add `"Mailing List"` to `ADMIN_NAV` (`apps/web/src/config/context-nav.ts`) and build `apps/web/src/routes/admin/mailing-list.tsx` (+ `.module.css`) with status counts (`active`, `pending`, `unsubscribed`), status filter, paginated table, per-row Unsubscribe & Delete actions with confirmation, and `"Export active CSV"` download button (labeled with sensitive-URL notice).
- **C2.6 (A7 tests & docs):** Unit tests for all new/modified routes, components, minimal-mode guards, and `color-leaks.test.ts` pass; `docs/feature-flags.md` documents `VITE_LAUNCH_MODE`; no em dashes in new public copy.

## Boundaries

- Owned paths: `scripts/generate-og.mjs`, `apps/web/**`, `.forgejo/workflows/{deploy-prod,deploy-demo}.yml`, `docs/feature-flags.md`.
- Do not modify `apps/api/`, `packages/shared/`, or `apps/e2e/` (owned by Child 1 and Child 3).

## Implementation notes

Delivered in `6432e134` on `main` (59 files). Every acceptance statement in C2.1 to C2.6 is implemented; the notes below record choices made inside the accepted intent, evidence, and what was carved out rather than repaired.

### Choices inside the accepted intent

- **What we offer on `/about`** renders as the first body section (after the lede, before Philosophy) in the page's showcase display face, the same face its sibling `h2`s use; card titles keep the parent display face, as the About page's own card titles do. The launch landing uses the same face as the full landing's sections and the editorial pages.
- **Tab-bar clearance.** Hiding `BottomTabBar` alone would have left a 56px band above the footer on mobile, because `.main-content`, the player and the upload indicator all reserve `--tab-bar-height`. The root shell sets `--tab-bar-height: 0px` in minimal mode, and `Footer` additionally drops the clearance in its own class so its contract holds wherever it renders.
- **Narrow viewports.** In minimal mode the header keeps its two links at every width (gap 16px below 768px, icons hidden below 480px), so the 320px reflow minimum holds signed out and signed in.
- **Admin page** fetches client-side through a small `useAdminMailingList` hook (filter, keyset pages with a cursor trail, whole-list counts), following the simulcast admin page rather than a route loader, so the list stays accurate after each action. Unsubscribe and delete use two `ConfirmDialog`s so each dialog's title is static. The export fetches the CSV and saves it as a file instead of navigating, so a failed or expired session is reported in the page rather than downloaded as a "CSV" of JSON.
- **Signup form** keeps its button label stable and announces progress through the always-mounted `role="status"` region (the unsubscribe page's pattern), moves focus to the confirmation that replaces the form, and sets `aria-invalid` on fields with errors.

### Evidence

- `bun run --filter @snc/web test`: 232 files, 2567 tests pass (121 new; includes `color-leaks`). Typecheck, `platform-lint` (no new violations) and `doc-links` (571 references) pass. `@snc/shared` and `@snc/api` unit suites pass unchanged.
- **Real build.** `VITE_LAUNCH_MODE=minimal bun run --filter @snc/web build`, served locally: `/feed`, `/creators`, `/live`, `/about`, `/merch`, `/merch/$handle`, `/pricing` answer `307` to `/`; `/studio` answers `307` to `/studio/inquire`; direct links answer `200`; `/creators/$id/press` answers `404` for an unknown creator (no launch guard on the parent route); `/` SSR HTML contains the approved copy and none of `Limited Cooperative Association`, `platform cooperative`, `Sign up`, an About link or the tab bar; head carries `og/launch.png`.
- **Deploy guard.** The `deploy-prod.yml` check block, extracted verbatim and run against that build, passes; against fake services it fails and calls rollback for each wrong surface (full build under `minimal`, landing without the CTA, incorporation copy, cooperative claim, web never up) and skips the assertions under `full`. The `LAUNCH_MODE` `case` passes `minimal`/`full` and exits 1 on `Minimal`, `MINIMAL`, `staging`, `true`, blank, before the `.env` patch is written; a valid mode writes `VITE_LAUNCH_MODE='<mode>'`. `load_build_env` exports the value to a child process under `bash -euo pipefail` and stops the deploy when `.env` is missing. Both workflows parse and every embedded script passes `sh -n` and `bash -n`.
- **Visual.** `launch.png` reviewed (S/NC mark, "Signal to Noise Collective", services line, `s-nc.org`, 1200x630). Chromium layout audit at 320, 360, 375, 390, 430, 767, 768 and 1280px: no horizontal overflow, both links inside the header, no tab bar, `--tab-bar-height` 0px, footer `padding-bottom` 24px; signed-in header at 320px fits (9px and 8px gaps). Screenshots of minimal `/` at 360 and 1280px and of full `/about` reviewed. Chromium reports `h1`/`h2` in Fraunces and card `h3`s in the parent display face.

### Carved out (pre-existing, not repaired here)

- `apps/web/src/routes/about.tsx` and `privacy.tsx` each render a nested `<main>` inside the root layout's `<main id="main-content">`, which the UI brief forbids. Both predate this item and were left as they are.
- `workers/photo-treatment/tests/test_bridge.py::test_mismatched_content_digest_is_rejected_after_bounded_body_read` asserts a module-global lock is released right after an HTTP response; it failed in the full `bun run test:unit` run under load and passed 3 of 3 in isolation. No Python changed in this item.
- `docs/email.md` was updated although Boundaries lists only `docs/feature-flags.md`: this change made two of its assertions untrue (what `/unsubscribe` covers, and its only recovery path), and it now cross-references the admin page.

### Remaining

- The deploy check talks to `http://localhost:3001`, as the acceptance specifies. That port is documented for the local `web` process (README); the production `snc-web` unit is not in the repository, so the first production deploy confirms it (operator task `0gk25bh4`).
- Playwright coverage belongs to Child 3 (`q5smmdmy`).
