---
id: "ye41bf7k-fix-creator-manage-written-post-creation-400-draft-rename-reload-500-and-project-detail-slug-vs-uuid-500"
title: "Fix Creator Manage Written Post creation 400, draft rename reload 500, and Project Detail slug-vs-UUID 500"
created: "2026-12-20T03:39:27Z"
updated: "2026-12-20T03:55:47Z"
stage: "implementing"
tags: ["bug","review"]
surfaces: ["api","ui","e2e"]
release: "0.5.0"
kind: "story"
domain: ["content","creators"]
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probe 2):
- `Create New -> Written Post` on `/creators/:id/manage/content` (`US-16`) submits `POST /api/content` without `body`, failing with HTTP `400` (`Body is required for written content`) and swallowing the error silently so creators cannot create written posts via UI.
- Renaming and saving a content draft leaves the browser on the stale slug URL (`/untitled-audio`), crashing with HTTP `500` on reload (`US-16`).
- Clicking any created project on `/creators/:id/manage/projects` (`US-22`) crashes with HTTP `500` because the detail route loader passes the project slug to UUID-only `GET /api/projects/:id` (`400 VALIDATION_ERROR`).
- Add Playwright E2E coverage for Written Post create/rename/reload/delete and Creator Project create/open/task/delete lifecycles.

## Acceptance

- [ ] `Create New -> Written Post` on `/creators/:id/manage/content` succeeds (`201`) and opens the editor without failing HTTP 400 (and any API error surfaces visibly rather than swallowing silently).
- [ ] Renaming and saving a content draft updates the browser route/URL when the slug changes (or resolves by immutable content ID/updated slug) so reloading the edit page never crashes with HTTP 500.
- [ ] Clicking any created project on `/creators/:id/manage/projects` opens its detail view cleanly without HTTP 500 (resolving project slug properly via API or route loader rather than sending a slug to UUID-only `GET /api/projects/:id`).
- [ ] Add unit/API tests and Playwright E2E coverage for Written Post create/rename/reload/delete and Creator Project create/open/delete lifecycles.
- [ ] Commit product changes on the item branch with `Item: ye41bf7k` in the commit trailer; do not edit `.work/` files inside the worktree.
