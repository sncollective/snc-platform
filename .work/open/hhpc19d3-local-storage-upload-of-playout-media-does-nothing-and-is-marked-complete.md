---
id: "hhpc19d3-local-storage-upload-of-playout-media-does-nothing-and-is-marked-complete"
title: "Local-storage upload of playout media does nothing and is marked complete"
created: "2026-12-01T15:17:15Z"
updated: "2026-12-01T15:37:00Z"
workflow: "dev"
tags: ["bug"]
stage: "implementing"
kind: "story"
domain: ["content","playout"]
surfaces: ["ui"]
parent: "82mnd1xr-quick-proven-defects-bundle-1"
---
## Intent

When object storage is not configured, the web client falls back to a legacy upload path that has no case for playout media.

Source: the 2026-11-30 repository evaluation. Found by reading the code; not reproduced by running the application. File and line references are from that pass and should be re-checked before work starts.

## Findings

- `apps/web/src/contexts/upload-context.tsx:176-194`: `uploadLegacy` has no `playout-media` case, so the upload does nothing and is marked complete.
- `apps/web/src/contexts/upload-context.tsx:165`: "S3 not configured" is detected by matching a substring of an error message.

## Acceptance

- A1. A playout-media upload on local storage either uploads or fails visibly, proven by a test.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
