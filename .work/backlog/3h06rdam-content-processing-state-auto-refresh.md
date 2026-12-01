---
id: "3h06rdam-content-processing-state-auto-refresh"
title: "content processing state auto-refresh"
created: "2026-12-01T01:07:27Z"
updated: "2026-12-01T16:25:34Z"
workflow: "dev"
stage: "backlog"
domain: ["content"]
tags: ["bug"]
kind: "feature"
surfaces: ["ui"]
---
On the content edit / detail page, after a media upload completes and the server begins processing, the UI stays at "Processing media…" until the user manually refreshes the page. No client-side mechanism polls or subscribes to processing completion. Pre-existing gap surfaced by the upload-edit-ux-overhaul state machine landing 2026-04-21 — the old code had a different symptom (showing "Ready" prematurely alongside the upload placeholder) but the refresh-stale-ness itself predates this feature. Options: poll `/api/content/:id` while phase is processing; have the server push a WS event on processingStatus transition; rehydrate on window focus. Target 0.3.1. Acceptance: after an upload completes, the edit page's Media section transitions from "Processing" to "Ready" without user-initiated refresh within a bounded delay.

## Triage note

Returned from bundle 1 on 2026-12-01 without being worked: the fix needs a choice between polling and subscribing to the processing event, which belongs with the server-fed resources work rather than a quick story.
