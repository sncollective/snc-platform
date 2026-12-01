---
id: "c0z9vgfa-manage-area-access-model-docs-coverage-check"
title: "Manage Area Access Model — Docs Coverage Check"
created: "2026-12-01T01:07:34Z"
updated: "2026-12-01T07:38:51Z"
workflow: "dev"
stage: "withdrawn"
domain: ["identity"]
---
Check docs coverage for the updated manage area gating: team membership OR admin (not stakeholder). The stakeholder role is now governance-only, no longer a manage gate. Cover `canManage` semantics in API responses.

Relevant files: `apps/web/src/routes/creators/$creatorId/manage.tsx`, `apps/api/src/routes/creator.routes.ts`.

Forwarded from feature/release-0.2.2 (2026-04-11). Target audience: developers reviewing agent work or contributing manually.
