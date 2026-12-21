---
id: "z7fytf1f-remove-emissions-from-minimal-launch-mode"
title: "Remove Emissions from minimal launch mode"
created: "2026-12-21T19:36:01Z"
updated: "2026-12-21T20:18:10Z"
tags: ["review"]
surfaces: ["ui","e2e","docs"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["ops","emissions"]
---
# Remove Emissions from minimal launch mode

## Intent

Drop `/emissions` from the pared-down Production minimal launch surface (`VITE_LAUNCH_MODE=minimal`) per operator direction (2026-12-21): redirect `/emissions` to `/` and remove `Emissions` from the minimal top nav and footer, while keeping `/emissions` live on Demo and local development (`full` mode).

## Acceptance

- **A1 — Minimal-mode `/emissions` redirect:** When `VITE_LAUNCH_MODE=minimal`, `apps/web/src/routes/emissions.tsx` redirects cleanly to `/` via `beforeLoad` (SSR `307` and client navigation). In `full` mode, `/emissions` continues rendering its standing-copy page unchanged.
- **A2 — Minimal nav and footer chrome:** When `VITE_LAUNCH_MODE=minimal`:
  - `MINIMAL_NAV_LINKS` in `apps/web/src/config/navigation.ts` contains only `Studio Inquiry` (`/studio/inquire`), removing `Emissions`.
  - `apps/web/src/components/layout/footer.tsx` renders only `Privacy` (`/privacy`) in the minimal footer link row (removing `Emissions` and `About`).
  - Full-mode navigation and footer (`About · Emissions · Privacy`) remain unchanged.
- **A3 — Deploy guard, docs, and minor review polish:**
  - `.forgejo/workflows/deploy-prod.yml` post-deploy minimal-mode check also verifies `/emissions` redirects (3xx) alongside `/about`.
  - `docs/feature-flags.md` reflects `/emissions` redirecting to `/` in minimal mode and removed from minimal nav/footer.
  - Fold in two small non-blocking observations from parent feature review: avoid empty `aria-describedby=""` on `apps/web/src/components/landing/mailing-list-signup-form.tsx` (use `undefined` when no field error is present), and update the stale `60 session lookups` comment in `apps/e2e/playwright.config.ts`.
- **A4 — Verification:** Updated web unit tests (`minimal-launch-mode.test.tsx`, `minimal-chrome.test.tsx`, `navigation.test.ts`, `emissions.test.tsx`) and Playwright E2E (`apps/e2e/tests/minimal-launch-mode.spec.ts`: move `/emissions` into `HOME_REDIRECTS`, use `/privacy` as the active starting route in the history-entry redirect test, assert minimal header has only `Studio Inquiry` and minimal footer has only `Privacy`) pass alongside `tests`, `platform-lint`, `doc-links`, and `e2e`.

## Boundaries

- Keep `/emissions` completely active in `full` mode (Demo and local development) and keep `apps/e2e/tests/feature-gates.spec.ts` passing against full staging (`:3082`).
- Do not modify `apps/api/` or `packages/shared/`.

## Implementation notes

Delivered in `e7b02610` on `main` (13 files). Every acceptance statement in A1–A4 is implemented and proven locally; the notes below record the choices made inside the accepted intent, the evidence and its limits, and what was carved out rather than repaired.

### Choices inside the accepted intent

- **Route guard.** `apps/web/src/routes/emissions.tsx` gains the same `beforeLoad` shape as `/about` and the other gated pages (`if (isMinimalLaunchMode()) throw redirect({ to: "/" })`), placed first so it runs before `head` and the component; the route has no loader, so there is nothing further to skip. The page component and its meta are untouched, which is what keeps `full` mode rendering the standing copy unchanged.
- **Nav.** `MINIMAL_NAV_LINKS` is now the single `Studio Inquiry` entry; the `Leaf` icon import went with the `Emissions` link. `ALL_NAV_LINKS` is untouched (the full-mode `About` entry still links out to `/emissions` from the page body).
- **Footer.** The minimal branch renders a bare `Privacy` anchor with no `·` separators; the full branch (`About · Emissions · Privacy`) is byte-for-byte unchanged. The JSDoc now says the minimal surface links Privacy only.
- **Deploy guard.** The single `/about` status check became a `for gated_path in /about /emissions` loop with the same 3xx set and the same `fail_launch_check` → `rollback` path. The workflow YAML parses, the quoted-heredoc remote script passes `bash -n`, and the loop was executed verbatim against a local `VITE_LAUNCH_MODE=minimal` Vite server (`/about → 307`, `/emissions → 307`, both `Location: /`).
- **Docs.** `docs/feature-flags.md`: five claims updated in place — the `emissions` flag row ("standing copy with no flag of its own; the minimal launch surface redirects it home"), the `minimal` surface list, the Redirects bullet, the Chrome bullet, and the "Where it is set" post-deploy verification sentence. `CHANGELOG.md` needed no edit (its Unreleased entries make no claim about Emissions in the minimal chrome), and `docs/user-stories.md` US-01 lists `/emissions` among the full platform's public pages, which stays true.
- **`aria-describedby`.** The three `clsx(<error> && "<id>")` calls on the signup form became `fieldErrors.x ? "<id>" : undefined`, so a clean field carries no attribute at all instead of `aria-describedby=""`. `clsx` stays for the `className` merges.
- **Playwright comment.** The `chromium-minimal` scheduling comment now states the general auth bucket as 60/min under the strict profile and 1,000/min under the e2e profile, which is what both the PM2 dev API (`ecosystem.config.cjs`) and CI's Playwright API run with.

### Changes to shared test support and existing tests

- No shared test support changed. `mailing-list-signup-form.test.tsx` gains one test, "describes a field by its error only while one is shown" (clean fields carry no `aria-describedby`; the invalid email field's attribute equals the rendered error element's `id`). Red against the pre-change form (`aria-describedby=""`), green with the fix.
- `minimal-launch-mode.test.tsx`: `emissions` moved from `DIRECT_LINK_ROUTES` to `HOME_REDIRECT_ROUTES`, which also gives it the `full`-mode "loads without redirecting" case for free.
- `minimal-chrome.test.tsx`: NavBar "links only the Studio inquiry form" (asserts the Emissions link is absent), `Emissions` added to the dropped-labels list, and the active-link test now asserts the inquiry link is inactive on `/` (the prior negative case was the Emissions link). Footer: "links Privacy alone" (About and Emissions absent) and the link row reads `^Privacy$`, so a stray separator would fail.
- `navigation.test.ts`: the minimal list `toEqual`s exactly one link; `Emissions` in the dropped labels; Studio Inquiry is inactive on `/emissions`.
- `emissions.test.tsx`: header comment only — the page is no longer "always-on"; its three assertions (`no loader / isFeatureEnabled / fetchApiServer`, attribution, canonical + og meta) still hold.
- `apps/e2e/tests/minimal-launch-mode.spec.ts`: `/emissions` moved from `ACTIVE_LINKS` to `HOME_REDIRECTS`; the history-entry test starts at `/privacy` and plants a `/emissions` entry, so the client bundle's own guard is proven for the newly gated page (the footer's `Privacy` is a plain anchor, so starting at `/privacy` directly avoids a hydration race); the chrome test asserts the header links only `Studio Inquiry` (+ `Log in`) and the footer only `Privacy`; the phone-viewport test drops `Emissions`.

### Evidence

- `bun run test:unit` (the `tests` check): all 6 suites green — shared 31 files / 904 tests, web 232 files / 2569 tests, api 181 files / 3138 tests, template-render 18, photo-treatment 78, scripts 48. `bun run typecheck` clean for all four workspaces. `platform-lint`: no new violations (19 baselined). `doc-links`: 576 references OK. `nextup validate`: ok. Pre-commit hooks passed with no bypass.
- `chromium-minimal` (targeted): 21/21 — `/emissions` answers SSR `307` with `Location: /` and the browser lands on the launch heading; the popstate-driven redirect from a `/emissions` history entry lands on the launch landing; header/footer chrome as above; phone viewport.
- `feature-gates.spec.ts` on `chromium` + `mobile` against full staging (`:3082`): 11/11, including `/emissions renders its standing stance page`.
- Full `bash scripts/check-e2e.sh` (the `e2e` check): 32 spec files, 234 tests across `setup`/`chromium`/`mobile`/`chromium-playout`/`chromium-minimal`, 0 failed, 3.0 min.
- The deploy loop, run verbatim against a local minimal Vite server: `/about → 307`, `/emissions → 307`, `/` renders the launch landing with no incorporation copy; the served HTML links no `/emissions` anywhere.

### Carved out (pre-existing, not repaired here)

- **E2E harness ordering flake (new finding).** The first full `check-e2e.sh` run failed exactly one test, `chromium-minimal › a history entry for a gated page lands on the launch landing`, with the URL stuck at `/emissions`. The retained trace shows 31× `net::ERR_NETWORK_CHANGED` during `page.goto("/privacy")` — the page's JS never loaded, so no hydrated router existed to run `beforeLoad` on the popstate — and `snc-liquidsoap` restarted at 19:54:33Z, about 20 s before the failure. `chromium-minimal` and `chromium-playout` both depend only on `setup`/`chromium`/`mobile`, so in a full run the playout-restart specs can run concurrently with the minimal project: the failure mode `playwright.config.ts` already documents for parallel workers. The named test passed on a targeted rerun (1.7 s) and the second full run was green. The pre-change `/about` variant of this test fails identically under these conditions, so it is not this change's defect. Proposed focused fix for a follow-up bug: add `chromium-playout` to `chromium-minimal`'s `dependencies`, so the minimal project runs after the container restarts (at the cost of being skipped when playout fails, as `chromium-playout` already is when the desktop suites fail).
- **Two load-sensitive unit flakes**, both in files this item does not touch, both green in isolation with this change and on clean `HEAD`: `apps/web/tests/unit/routes/admin/mailing-list.test.tsx › reports a failed action in the page and closes the dialog` (`Unable to find role="alertdialog"`, an Ark UI dialog timing issue — one failure in the first full run and one in the first isolated rerun right after, then 3/3 green) and `workers/photo-treatment/tests/test_bridge.py › test_mismatched_content_digest_is_rejected_after_bounded_body_read` (`_BRIDGE_SLOT` still locked at the assertion, a slot-release race). The second full `test:unit` was green across all 6 suites.

### Remaining

- CI has not run this change. The deploy workflow's remote loop is proven locally only (YAML parsed, heredoc body `bash -n` clean, loop executed against a local minimal server); the Forgejo runner's BusyBox-side script is unchanged.
- Production verification after deploy is operator work; the post-deploy check now enforces the `/emissions` redirect itself and rolls back otherwise.
