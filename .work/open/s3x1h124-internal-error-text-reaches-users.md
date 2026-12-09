---
id: "s3x1h124-internal-error-text-reaches-users"
title: "Internal error text reaches users"
created: "2026-12-01T07:41:34Z"
updated: "2026-12-09T06:53:44Z"
workflow: "dev"
tags: ["security"]
stage: "implementing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "story"
domain: ["ops","design-system"]
surfaces: ["api","ui"]
---
## Intent

Places where a raw internal error message is passed to the client or rendered on the page.

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/api/src/storage/local-storage.ts:31-34`: raw filesystem messages are wrapped into an `AppError` message.
- `apps/api/src/email/send.ts:69`: no try/catch around the send.
- `apps/api/src/services/mastodon-auth.ts:97,191,208`: error messages echo the caller-supplied instance domain.
- `apps/web/src/components/error/route-error-boundary.tsx:26-29`, `apps/web/src/routes/__root.tsx:221-224`: `error.message` rendered to the visitor.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
