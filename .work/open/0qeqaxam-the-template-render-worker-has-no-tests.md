---
id: "0qeqaxam-the-template-render-worker-has-no-tests"
title: "The template-render worker has no tests"
created: "2026-12-01T15:17:13Z"
updated: "2026-12-09T16:40:09Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["press"]
surfaces: ["press"]
---
## Intent

`workers/template-render/` is the contained worker that renders untrusted press templates. It has no test files of its own; it is exercised only through the API's integration tests, which need the worker image built.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `workers/template-render/src`: about 1,350 lines (Python supervisor and probes, TypeScript worker), 0 test files.

## Acceptance

- A1. The supervisor's protocol framing, limits and failure capture have direct tests that run without Docker.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
