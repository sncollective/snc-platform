---
id: press-kit-template-primitives-compiler-source-and-css
kind: story
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-primitives-compiler
depends_on: [press-kit-template-artifact-contract]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Freeze numeric source and generated CSS

Implement the exact shared source and interfaces in the parent design. The
source contains only Letter `612×792pt`, half-letter `396×612pt`, and spacing
`baseline=3pt`, `inset=36pt`, `gutter=9pt`, `space1=3pt`, `space2=6pt`,
`space3=9pt`, `space4=12pt`, `space6=18pt`, `space8=24pt`. There is no version,
color, font, article, image, frame, or independent content-width field.

Use strict existing shared validation. Reject unknown categories/keys,
unit-bearing values, non-finite/non-positive lengths, and all color/font/version
shapes. Export through the existing shared index. `pointsToCssPixels` is the
rational `pt×96/72` conversion with rounding only at final serialization.

Generate `apps/web/src/styles/tokens/generated/press-primitives.css` from the
projector and import it from `apps/web/src/styles/tokens/index.css`. The
projector owns the existing `--print-baseline`, `--print-inset`,
`--print-gutter`, and `--print-space-*` names, plus only new
`--press-page-*` variables. Remove duplicated A/B declarations; do not add
spacing aliases, raw fallback literals, or bridges that can hide a missing
stylesheet. API exports already load the web token entry through retained-head
URL rendering; do not inject a duplicate generated owner. Replace only existing
semantic gaps/page dimensions, leaving unrelated composition values owned by
the templates.

Tests use the existing shared/API harness: exact source/conversion/rejection
cases, generated-file byte drift and sole-owner/import checks. No new browser
geometry belongs in web Vitest/jsdom. This checkpoint also owns the API
integration proof in press-primitives-render.test.ts, reusing the contract's
inspectTemplatePdf after its implementation lands. Run shared test/typecheck,
API typecheck/unit/integration and existing web tests; there is no shared build
script to invoke.

Acceptance evidence:
- [x] Source and public types match the frozen parent interfaces with no
  version/color/font fields.
- [x] Generated CSS is reproducible, uses the named existing print variables,
  and has one declaration owner.
- [x] A/B local duplicate declarations and fallback/alias bridges are absent.
- [x] Shared/API/web tests run through actual project commands; real Chromium
  and the shared inspector verify unchanged computed geometry/PDF boxes.

## Implementation discovery

The generator lives at `scripts/generate-press-primitives-css.ts`. It is an
explicit build-time script (not request-path code) that creates the generated
token directory and writes exactly `projectPressPrimitivesToCss(PRESS_PRIMITIVES).text`.
The generated owner is imported by `apps/web/src/styles/tokens/index.css`; A and B
retain only their consumer declarations. The Chromium integration fixture uses
both generated page variables and literal half-letter values and records matching
528×816 CSS-pixel fit geometry and 396×612pt PDF boxes.

Verification for this checkpoint: shared typecheck, shared test (25 files / 743
tests), API typecheck, targeted web token tests (1 file / 25 tests), and the
real Chromium API integration fixture (1 file / 1 test) passed. The full web
color-leaks suite still reports pre-existing raw SVG pigments in the forbidden
`apps/api/src/services/press-pdf.ts` producer (lines 916 and 919); that file was
not changed per scope.
