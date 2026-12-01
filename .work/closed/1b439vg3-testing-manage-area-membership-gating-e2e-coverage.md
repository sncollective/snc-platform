---
id: "1b439vg3-testing-manage-area-membership-gating-e2e-coverage"
title: "Testing: manage area membership gating e2e coverage"
created: "2026-12-01T01:08:51Z"
updated: "2026-12-01T07:38:44Z"
workflow: "dev"
stage: "withdrawn"
domain: ["creators"]
---
Verify golden-path e2e coverage for the updated `beforeLoad` guard on `/creators/$creatorId/manage`: non-member non-admin receives AccessDeniedError, team members (owner/editor/viewer) get access, admin still bypasses membership check, and the "Manage" link visibility on the creator header matches the `canManage` flag.

The guard was changed from stakeholder/admin to team-membership OR admin in feature/release-0.2.2.

Relevant files: `apps/web/src/routes/creators/$creatorId/manage.tsx`, `apps/api/src/routes/creator.routes.ts`.

Forwarded from feature/release-0.2.2 (2026-04-11).
