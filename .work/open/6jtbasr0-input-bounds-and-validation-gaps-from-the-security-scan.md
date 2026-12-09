---
id: "6jtbasr0-input-bounds-and-validation-gaps-from-the-security-scan"
title: "Input bounds and validation gaps from the security scan"
created: "2026-12-01T07:41:32Z"
updated: "2026-12-09T16:39:50Z"
workflow: "dev"
tags: ["security"]
stage: "implementing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "story"
domain: ["content","streaming"]
surfaces: ["code","api","ui"]
---
## Intent

Inputs that reach the database, a query or a generated script without a bound or a validator.

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `packages/shared/src/content.ts:31,39`: content body has no maximum length.
- `apps/api/src/routes/playout-channels.routes.ts`: none of its 13 routes validates path parameters (0 `validator("param"` calls).
- `apps/api/src/services/playout/content-pool.ts:222`: `LIKE` metacharacters in the search term are not escaped.
- `apps/web/src/lib/url.ts:13-18`: OIDC query parameters are passed through unfiltered.
- `apps/api/src/services/liquidsoap-render.ts`: the track-event JSON is built by string interpolation.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
