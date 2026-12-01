---
id: "chyb3xjm-evidence-backed-color-and-font-primitive-projections"
title: "Evidence-backed color and font primitive projections"
created: "2026-12-01T01:07:53Z"
updated: "2026-12-01T07:42:56Z"
workflow: "dev"
stage: "backlog"
domain: ["press"]
kind: "feature"
---
The current primitive slice is physical page sizes and existing print spacing.
Keep color-mode/voice policy and font loading in their existing owners rather
than introducing empty speculative color/font APIs or silently swapping web
WOFF2 families for the experiment's TTFs.

Revisit color and font-role projection when concrete CSS/Typst/IDML consumers
and fixtures demonstrate the mapping. Preserve explicit color spaces and
font-file/weight/axis identity; never infer CMYK or print certification from
an sRGB value. This concerns authoring/value projections, not the separately
parked glyph-use/resource-byte instrumentation.

Package asset hashes, licenses, provenance and necessary font files remain
required in the current arc; those are not deferred by this capture.
