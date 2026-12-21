---
id: "9xyq6njw-minimal-launch-mode-routing-shared-what-we-offer-launch-landing-privacy-update-admin-ui-deploy-workflows-and-docs"
title: "Minimal launch mode routing, shared What We Offer, launch landing, privacy update, admin UI, deploy workflows, and docs"
created: "2026-12-21T15:33:16Z"
updated: "2026-12-21T15:33:16Z"
surfaces: ["code","ui","docs"]
stage: "implementing"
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
