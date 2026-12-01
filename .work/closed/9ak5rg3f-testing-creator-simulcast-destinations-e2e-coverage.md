---
id: "9ak5rg3f-testing-creator-simulcast-destinations-e2e-coverage"
title: "Testing: creator simulcast destinations e2e coverage"
created: "2026-12-01T01:08:49Z"
updated: "2026-12-01T07:38:40Z"
workflow: "dev"
stage: "withdrawn"
domain: ["streaming"]
---
Verify golden-path e2e coverage for the creator manage streaming page simulcast section: section is visible to owners, CRUD operations work, and cap enforcement is applied. Tests should confirm that non-owners do not see the simulcast section.

Relevant files: `apps/web/src/routes/creators/$creatorId/manage/streaming.tsx`, `apps/api/src/routes/streaming.routes.ts`.

Forwarded from feature/s-nc-tv (2026-03-31).
