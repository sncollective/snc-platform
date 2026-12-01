---
id: "wnwxje9t-content-processing-transitions-one-owning-module"
title: "Content processing transitions: one owning module"
created: "2026-12-01T01:06:36Z"
updated: "2026-12-01T01:06:36Z"
workflow: "dev"
surfaces: ["api"]
stage: "backlog"
parent: "ktc1xeym-status-columns-are-secret-state-machines-name-the-transitions"
kind: "feature"
domain: ["content"]
---
## Brief
Centralize the `processingStatus` lifecycle (`uploaded → processing → ready | failed`)
into one transition module. Today the transitions are implicit across
`apps/api/src/services/upload-completion.ts` and the media job handlers
(`apps/api/src/jobs/handlers/probe-codec.ts`, transcode, thumbnail): some steps never
explicitly set a status, some set it in handler cleanup logic, and tracing the full
lifecycle requires reading three files. After this feature, job handlers call named
transitions (`beginProcessing`, `completeProcessing`, `failProcessing`) and nothing else
writes the column.

Behavior-preserving: same status values written at the same points in the pipeline.
