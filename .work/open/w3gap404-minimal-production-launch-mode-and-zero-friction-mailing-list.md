---
id: "w3gap404-minimal-production-launch-mode-and-zero-friction-mailing-list"
title: "Minimal production launch mode and zero-friction mailing list"
created: "2026-12-21T12:00:25Z"
updated: "2026-12-21T12:00:25Z"
tags: ["design-review","security"]
surfaces: ["code","schema","api","ui","e2e","docs"]
stage: "designing"
release: "0.5.0"
kind: "feature"
domain: ["community","studio","ops"]
---
# Minimal production launch mode and zero-friction mailing list

## Intent

Pare down the Production (`s-nc.org`) public surface to a small, honest launch footprint so the refreshed look and feel, Studio client interest form (`/studio/inquire`), and mailing-list capture can ship while the legal entity and bank account are being finalized — without deleting or breaking any full-platform functionality on Demo (`demo.s-nc.org`) or local development, where founders continue iterating on copy and features.

## Acceptance

- **A1 — Launch-mode configuration (`minimal` vs `full`):** A single build/runtime mode switch (`VITE_LAUNCH_MODE`, defaulting to `full` when unset so local dev and Demo remain the full platform; set to `minimal` in `.forgejo/workflows/deploy-prod.yml`) controls the pared-down public surface. No full-platform routes, APIs, or components are removed.
- **A2 — Minimal-mode routing and navigation chrome:** When `VITE_LAUNCH_MODE=minimal`:
  - `/feed`, `/creators` (index listing), `/live`, `/about`, `/merch`, and `/pricing` redirect cleanly to `/`.
  - `/studio` redirects cleanly to `/studio/inquire`.
  - Direct links remain active: `/` (launch landing page), `/studio/inquire`, `/emissions`, `/privacy`, `/unsubscribe`, `/creators/$handle/press`, and `/join/$handle`, along with internal/authenticated surfaces (`/login`, `/register`, `/forgot-password`, `/studio/inquiries`, `/admin/*`, `/manage/*`, `/settings/*`, and Seafile OIDC).
  - Desktop top navigation shows only minimal public links (`Studio Inquiry` → `/studio/inquire`, `Emissions` → `/emissions`, plus auth/account controls); the mobile bottom tab bar is hidden so dead tabs are not exposed; the footer shows `Emissions · Privacy` (omitting `About`) alongside copyright and license links.
- **A3 — Shared "What we offer" section and temporary launch landing page:**
  - A shared `"What we offer"` component organized into three operator-authored subsections — **For fans**, **For creators**, and **For industry professionals** — renders on both the `minimal`-mode landing page (`/`) and the `full`-mode `/about` page (preserving Demo's current `/about` incorporation copy).
  - In `minimal` mode, `/` renders the operator-authored pre-incorporation About summary, the `"What we offer"` section, a direct CTA to `/studio/inquire`, and the mailing-list signup form, skipping unnecessary full-platform loader fetches (`creators`, `content`, `plans`, `streaming`, `events`).
- **A4 — Zero-friction mailing-list schema and public API:**
  - New `mailing_list_subscribers` table in Drizzle schema with a `drizzle-kit`-generated migration storing normalized email, name, versioned consent metadata (`PRIVACY_POLICY_VERSION` and a new `CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION` in `@snc/shared`), subscription status, and timestamps.
  - Public `POST /api/mailing-list/subscribe` endpoint (rate-limited, strict Zod input validation, explicit literal `consent: true` required, idempotent/re-subscribable without leaking whether an email was previously registered).
  - Authenticated/signed one-click unsubscribe path (RFC 8058 + `/unsubscribe` web confirmation) so subscribers can opt out cleanly without signing in and without unauthenticated email-guessing deletion.
- **A5 — Admin mailing-list view and CSV export:**
  - Admin-only API endpoint(s) and `/admin` UI view listing subscriber counts/entries and providing a CSV export (RFC 4180 compliant and CSV-formula-injection safe).
- **A6 — Launch landing mailing-list signup UI:**
  - Accessible form on the `minimal`-mode landing page capturing name, email, and required consent checkbox (linking to `/privacy` and using the shared consent text constant), with validation, pending state, clear confirmation state, and error handling.
- **A7 — Verification and documentation:**
  - Passing `@snc/shared`, `@snc/api` (unit + live PostgreSQL integration), `@snc/web` (including `color-leaks`), migration validation, Playwright E2E checks covering minimal-mode redirects + mailing-list signup, and updated `docs/feature-flags.md` documenting `VITE_LAUNCH_MODE`.

## Boundaries

- **Demo stays full:** `deploy-demo.yml` and local dev continue running the full platform (`VITE_LAUNCH_MODE=full`), including `/about` with its current incorporation wording plus the new shared `"What we offer"` section.
- **Out of scope here:** Multi-channel cadence/SMS preferences, `/join` preference expansion, and Studio inquiry → pre-filled follower account handoff remain in the parked backlog item `dh01frcm` (*Platform updates zine signup and /join follow preference expansion*).
- **No premature legal claims on Prod:** `/about` is intentionally redirected to `/` in `minimal` mode because the Colorado LCA/PBC incorporation details are not yet filed; the temp Prod landing page uses only accurate pre-incorporation copy.
- **Operator copy dependency:** The final wording for the temp Prod **About summary** and the three **"What we offer"** subsections (**For fans**, **For creators**, **For industry professionals**) is being authored by the operator. `designing` and its cross-family `design` review can proceed immediately; the UI copy slice incorporates the operator's approved wording before closing.

## Context

- Operator decision (2026-12-21): pare down `s-nc.org` to a minimal launch footprint (landing page + `/studio/inquire` + zero-friction mailing list + `/emissions` + `/privacy` + direct EPK/join links + `/admin`) so `0.5.0` visual polish and studio intake can ship while legal entity incorporation and banking are finalized, while keeping `demo.s-nc.org` as the full platform for founder copy iteration.
- Related items: `npw6hzvb` (UAT `release/0.5.0` on Demo and ship `v0.5.0` to Production), `dh01frcm` (parked zine/cadence/SMS follow preference expansion).
