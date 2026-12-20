---
id: "esvbp66g-playout-admin-ui-content-pool-header-count-vs-empty-list-mismatch"
title: "Playout admin UI — Content Pool header count vs empty list mismatch"
created: "2026-12-01T01:08:02Z"
updated: "2026-12-20T03:55:40Z"
workflow: "dev"
stage: "implementing"
domain: ["playout","streaming"]
tags: ["bug","integration","review"]
kind: "story"
surfaces: ["api","ui","e2e"]
release: "0.5.0"
---
Observed on http://localhost:3082 admin playout (S/NC Music tab). The Content Pool header reads **"Content Pool (3 items)"** but the list below shows **"No content in pool."** — contradictory state in the same view.

Three theories:
1. Two separate fetches (count vs list) with one succeeding and the other failing or filtered, no reconciliation on error
2. Count is cached / stale from a prior channel's pool; list is live and correctly empty for this channel
3. List filters items by some attribute (e.g. processing status) that excludes everything, while the count doesn't apply the same filter

Investigate the admin playout component's content pool fetch logic (`listContent` orchestrator method on the backend; how the frontend renders count vs items).

Scope: backend check whether `GET /channels/:id/content` + its count endpoint return consistent data, then audit the frontend render for the two-fetches / filter-drift pattern. Files likely: `apps/web/src/routes/admin/playout.tsx` and `apps/api/src/routes/playout-channels.routes.ts`.

Discovery: 2026-04-18 during `/review` of `streaming-callback-rate-limit`.

## Root cause isolated (QA Probe 1, `shw28mwt`)
- `GET /api/playout/channels/:channelId/content` returns HTTP `500 INTERNAL_ERROR` for any channel with played pool items (`last_played_at IS NOT NULL`) because `apps/api/src/services/playout/content-pool.ts:221` calls `row.lastPlayedAt?.toISOString()` on a string timestamp returned by raw `db.execute(sql...)` (unlike `createdAt` two lines below, which guards `instanceof Date`).
- `EditorialSurface` swallows the rejected `fetchChannelContent` call without an error alert and falls through to `"No content in pool"` directly beneath `"Content Pool (3 items)"`, breaking both the Content Pool list and `+ Add to Queue`.
- **Test gap:** Add a real-DB integration test for `listContent` with non-null `last_played_at`, a unit test asserting `EditorialSurface` displays an error banner on failed pool fetch, and Playwright E2E coverage for `/admin/playout`.

## Acceptance

- [ ] `GET /api/playout/channels/:channelId/content` succeeds (`200 OK`) when pool rows have non-null `last_played_at` timestamps returned as strings or `Date` objects from raw `db.execute(sql...)` (`apps/api/src/services/playout/content-pool.ts`).
- [ ] `EditorialSurface` (`apps/web/src/components/playout/`) renders an explicit error alert (not `"No content in pool"`) if fetching channel content fails, and renders populated pool items + working `+ Add to Queue` when it succeeds.
- [ ] Real-DB integration test verifies `listContent` returns items with non-null `last_played_at`, unit test verifies `EditorialSurface` error banner on rejected pool fetch, and Playwright E2E spec verifies `/admin/playout` displays populated Content Pool items without count/list mismatch.
- [ ] Commit product changes on the item branch with `Item: esvbp66g` in the commit trailer; do not edit `.work/` files inside the worktree.
