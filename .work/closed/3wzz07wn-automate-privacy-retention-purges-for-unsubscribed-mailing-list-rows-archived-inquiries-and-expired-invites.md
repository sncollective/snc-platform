---
id: "3wzz07wn-automate-privacy-retention-purges-for-unsubscribed-mailing-list-rows-archived-inquiries-and-expired-invites"
title: "Automate privacy retention purges for unsubscribed mailing-list rows, archived inquiries, and expired invites"
created: "2026-12-28T20:31:27Z"
updated: "2026-12-28T21:04:20Z"
workflow: "dev"
tags: ["review","security"]
surfaces: ["api","ui","docs"]
stage: "done"
parent: "m4408x69-wave-2-gate-a-self-service-dsar-json-export-account-deletion-and-retention-purges"
kind: "story"
domain: ["community"]
---
## Intent

Extend the daily `privacy/cleanup-expired-records` maintenance service (`apps/api/src/services/privacy-maintenance.ts`) so automated retention purges enforce the documented schedules for old unsubscribed mailing-list rows, archived studio inquiries, and expired invite tokens (`CTL-DATA-06`, `CTL-DATA-10`), and align `/privacy`, `docs/admin.md`, and `docs/ops/data-and-log-inventory.md` to match the live purge behavior exactly.

## Acceptance

- A1. Extend `cleanupExpiredRecords()` in `apps/api/src/services/privacy-maintenance.ts` with explicit exported retention constants to purge: (a) `unsubscribed` `mailing_list_subscribers` rows whose `unsubscribedAt` is older than 90 days (cascading to `mailing_list_consent_events`), (b) `archived` `studio_inquiries` rows whose `updatedAt` is older than 365 days, and (c) `invite_tokens` rows whose `expiresAt` is older than 30 days, without touching `active` subscribers, non-archived inquiries, or unexpired invites.
- A2. Log structured purge counts (`pendingMailingListSubscribers`, `unsubscribedMailingListSubscribers`, `archivedStudioInquiries`, `expiredInviteTokens`, `sessions`, `verifications`) in the scheduled pg-boss handler without logging any PII or email addresses.
- A3. Update `apps/web/src/routes/privacy.tsx` (and keep `.resetStatus` mounted in the accessibility tree without `display: none` toggling), `docs/admin.md`, and `docs/ops/data-and-log-inventory.md` so every stated retention period matches the live purge code.
- A4. Unit and live-Postgres integration tests verify both purge cutoffs and preservation of active/recent records; `tests`, `platform-lint`, and `doc-links` pass.
