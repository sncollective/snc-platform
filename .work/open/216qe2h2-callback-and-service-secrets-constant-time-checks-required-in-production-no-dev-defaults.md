---
id: "216qe2h2-callback-and-service-secrets-constant-time-checks-required-in-production-no-dev-defaults"
title: "Callback and service secrets: constant-time checks, required in production, no dev defaults"
created: "2026-12-01T07:41:31Z"
updated: "2026-12-09T06:53:51Z"
workflow: "dev"
tags: ["security"]
stage: "implementing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "story"
domain: ["ops","streaming"]
surfaces: ["api"]
---
## Intent

Several machine-to-machine secrets are weaker than the project's own rule (constant-time comparison, fail closed when unset in production, no shared default).

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/api/src/routes/playout-channels.routes.ts:126,175,487`: the playout track-event secret now fails closed when unset, but is compared with `!==` and is not required at startup (`apps/api/src/config.ts:80`).
- `apps/api/src/config.ts:30`: `GARAGE_ADMIN_TOKEN` defaults to `"dev-admin-token"` in every environment.
- `apps/api/src/lib/imgproxy.ts:88,123,175,235`: imgproxy silently serves unsigned URLs when its keys are absent.
- `apps/api/src/services/liquidsoap-render.ts:56,259,294`: the Liquidsoap callback secret travels in the query string (hardening).
- Related, filed separately and now a sibling: requiring the SRS callback secret at startup in production.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
