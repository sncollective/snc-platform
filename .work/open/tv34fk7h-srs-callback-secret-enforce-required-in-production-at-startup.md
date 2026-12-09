---
id: "tv34fk7h-srs-callback-secret-enforce-required-in-production-at-startup"
title: "SRS Callback Secret: Enforce Required in Production at Startup"
created: "2026-12-01T01:08:20Z"
updated: "2026-12-09T18:30:59Z"
workflow: "dev"
tags: ["security"]
stage: "implementing"
domain: ["streaming"]
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "story"
surfaces: ["api"]
---
Followup to the 2026-03-31 SRS callback authentication implementation. The middleware in the API currently logs a warning when `SRS_CALLBACK_SECRET` is unset and continues to accept callbacks — a dev-friendly default that allows local development without configuring the secret.

In production this default is dangerous: an unset secret silently disables callback authentication, allowing unauthenticated callers to trigger on_publish / on_unpublish events.

Fix: add `SRS_CALLBACK_SECRET` to the API config Zod schema as required when `NODE_ENV !== 'development'`. The app should throw at startup (fail-fast) if the variable is missing in any non-dev environment, rather than logging a warning and continuing.

The dev variant (optional + warning) remains appropriate. The production variant (required + crash on missing) is the gap.

Affected: API config schema (Zod), likely `apps/api/src/config.ts` or equivalent config entry point.

## Acceptance

- A1. `apps/api/src/config.ts` requires `SRS_CALLBACK_SECRET` at startup when `NODE_ENV !== "development"`, failing fast when unset while keeping development optional with a warning.
- A2. Config unit tests fail on the unrepaired code and prove startup refuses missing `SRS_CALLBACK_SECRET` in non-development environments while allowing development or configured values; standing docs stay accurate.
