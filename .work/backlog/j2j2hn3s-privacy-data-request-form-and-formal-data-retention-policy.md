---
id: "j2j2hn3s-privacy-data-request-form-and-formal-data-retention-policy"
title: "Privacy data-request form and formal data retention policy"
created: "2026-12-20T21:38:15Z"
updated: "2026-12-20T21:38:15Z"
stage: "backlog"
---
Surfaced during the 2026-12-20 operator copy pass on `/privacy`.

- Add a simple web form (linked from `/privacy`) for visitors and users to submit privacy, data-export, or deletion requests instead of relying solely on `mailto:admin@s-nc.org`.
- Research and implement formal data retention schedules (accounts, follower/consent suppression records, `studio_inquiries`, and server log rotation) and reflect them on `/privacy`.

Pointers: `apps/web/src/routes/privacy.tsx`, `packages/shared/src/consent.ts`, `apps/api/src/db/schema/studio.schema.ts`.
