---
id: "cd2ww2r8-audit-trail-and-personal-data-in-logs"
title: "Audit trail and personal data in logs"
created: "2026-12-01T07:41:33Z"
updated: "2026-12-09T16:39:56Z"
workflow: "dev"
tags: ["security"]
stage: "implementing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "story"
domain: ["identity","community"]
surfaces: ["api"]
---
## Intent

Security-relevant actions that leave no audit event, and log lines that carry personal data.

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- No audit event for invite create or accept, invite email mismatch (`apps/api/src/services/invites.ts:161`), stream-key create or revoke, or creator-member add, update or remove.
- No structured log line for chat moderation actions.
- `apps/api/src/jobs/handlers/notification-send.ts:84,92`: recipient email address logged.
- `apps/api/src/routes/webhook.routes.ts`: Stripe identifiers logged on the missing-metadata path.
- `apps/api/src/jobs/handlers/cleanup-incomplete-uploads.ts`: Garage admin authentication failures are not tagged as such.
- Related, filed separately and now a sibling: the signup audit log records the raw email address.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
