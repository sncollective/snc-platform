---
id: idea-color-leaks-triptych-pigments
kind: story
stage: backlog
tags: [design-system, workflow]
parent: null
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Pre-existing color-leaks failure: triptych SVG pigments + URL-ref false positive

`apps/web/tests/unit/styles/color-leaks.test.ts` ("governs retained-head export
CSS with only the exact fixed QR pigment pair") has been failing since commit
`807804b` (release EPK three-panel triptych hero) — verified red at `1bda4ff`,
before any press-kit-template-integration epic commit. The triptych seam-mask
SVG in `apps/api/src/services/press-pdf.ts` (~lines 916/919) introduced
`#fff` mask/gradient stops that were never added to
`FIXED_EXPORT_COLOR_ALLOWLIST`, plus a scanner false positive: `url(#fade1)` is
parsed as hex color `#fade` (f,a,d,e are all valid hex chars).

Surfaced 2026-09-07 by the primitives-compiler run (first epic gate to run the
web suite: 2,058/2,059, only this failure). Not caused by epic work; no epic
commit touched the test or those pigment lines.

Fix direction: either extend the fixed-export allowlist with the triptych
mask/gradient whites, or re-spell the SVG (e.g. `white` keyword where legal is
also raw — prefer allowlist entry), and teach the scanner to skip `url(#...)`
references. Verify against `bun run --filter @snc/web test`.
