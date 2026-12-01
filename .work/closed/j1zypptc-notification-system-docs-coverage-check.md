---
id: "j1zypptc-notification-system-docs-coverage-check"
title: "Notification System — Docs Coverage Check"
created: "2026-12-01T01:07:35Z"
updated: "2026-12-01T07:38:53Z"
workflow: "dev"
stage: "withdrawn"
domain: ["community"]
---
Check docs coverage for the follows vs subscribers audience model, preferences schema (per user/event/channel), pg-boss dispatch pipeline, go-live integration, and SMTP requirement for email delivery.

Relevant files: `apps/api/src/services/notification-dispatch.ts`, `apps/api/src/services/follows.ts`, `apps/api/src/jobs/handlers/notification-send.ts`.

Forwarded from feature/release-0.2.2 (2026-04-11). Target audience: developers reviewing agent work or contributing manually.
