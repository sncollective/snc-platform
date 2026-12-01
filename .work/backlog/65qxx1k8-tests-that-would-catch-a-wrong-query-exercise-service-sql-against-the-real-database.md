---
id: "65qxx1k8-tests-that-would-catch-a-wrong-query-exercise-service-sql-against-the-real-database"
title: "Tests that would catch a wrong query: exercise service SQL against the real database"
created: "2026-12-01T15:17:12Z"
updated: "2026-12-01T15:17:12Z"
workflow: "dev"
stage: "backlog"
kind: "feature"
domain: ["ops"]
---
## Intent

The unit suites are large and honest about the HTTP contract, but the data-access half of most API services is mocked away: a wrong status literal or a missing predicate passes. One shipped bug of this kind (an enum mismatch in creator content search) was invisible below e2e. Which services move to the real-database lane first, and how to keep that lane fast, needs deciding.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- 49 of 153 API test files mock `db/connection`; none asserts on a `where` argument.
- Modules mocked wherever they are used and tested nowhere: `apps/api/src/services/simulcast.ts`, `chat-moderation.ts`, `upload-completion.ts`, the chat WebSocket handler, and the upcoming-events route with its reminder job.
- Integration and e2e are required only for some surfaces and tags, so most items never run them.
- No coverage tooling or floor is configured.

## Acceptance

- A1. The services named have tests that fail on a wrong predicate or status literal, at the lowest tier that can prove it.
- A2. Coverage is measured, with a floor that can only rise.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
