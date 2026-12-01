---
id: "7hzfyc1b-creator-live-session-opening-twice-leaves-the-channel-live-after-the-stream-ends"
title: "Creator live session: opening twice leaves the channel live after the stream ends"
created: "2026-12-01T15:17:02Z"
updated: "2026-12-01T15:17:02Z"
workflow: "dev"
tags: ["bug"]
stage: "backlog"
kind: "feature"
domain: ["streaming"]
---
## Intent

A retried SRS `on_publish` opens a second session for the same publish. Closing then ends only one, and teardown can pick the still-open duplicate, so the channel is not deactivated.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/services/stream-sessions.ts:36-45,71-95`: `openSession` does not dedupe on `srsClientId`, there is no unique index, and it is two inserts with no transaction.
- `apps/api/src/services/stream-lifecycle.ts:89-94`: teardown orders by `desc(endedAt)`, which puts open sessions (null) first.
- Related open items: the single-writer item for stream sessions, and the silent failure of live-channel activation on the stream-name unique index.

## Acceptance

- A1. A repeated `on_publish` for the same publish does not create a second open session, and `on_unpublish` leaves the channel offline, proven against the real database.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
