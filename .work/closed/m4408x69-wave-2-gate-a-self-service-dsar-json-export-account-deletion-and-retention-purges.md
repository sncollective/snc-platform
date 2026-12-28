---
id: "m4408x69-wave-2-gate-a-self-service-dsar-json-export-account-deletion-and-retention-purges"
title: "Wave 2 Gate A: Self-service DSAR JSON export, account deletion, and retention purges"
created: "2026-12-28T05:34:53Z"
updated: "2026-12-28T21:52:03Z"
workflow: "dev"
surfaces: ["api","ui","docs"]
stage: "done"
kind: "epic"
domain: ["identity","community"]
---
## Intent

Wave 2 Gate A from `.research/studies/unified-compliance-and-security-control-catalogue.md` (`CTL-DATA-03..07, 09, 10`): implement self-service JSON data export (`GET /api/me/export`), self-service account deletion (`POST /api/me/delete` with re-authentication matching `docs/admin.md`), automated retention purges for old unsubscribed mailing-list rows and archived studio inquiries, and a jurisdiction-aware DSAR request/appeal log.

## Acceptance

- A1. Automated daily retention purges remove expired unsubscribed mailing-list rows (>90d), archived studio inquiries (>365d), and expired invite tokens (>30d), with aligned `/privacy` and ops docs.
- A2. Self-service `GET /api/me/export`, `POST /api/me/delete`, `/settings` Privacy & Data UI, and durable `privacy_requests` request/appeal log ship with full unit + live-Postgres integration tests and cross-family reviews.
