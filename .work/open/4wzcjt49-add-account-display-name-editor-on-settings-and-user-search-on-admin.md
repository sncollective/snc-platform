---
id: "4wzcjt49-add-account-display-name-editor-on-settings-and-user-search-on-admin"
title: "Add account display-name editor on /settings and user search on /admin"
created: "2026-12-20T06:03:20Z"
updated: "2026-12-20T06:03:20Z"
tags: ["review"]
surfaces: ["code","api","ui"]
stage: "implementing"
release: "0.5.0"
kind: "story"
domain: ["identity","creators"]
---
Deliver the two small `US-12` and `US-26` account/admin capabilities surfaced by the release/0.5.0 QA sweep so `/settings` and `/admin` match `docs/user-stories.md`.

## Acceptance
- [ ] `/settings` (`apps/web/src/routes/settings/index.tsx`) includes a Profile section showing the signed-in user's read-only email and an editable display name field saved via `authClient.updateUser({ name })` (matching the existing pattern in `apps/web/src/routes/join/$handle.tsx`), with trimmed non-empty validation, saving state, visible success confirmation, and accessible `role="alert"` error handling.
- [ ] `AdminUsersQuerySchema` (`packages/shared/src/schemas/admin.ts`) and `GET /api/admin/users` (`apps/api/src/routes/admin.routes.ts`) accept an optional trimmed `q` query parameter that filters users case-insensitively (`ilike` with escaped `%`, `_`, `\` wildcards) by `name` or `email`, composing cleanly with cursor pagination.
- [ ] `/admin` (`apps/web/src/routes/admin/index.tsx`) renders an accessible user search input (`type="search"` / clearable) that queries `/api/admin/users?q=...`, resets pagination on query change, and distinguishes empty search results (`"No users matching …"`) from an empty directory.
- [ ] Unit tests cover the `/settings` profile form (initial values, validation, save success, error alert), `GET /api/admin/users?q=` route filtering + wildcard escaping, and `/admin` search UI filtering & pagination reset.
- [ ] Commit product changes on the item branch with `Item: <prefix>` in the commit trailer; do not edit `.work/` files inside the worktree.
