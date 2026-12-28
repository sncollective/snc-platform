---
id: "m4408x69-wave-2-gate-a-self-service-dsar-json-export-account-deletion-and-retention-purges"
title: "Wave 2 Gate A: Self-service DSAR JSON export, account deletion, and retention purges"
created: "2026-12-28T05:34:53Z"
updated: "2026-12-28T05:34:53Z"
workflow: "dev"
surfaces: ["api","ui","docs"]
stage: "backlog"
kind: "feature"
domain: ["identity","community"]
---
## Intent

Wave 2 Gate A from `.research/studies/unified-compliance-and-security-control-catalogue.md` (`CTL-DATA-03..07, 09, 10`): implement self-service JSON data export (`GET /api/me/export`), self-service account deletion (`POST /api/me/delete` with re-authentication matching `docs/admin.md`), automated retention purges for old unsubscribed mailing-list rows and archived studio inquiries, and a jurisdiction-aware DSAR request/appeal log.
