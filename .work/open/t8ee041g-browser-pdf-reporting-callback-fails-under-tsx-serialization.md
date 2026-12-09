---
id: "t8ee041g-browser-pdf-reporting-callback-fails-under-tsx-serialization"
title: "Browser PDF reporting callback fails under tsx serialization"
created: "2026-12-01T01:07:57Z"
updated: "2026-12-09T18:31:11Z"
workflow: "dev"
stage: "implementing"
domain: ["press"]
tags: ["bug"]
kind: "story"
surfaces: ["api","press"]
---
During real-PDF verification for per-release EPK photo placement,
`renderBrowserPdfWithReport` failed reproducibly when invoked by a Node 24
script via `node --import tsx --import ./src/env.ts` from the API workspace.
Error: `page.evaluate: ReferenceError: __name is not defined`. The partial
capture had observed layout and fit:true, but stopped before image measurement
and PDF inspection. The image-measurement callback in
`apps/api/src/services/browser-pdf.ts` declares a local `append` arrow helper;
this is consistent with the known tsx/esbuild keepNames serialization trap.

Related precedent: press-instagram-handles (completed story) and
`.memory/sessions/press-kit-retrospective-2026-09-03.md` warn that named helpers
inside page.evaluate callbacks can break when serialized. No exact reporting-
callback repair was found in active/backlog during this bounded search.

This failure belongs to the internal reporting path, not the new photo-side
schema/order behavior. Do not silently fix it inside the placement story or
call a different-runtime verification a tsx qualification. The placement work
will try the native Bun runner and retain the runtime distinction in evidence.

## Acceptance

- A1. `renderBrowserPdfWithReport` in `apps/api/src/services/browser-pdf.ts` removes nested named helpers inside `page.evaluate` callbacks so it does not fail with `ReferenceError: __name is not defined` under `node --import tsx` serialization.
- A2. A regression test verifies the `page.evaluate` image-measurement callback works without `__name` helper references and preserves reported image/fit measurements.
