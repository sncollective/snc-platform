---
id: "jhxdg2ap-support-cc-or-multiple-recipients-for-studio-inquiry-notifications"
title: "Support CC or multiple recipients for Studio inquiry notifications"
created: "2026-12-20T19:29:54Z"
updated: "2026-12-20T19:29:54Z"
stage: "backlog"
---
Surfaced during the 2026-12-20 operator copy pass (`x10hvbyq`).

Currently `STUDIO_INQUIRY_EMAIL` in `apps/api/src/config.ts` validates a single email address (`booking@s-nc.org`). Support optional CC (e.g. `STUDIO_INQUIRY_CC=studio@s-nc.org`) or multiple recipient addresses on outbound Studio inquiry notification emails.

Pointers: `apps/api/src/config.ts`, `apps/api/src/routes/studio-inquiries.routes.ts`, `apps/api/src/email/send.ts`.
