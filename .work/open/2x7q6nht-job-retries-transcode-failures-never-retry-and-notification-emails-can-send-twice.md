---
id: "2x7q6nht-job-retries-transcode-failures-never-retry-and-notification-emails-can-send-twice"
title: "Job retries: transcode failures never retry and notification emails can send twice"
created: "2026-12-01T15:17:03Z"
updated: "2026-12-01T15:37:02Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["content","community"]
surfaces: ["api"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

Two job handlers get failure semantics wrong in opposite directions.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/api/src/jobs/handlers/transcode.ts:54-83,92-93`: every failure path completes the job normally, so a transient storage or ffmpeg failure marks the content failed permanently and the configured retry never runs.
- `apps/api/src/jobs/handlers/notification-send.ts:72-93`: if the email sends and the following status update fails, the job is marked failed and rethrown, so the retry sends the email again; `attempts: 1` is hard-coded at `:81`.

## Acceptance

- A1. Each finding is repaired with a test that fails on the unrepaired code, or explicitly declined here with the reason.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
