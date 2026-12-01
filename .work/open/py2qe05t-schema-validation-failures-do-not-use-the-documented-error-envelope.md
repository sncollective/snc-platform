---
id: "py2qe05t-schema-validation-failures-do-not-use-the-documented-error-envelope"
title: "Schema-validation failures do not use the documented error envelope"
created: "2026-12-01T15:17:07Z"
updated: "2026-12-01T16:55:58Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["ops"]
surfaces: ["api","ui"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

The API documents one error shape, `{ error: { code, message, details? } }`. A request that fails schema validation gets the validator library's default body instead, so the web client shows only the HTTP status text and the response echoes the submitted input.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- All route files import `validator` from `hono-openapi` and none passes a failure hook; a schema failure returns `{ data, error: [issues], success: false }` with status 400.
- `apps/web/src/lib/fetch-utils.ts:5-11`: `extractErrorMessage` reads `body.error.message`, which is an array in that case.
- Route tests for schema failures assert the status only (for example `apps/api/tests/routes/project.routes.test.ts:267-275`).
- `apps/api/src/routes/playout-channels.routes.ts` is the outlier on the route conventions generally: 14 hand-built error bodies and no response schemas.

## Acceptance

- A1. A schema failure returns the documented envelope without echoing the input, proven by a route test that pins the shape; the web client shows the message.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
