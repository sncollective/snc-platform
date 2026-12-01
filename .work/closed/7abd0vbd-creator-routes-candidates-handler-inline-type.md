---
id: "7abd0vbd-creator-routes-candidates-handler-inline-type"
title: "Creator Routes — Candidates Handler Inline Type"
created: "2026-12-01T01:08:07Z"
updated: "2026-12-01T07:38:57Z"
workflow: "dev"
stage: "withdrawn"
domain: ["creators"]
---
`apps/api/src/routes/creator.routes.ts` — candidates handler uses an inline `{ q?: string; limit: number }` type instead of referencing the inferred type from `CandidatesQuerySchema`. Pattern drift from the surrounding routes which consistently reference the schema-inferred type. Align for readability and single-source-of-truth.

P3 — low priority. Land during next creator-routes touch.
