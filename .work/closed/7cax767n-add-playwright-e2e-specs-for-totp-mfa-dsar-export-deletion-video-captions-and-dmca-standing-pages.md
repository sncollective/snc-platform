---
id: "7cax767n-add-playwright-e2e-specs-for-totp-mfa-dsar-export-deletion-video-captions-and-dmca-standing-pages"
title: "Add Playwright E2E specs for TOTP MFA, DSAR export/deletion, video captions, and /dmca standing pages"
created: "2026-12-29T02:18:44Z"
updated: "2026-12-29T03:04:13Z"
workflow: "dev"
tags: ["review"]
surfaces: ["e2e","ui"]
stage: "done"
kind: "story"
domain: ["identity"]
---
## Intent

Add deterministic, self-cleaning Playwright E2E coverage for the new browser flows introduced across the compliance & security control waves: TOTP MFA enrollment/challenge/disable, active-session revocation, self-service DSAR JSON export & password-gated account deletion, creator WebVTT captions upload/serving/removal, `/dmca` WCAG 2.2 AA sweep + minimal-launch-mode parity, and `/privacy` local-preference reset.

## Acceptance

- A1. `apps/e2e/tests/account-security-privacy.spec.ts`: registers a dedicated ephemeral test account (cleaned up completely by self-service account deletion at the end — zero leaked user rows in DB!) and proves end-to-end in a real browser:
  - TOTP MFA enrollment in `/settings` (extracting secret from manual setup key/URI, computing RFC 6238 TOTP via `node:crypto` with zero new deps), viewing backup codes, logging out, signing back in through the `/login` TOTP 2FA challenge, and disabling 2FA cleanly.
  - "Sign out everywhere" session revocation in `/settings` returning the user to unauthenticated state.
  - Self-service DSAR JSON export download in `/settings` (asserting real download JSON contains the user's email and excludes password/secret/token fields).
  - Self-service account deletion dialog in `/settings` (password + confirmation phrase), asserting session clearance and that subsequent login with those credentials fails.
- A2. `apps/e2e/tests/content-captions.spec.ts`: under `auth/stakeholder.json` + `acquireSharedStateLock("maya-manage-content", ...)`, creates a draft video (cleaning it up in `finally`), uploads a valid `.vtt` caption file via `CaptionsEditSection`, verifies `GET /api/content/:id/captions` serves `200` `text/vtt` containing `WEBVTT`, updates caption language and saves, verifies persistence after reload, removes captions and confirms `404`, with zero console/page errors.
- A3. Standing legal/policy E2E & axe-core sweep:
  - Add `"/dmca"` to `PUBLIC_ROUTES` in `apps/e2e/tests/accessibility.spec.ts` (swept by `@axe-core/playwright` in light + dark, desktop + mobile).
  - Verify `/dmca` renders cleanly in both full and minimal launch modes (including `/terms` → `/dmca` and footer `DMCA` link) and `/privacy` "Reset local preferences" updates its live status region cleanly.
  - Update `ROUTES` default in `apps/e2e/scripts/capture-screens.mjs` to include `/about`, `/privacy`, `/terms`, `/accessibility`, and `/dmca`.
- A4. All new and modified Playwright specs pass cleanly against the local staging stack (`E2E_SUITE=main` and `E2E_SUITE=minimal`), plus `bun run --filter @snc/e2e typecheck` (if configured) / `platform-lint` / `doc-links` pass.
