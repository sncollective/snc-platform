---
id: "fjce28b3-return-clean-404-and-fallback-states-instead-of-500-on-unknown-content-invalid-invite-token-and-unknown-live-channel"
title: "Return clean 404 and fallback states instead of 500 on unknown /content/*, invalid /invite/:token, and unknown /live?channel="
created: "2026-12-20T03:39:24Z"
updated: "2026-12-20T03:55:43Z"
stage: "implementing"
tags: ["bug","review"]
surfaces: ["ui","e2e"]
release: "0.5.0"
kind: "story"
domain: ["content","identity","streaming"]
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probes 1, 2, 3):
- Unknown public content URLs (`/content/:creatorSlug/:contentSlug` and `/content/:contentId`) return HTTP `500 Something went wrong` instead of HTTP `404` (`US-03`). Existing `apps/e2e/tests/content-detail.spec.ts:40-49` masked this via `.or(getByText(/error/i))` matching `"An unexpected error occurred"`.
- Signed-in `/invite/:token` returns HTTP `500 Something went wrong` for invalid/expired/used tokens (`US-11`) because `apps/web/src/routes/invite/$token.tsx` loader does not catch `ApiServerError`.
- Unknown `?channel=<id>` on `/live` (`US-06`) renders a blank void while the `<select>` displays option 0 (`S/NC TV`) and leaves the URL stuck on the bad query param (`apps/web/src/routes/live.tsx:312`).
- Strengthen Playwright E2E assertions to require exact `404` / graceful error states and add coverage for `/invite/:token` and `/live?channel=unknown`.

## Acceptance

- [ ] Unknown public content URLs (`/content/:creatorSlug/:contentSlug` and `/content/:contentId`) render a clean 404 Not Found state with HTTP 404 status (never HTTP 500 `"Something went wrong"`).
- [ ] Signed-in `/invite/:token` catches `ApiServerError` in `apps/web/src/routes/invite/$token.tsx` loader and renders a graceful invalid/expired/used invite state instead of HTTP 500.
- [ ] Unknown `?channel=<id>` on `/live` (`apps/web/src/routes/live.tsx`) displays a clear channel-not-found / fallback state (or cleanly falls back to the active default channel with synchronized URL and player) instead of rendering a blank void with mismatched `<select>` and stale URL query param.
- [ ] Strengthen `apps/e2e/tests/content-detail.spec.ts` (removing `.or(getByText(/error/i))` masking) and add unit + Playwright E2E tests covering unknown `/content/*`, invalid signed-in `/invite/:token`, and unknown `/live?channel=`.
- [ ] Commit product changes on the item branch with `Item: fjce28b3` in the commit trailer; do not edit `.work/` files inside the worktree.
