---
id: "d54bzmeg-return-400-instead-of-500-on-malformed-json-request-bodies"
title: "Return 400 instead of 500 on malformed JSON request bodies"
created: "2026-12-19T04:11:34Z"
updated: "2026-12-19T20:37:09Z"
stage: "done"
workflow: "dev"
tags: ["bug"]
surfaces: ["api"]
kind: "story"
---
Surfaced while verifying route validation during soft-launch E2E testing (`emgqvksv`): sending a malformed JSON request body to any route using `validator("json", ...)` (`apps/api/src/lib/validator.ts`) throws Hono's `HTTPException(400, { message: "Malformed JSON in request body" })`, which `errorHandler` (`apps/api/src/middleware/error-handler.ts`) falls through to `500 INTERNAL_ERROR` and logs as an unhandled error.

## Acceptance
- **A1 — Structured 400 on malformed JSON (and safe 4xx `HTTPException` handling):** `errorHandler` in `apps/api/src/middleware/error-handler.ts` handles client `HTTPException` (`400 <= status < 500`) without logging them as unhandled 500 errors, mapping malformed JSON bodies from `validator("json", ...)` to HTTP `400` `{ error: { code: "VALIDATION_ERROR", message: "Malformed JSON in request body" } }` and other 4xx `HTTPException`s to safe, static structured JSON error responses without echoing raw parser/internal messages. `5xx` `HTTPException`s continue to log and return `500 INTERNAL_ERROR`.
- **A2 — Verification:** Unit tests in `apps/api/tests/lib/validator.test.ts` (malformed JSON body returns 400 `VALIDATION_ERROR`) and `apps/api/tests/middleware/error-handler.test.ts` (400 malformed JSON, other 4xx `HTTPException` without leaking message, 5xx `HTTPException` still logs as 500) pass, along with `tests`, `platform-lint`, and `doc-links`.
