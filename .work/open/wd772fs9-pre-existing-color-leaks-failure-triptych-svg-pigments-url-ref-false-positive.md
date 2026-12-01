---
id: "wd772fs9-pre-existing-color-leaks-failure-triptych-svg-pigments-url-ref-false-positive"
title: "Pre-existing color-leaks failure: triptych SVG pigments + URL-ref false positive"
created: "2026-12-01T01:07:52Z"
updated: "2026-12-01T05:59:55Z"
workflow: "dev"
stage: "implementing"
kind: "story"
domain: ["design-system"]
tags: ["bug"]
surfaces: ["press","ui"]
---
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

## Parked update (2026-11-30)

Re-confirmed during NextUp v0.2.0 adoption verification: the triptych mask/gradient lines are now at `apps/api/src/services/press-pdf.ts:940,943` (`fill="url(#fade${index})"`, `fill="#fff"`, `stop-color="#fff"`), and this remains the sole pre-existing unit-test failure in root `bun run test:unit` — which means it currently blocks `check:tests` (`workflows.dev.checks.tests`) from passing on code-surface items until resolved.

## Acceptance

- A1. `apps/web/tests/unit/styles/color-leaks.test.ts` passes in full, so root
  `bun run test:unit` reaches and runs the `@snc/api` suite.
- A2. The colour scanner no longer reports an SVG fragment reference (`url(#…)`) as a hex
  colour, and still reports a bare hex colour in the same source. A scanner self-test pins
  both.
- A3. The triptych seam-mask opaque value is one named constant in
  `apps/api/src/services/press-pdf.ts`, admitted by the exact named allowlist beside the
  QR pair. No other raw colour in the export file is admitted, and the generated SVG is
  byte-identical to before.

## Boundaries

- No change to how the triptych renders. Re-spelling the masks as alpha masks
  (`mask-type="alpha"`, which needs no colour at all) was considered and rejected here:
  no Chromium is installed on this machine, so the rendered seam blend could not be
  compared against the operator-approved output.

