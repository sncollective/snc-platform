---
id: "766wn7wd-chat-word-filters-a-moderator-supplied-pattern-can-stall-the-api-redos"
title: "Chat word filters: a moderator-supplied pattern can stall the API (ReDoS)"
created: "2026-12-01T07:41:29Z"
updated: "2026-12-09T06:53:25Z"
workflow: "dev"
tags: ["security","bug"]
stage: "implementing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "story"
domain: ["streaming","community"]
surfaces: ["api"]
---
## Intent

A moderator can save a regular expression as a chat word filter. It is compiled and run against every chat message with no safety check and no time limit, so one pathological pattern can pin the single API process for every user.

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/api/src/services/chat-word-filters.ts:44-46,156`: moderator-supplied regex compiled and executed per message, unguarded.

## Acceptance

- A1. Each finding listed is either repaired, with a test that fails on the unrepaired code, or explicitly declined in this item with the reason.
- A2. Nothing listed is closed on the strength of the original scan alone; re-check each location first, since the code has moved since the references were taken.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).
