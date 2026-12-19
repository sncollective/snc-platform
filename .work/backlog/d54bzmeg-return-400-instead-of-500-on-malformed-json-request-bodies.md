---
id: "d54bzmeg-return-400-instead-of-500-on-malformed-json-request-bodies"
title: "Return 400 instead of 500 on malformed JSON request bodies"
created: "2026-12-19T04:11:34Z"
updated: "2026-12-19T04:11:34Z"
stage: "backlog"
---
Surfaced while verifying route validation during soft-launch E2E testing (emgqvksv): sending a malformed JSON request body to any route using `validator("json", ...)` (`apps/api/src/lib/validator.ts`) currently returns HTTP 500 ("Malformed JSON in request body") instead of HTTP 400.
