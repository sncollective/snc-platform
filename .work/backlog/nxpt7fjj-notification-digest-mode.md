---
id: "nxpt7fjj-notification-digest-mode"
title: "Notification Digest Mode"
created: "2026-12-01T01:07:25Z"
updated: "2026-12-01T07:43:10Z"
workflow: "dev"
stage: "backlog"
domain: ["community"]
kind: "feature"
---
Allow users to opt into batched notification delivery (daily or weekly summaries) instead of immediate per-event emails. Requires extending the notification preferences schema to capture delivery cadence per event type or globally, and a digest job that aggregates pending notifications and dispatches a single summary email on the configured schedule.
