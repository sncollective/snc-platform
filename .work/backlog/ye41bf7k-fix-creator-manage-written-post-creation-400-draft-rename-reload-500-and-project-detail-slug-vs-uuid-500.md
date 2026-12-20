---
id: "ye41bf7k-fix-creator-manage-written-post-creation-400-draft-rename-reload-500-and-project-detail-slug-vs-uuid-500"
title: "Fix Creator Manage Written Post creation 400, draft rename reload 500, and Project Detail slug-vs-UUID 500"
created: "2026-12-20T03:39:27Z"
updated: "2026-12-20T03:39:27Z"
stage: "backlog"
---
Surfaced by full-app QA sweep (`80vmy3sx` / Probe 2):
- `Create New -> Written Post` on `/creators/:id/manage/content` (`US-16`) submits `POST /api/content` without `body`, failing with HTTP `400` (`Body is required for written content`) and swallowing the error silently so creators cannot create written posts via UI.
- Renaming and saving a content draft leaves the browser on the stale slug URL (`/untitled-audio`), crashing with HTTP `500` on reload (`US-16`).
- Clicking any created project on `/creators/:id/manage/projects` (`US-22`) crashes with HTTP `500` because the detail route loader passes the project slug to UUID-only `GET /api/projects/:id` (`400 VALIDATION_ERROR`).
- Add Playwright E2E coverage for Written Post create/rename/reload/delete and Creator Project create/open/task/delete lifecycles.
