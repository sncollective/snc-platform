---
id: "e7qsv8zp-stream-session-transitions-single-writer-for-open-close"
title: "Stream session transitions: single writer for open/close"
created: "2026-12-01T01:06:36Z"
updated: "2026-12-01T01:06:36Z"
workflow: "dev"
surfaces: ["api"]
stage: "backlog"
parent: "ktc1xeym-status-columns-are-secret-state-machines-name-the-transitions"
kind: "feature"
domain: ["streaming"]
---
## Brief
Make session state explicit: today "open" is `endedAt == null` with no validation that
`endedAt > startedAt` and no single owner of the write. Consolidate open/close into named
transitions in the session/lifecycle service layer
(`apps/api/src/services/stream-sessions.ts`), invoked from the SRS on_publish /
on_unpublish callback path — and from nowhere else.

Depends on `refactor-streaming-lifecycle-service-extraction` (in-flight): that story
extracts `ensureLiveChannelWithChat` / `teardownLiveChannel` out of
`streaming.routes.ts` into a `stream-lifecycle.ts` service — the natural home for these
transitions. Let it land first and build on its module layout.

Behavior-preserving: same `startedAt`/`endedAt` writes; the derived "is live" semantics
are unchanged.

## Context

The following legacy prerequisites were already complete at migration. They are retained as historical context rather than live NextUp dependencies:
- `refactor-streaming-lifecycle-service-extraction`
