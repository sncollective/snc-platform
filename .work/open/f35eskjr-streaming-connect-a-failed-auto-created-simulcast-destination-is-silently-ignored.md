---
id: "f35eskjr-streaming-connect-a-failed-auto-created-simulcast-destination-is-silently-ignored"
title: "Streaming connect: a failed auto-created simulcast destination is silently ignored"
created: "2026-12-01T15:17:04Z"
updated: "2026-12-09T06:53:58Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["streaming"]
surfaces: ["api","ui"]
---
## Intent

After the Twitch or YouTube OAuth round trip, the route auto-creates an inactive simulcast destination as a deliberate best effort. The service reports failure through a `Result`, not an exception, so the surrounding `try/catch` never sees it: when the destination cap is reached or permission fails, nothing is logged and the creator is not told the destination was not created.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/routes/streaming-connect.routes.ts:101-111` and `:181-191`: the `Result` from `createCreatorSimulcastDestination` (`apps/api/src/services/simulcast.ts:163-168`) is discarded inside a `try/catch` whose comment says the step is non-fatal.

## Acceptance

- A1. A failed auto-creation is logged with ids only, and the page the creator lands on says the destination was not created, proven by a route test. The connect itself still succeeds.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
