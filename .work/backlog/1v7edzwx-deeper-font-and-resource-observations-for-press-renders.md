---
id: "1v7edzwx-deeper-font-and-resource-observations-for-press-renders"
title: "Deeper font and resource observations for press renders"
created: "2026-12-01T01:07:56Z"
updated: "2026-12-01T01:07:56Z"
workflow: "dev"
stage: "backlog"
domain: ["press"]
---
Deferred by the operator's 1A + 2C choice for the template-integration arc:
ship actual PDF page count/dimensions alongside DOM fit/geometry and existing
selection/asset-failure observations, but do not pull full glyph-font usage
and resource-byte capture into this arc.

Potential continuation: identify fonts actually used for glyphs (not merely
CSS declarations or font readiness), and associate loaded font/image/resource
bytes with observed identities/hashes. The missing-font and IDML experiments
show why availability, declarations and output bytes are not interchangeable
with that evidence.

Until implemented, these observations remain explicitly not observed. A caller
requiring unavailable verification must fail closed rather than receiving a
misleading verified result. This is deferred instrumentation, not permission
to remove checks already provided by the renderer.
