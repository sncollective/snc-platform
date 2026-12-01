---
id: "w9e2mv65-track-started-handling-confirm-the-uri-round-trip-on-the-live-engine-and-close-the-concurrent-delivery-window"
title: "Track-started handling: confirm the URI round trip on the live engine and close the concurrent-delivery window"
created: "2026-12-01T16:22:43Z"
updated: "2026-12-01T16:22:43Z"
workflow: "dev"
tags: ["bug"]
stage: "backlog"
kind: "feature"
domain: ["playout"]
---
## Intent

The repair that stops a repeated track-started event advancing the playout queue twice was
proven at the unit tier only, because Liquidsoap was stopped when it was made. Three things
it could not settle are recorded here so they are not lost.

Residual of the bundle 1 item "Playout queue: a duplicate track-started event advances the
queue twice" (`0sj05ndx`). **Expiry:** resolve at the start of the playout and streaming
reliability bundle, and in any case before an outside artist streams on the platform.

## Findings

- **Unverified assumption.** The repair recognises a repeat by comparing the URI Liquidsoap
  echoes in the event with the URI the entry was pushed under
  (`resolveContentUri` in `apps/api/src/services/playout/prefetch.ts`). If the two ever
  differ, the handler silently falls back to the old double-advance. On a running stack:
  skip a track, watch the next track's start event, and confirm the queue stays in step.
- **Concurrent deliveries.** The check in
  `apps/api/src/services/playout/queue-control.ts` is read-then-write with no
  serialisation, so two deliveries processed at the same instant can both pass it and
  leave two rows `playing`. Closing it needs a per-channel lock or a row lock in a
  transaction, proven against the real database.
- **Back-to-back copies of one track.** When the entry queued directly behind the playing
  one is another copy of the same track, the URI cannot tell a repeat from that copy's real
  start, so the event advances as before. Closing it fully needs an entry-scoped id echoed
  by Liquidsoap, which is a change to the rendered script.

## Acceptance

- A1. The URI round trip is observed on a running Liquidsoap and recorded here, with the
  skip-then-start sequence leaving the queue in step.
- A2. Two simultaneous deliveries of one event leave exactly one row `playing`, proven
  against the real database, or the window is explicitly accepted here with the reason.
- A3. The back-to-back case is repaired or explicitly accepted here with the reason.

Caller: coordinator, 2026-12-01, from the review of `0sj05ndx`.
