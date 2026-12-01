---
id: "xbyrd2x3-one-traversal-of-a-press-document-s-image-slots"
title: "One traversal of a press document's image slots"
created: "2026-12-01T15:17:14Z"
updated: "2026-12-01T15:17:14Z"
workflow: "dev"
stage: "backlog"
kind: "feature"
domain: ["press"]
---
## Intent

"Every image a press document references" is enumerated by hand in at least four places that do not agree, which is how release photos came to be missed by the ownership check. Give the shared press module one traversal of a document's image slots that authorization on save, authorization on render, URL delivery, migration and the print-image planner all consume, so a new slot reaches every consumer or fails to compile.

Source: the 2026-11-30 repository evaluation. From the architecture review in the same evaluation (candidate 5 of 10, rated Strong). File and line references are from that pass and should be re-checked before work starts.

## Findings

- Involved: `apps/api/src/services/press-images.ts`, `press-pdf.ts`, `content-library-migration.ts`, `packages/shared/src/press.ts` and the print-image planner.
- It sits beneath the open press-kit template integration work without touching its contract.
- Related open items: the release-photo ownership gap (a child of the security-hardening epic) and the planned-image-targets hardening item.

## Acceptance

- A1. One traversal enumerates every image slot of a full document and of a draft patch, and each consumer is shown to cover every slot.

Caller: operator, 2026-12-01 (asked for the evaluation's findings to be filed as items).
