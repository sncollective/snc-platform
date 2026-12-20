---
id: "fjce28b3-return-clean-404-and-fallback-states-instead-of-500-on-unknown-content-invalid-invite-token-and-unknown-live-channel"
title: "Return clean 404 and fallback states instead of 500 on unknown /content/*, invalid /invite/:token, and unknown /live?channel="
created: "2026-12-20T03:39:24Z"
updated: "2026-12-20T03:39:24Z"
stage: "backlog"
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probes 1, 2, 3):
- Unknown public content URLs (`/content/:creatorSlug/:contentSlug` and `/content/:contentId`) return HTTP `500 Something went wrong` instead of HTTP `404` (`US-03`). Existing `apps/e2e/tests/content-detail.spec.ts:40-49` masked this via `.or(getByText(/error/i))` matching `"An unexpected error occurred"`.
- Signed-in `/invite/:token` returns HTTP `500 Something went wrong` for invalid/expired/used tokens (`US-11`) because `apps/web/src/routes/invite/$token.tsx` loader does not catch `ApiServerError`.
- Unknown `?channel=<id>` on `/live` (`US-06`) renders a blank void while the `<select>` displays option 0 (`S/NC TV`) and leaves the URL stuck on the bad query param (`apps/web/src/routes/live.tsx:312`).
- Strengthen Playwright E2E assertions to require exact `404` / graceful error states and add coverage for `/invite/:token` and `/live?channel=unknown`.
