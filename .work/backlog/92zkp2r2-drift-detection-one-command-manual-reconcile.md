---
id: "92zkp2r2-drift-detection-one-command-manual-reconcile"
title: "Drift detection + one-command manual reconcile"
created: "2026-12-01T01:06:35Z"
updated: "2026-12-01T01:06:35Z"
workflow: "dev"
surfaces: ["api","code"]
stage: "backlog"
parent: "6kvcdghg-the-channel-topology-is-data-not-a-side-effect"
kind: "feature"
domain: ["streaming","playout"]
---
## Brief
Detect the "DB changed but Liquidsoap restart failed/never happened" desync: embed a
topology hash in the rendered `playout.liq` (e.g. as a comment and/or exposed via the
harbor), compare expected-vs-running hash on track-event callbacks and a periodic health
tick, and surface mismatches loudly (structured log + admin playout page flag). Provide a
single manual reconcile action (admin endpoint/button or CLI) that re-renders and
restarts deliberately.

Explicitly NOT auto-reconcile — operator decision 2026-06-12: restarting a live playout
server stays a human call. Untagged (new detection behavior + admin surface), routes
through feature-design.

## Context

The following legacy prerequisites were already complete at migration. They are retained as historical context rather than live NextUp dependencies:
- `bold-channel-topology-model-render`
