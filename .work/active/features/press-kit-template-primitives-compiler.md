---
id: press-kit-template-primitives-compiler
kind: feature
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: [press-kit-template-artifact-experiments, press-kit-template-artifact-contract]
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-08
---

# Design-primitives token compiler MVP

## Brief

Freeze the smallest numeric, physical vocabulary demonstrated by the completed
press-artifact experiments and current print consumers. Project it to generated
CSS, deterministic Typst definitions, and a bounded IDML value projection.
This is a shared value vocabulary, not a token-tree migration, layout IR, or
template-composition engine.

The existing CSS/Chromium renderer remains the production lane. Selectors,
cascade, responsive expressions, route-resolved aliases, color-mode policy,
font loading, fit/truncation, image planning, and template composition remain
owned by their current consumers.

## Evidence boundary and frozen values

The source is one explicit, strict data object in
`packages/shared/src/press-primitives.ts`. It contains only these finite
positive point values:

- Pages: Letter `612pt × 792pt`; half-letter `396pt × 612pt`.
- Print spacing: baseline `3pt`, inset `36pt`, gutter `9pt`, and spaces
  `space1=3pt`, `space2=6pt`, `space3=9pt`, `space4=12pt`, `space6=18pt`,
  `space8=24pt`.

These are the existing `4/8/12/16/24/32px` and `48/12px` print values in
point form (`1pt = 96/72px`), with no early rounding. Content width is derived
by the template as page width minus twice inset (`612 - 2×36 = 540pt`); it is
not a source constant. Article width `360pt`, image height `160pt`, and any
IDML frame dimension (including the fixture's `100pt`) remain template
composition values and are not promoted.

The numeric source paths are the named print declarations in
`apps/web/src/components/press/press-template-a.module.css`,
`press-template-b.module.css`, and `apps/api/src/services/press-pdf.ts`, plus
page/margin values in the Typst fixture. No broad CSS token migration is part
of this design.

Colors and font roles are deliberately absent. The parser rejects unknown
categories, color/font fields, version fields, and unit-bearing values rather
than accepting untested future data. Font files, hashes, licenses, and
provenance remain the artifact-contract/package owner's responsibility. Color
and font projection are deferred until a fixture earns them.

## Host evidence and boundaries

The host-direct Chromium probe at
`/tmp/snc-primitives-design-probe/{probe.mjs,variables.pdf,literal.pdf}`
showed Chromium `148.0.7778.96` resolving root CSS variables inside `@page
size`; variable and literal half-letter both produced `396 × 612pt`. This
supports page-variable generation, but runtime integration must verify the
actual updated render. No named page framework is invented.

The IDML function returns point values for an IDML writer; it does not invent
XML composition. The IDML feature owns XML shape, escaping, frame geometry,
ZIP/package writing, and renderer/fidelity evaluation. No IDML fidelity claim
is made.

## Exact source and projection interfaces

The shared module exports the following frozen public shapes (readonly fields;
Zod validation may infer equivalent types):

```ts
export interface PressLength { readonly valuePt: number }

export interface PressPageSize {
  readonly width: PressLength;
  readonly height: PressLength;
}

export interface PressSpacing {
  readonly baseline: PressLength;
  readonly inset: PressLength;
  readonly gutter: PressLength;
  readonly space1: PressLength;
  readonly space2: PressLength;
  readonly space3: PressLength;
  readonly space4: PressLength;
  readonly space6: PressLength;
  readonly space8: PressLength;
}

export interface PressPrimitiveSet {
  readonly pages: {
    readonly letter: PressPageSize;
    readonly halfLetter: PressPageSize;
  };
  readonly spacing: PressSpacing;
}

export interface CssProjection {
  readonly target: "css";
  readonly text: string;
}

export interface TypstProjection {
  readonly target: "typst";
  readonly text: string;
}

export interface IdmlValueProjection {
  readonly target: "idml";
  readonly pages: {
    readonly letter: { readonly widthPt: number; readonly heightPt: number };
    readonly halfLetter: { readonly widthPt: number; readonly heightPt: number };
  };
  readonly spacing: {
    readonly baselinePt: number;
    readonly insetPt: number;
    readonly gutterPt: number;
    readonly space1Pt: number;
    readonly space2Pt: number;
    readonly space3Pt: number;
    readonly space4Pt: number;
    readonly space6Pt: number;
    readonly space8Pt: number;
  };
}

export declare const PRESS_PRIMITIVES: PressPrimitiveSet;
export function parsePressPrimitiveSet(input: unknown): PressPrimitiveSet;
export function pointsToCssPixels(length: PressLength): number;
export function projectPressPrimitivesToCss(source?: PressPrimitiveSet): CssProjection;
export function projectPressPrimitivesToTypst(source?: PressPrimitiveSet): TypstProjection;
export function projectPressPrimitivesToIdml(source?: PressPrimitiveSet): IdmlValueProjection;
```

There is no `version` property and no `PRESS_PRIMITIVES_VERSION`. Identity is carried by the package/render contract's actual source or
projection asset SHA, not by a compiler label. Projection text is deterministic
from the values and contains no hardcoded compatibility/version label.

`parsePressPrimitiveSet` is strict: every length must be a finite number greater
than zero in the exact `valuePt` shape; unknown keys, categories, and
unit-bearing `{ value, unit }` forms are rejected. `pointsToCssPixels` uses
`valuePt × 96/72` and rounds only during final CSS serialization.

### Projection consumers

- **CSS:** `CssProjection.text` is the generated owner. It declares page
  variables `--press-page-letter-width/height` and
  `--press-page-half-letter-width/height`, plus the existing names
  `--print-baseline`, `--print-inset`, `--print-gutter`, and
  `--print-space-{1,2,3,4,6,8}`. Values are emitted in exact `pt`/`px`
  spellings without fallback copies or spacing aliases.
- **Typst:** `TypstProjection.text` emits only deterministic point definitions
  named `snc_page_{letter|half_letter}_{width|height}` and
  `snc_print_{baseline|inset|gutter|space_1|space_2|space_3|space_4|space_6|space_8}`.
  Each is a point-valued `#let`; names/order are fixed by the projector. A
  consumer imports these definitions and derives its own layout values.
- **IDML:** `IdmlValueProjection` is the small point-valued dictionary above.
  The writer consumes it and owns XML escaping/shape. It receives no article,
  image, or fixture frame dimensions from this compiler.

## CSS ownership and consumer policy

The committed generated owner is
`apps/web/src/styles/tokens/generated/press-primitives.css`, imported by the
sole token entry `apps/web/src/styles/tokens/index.css`. The generator writes
exactly `projectPressPrimitivesToCss(PRESS_PRIMITIVES).text` and never runs in a
request.

A and B remove their duplicated local `--print-*` declarations and continue to
consume those same names. No `--press-*` spacing aliases, old-to-new mapping,
raw fallback literal, or duplicate A/B definition is added. Page `@page size`
may consume the generated `--press-page-*` variables, subject to the runtime
Chromium integration check.

Current API press exports use retained-head URL rendering and therefore load
the web token entry. They must not inject a second copy of the generated owner.
Only existing semantic print gaps/page dimensions may consume these variables;
unrelated template-composition literals remain API-owned. Do not replace every
matching number merely because it equals a primitive. HTML-only test fixtures
must explicitly include the one generated owner; unavailable variables are a
verification failure, not a reason to add fallback literals.

## Three stable checkpoints and implementation order

The existing three story IDs are the stable checkpoints:

1. `press-kit-template-primitives-compiler-source-and-css` — freeze the source,
   shared API, generated CSS owner, and web consumer ownership.
2. `press-kit-template-primitives-compiler-typst` — add Typst projection and
   compile an imported generated definition in the existing CLI/probe harness.
3. `press-kit-template-primitives-compiler-idml` — add the point dictionary for
   the separate IDML writer boundary.

Implement source/CSS first, then the independent Typst and IDML projections.
The feature remains at `stage: implementing`; no lifecycle transition is
performed by this design refinement.

## Tests and verification

- Shared tests use the existing package harness and assert strict rejection of
  colors, fonts, versions, categories, units, unknown keys, non-finite values,
  and non-positive lengths; exact pages/spacing; `36pt → 48px`, `9pt → 12px`,
  and final-output rounding; deterministic CSS/Typst text; generated-file
  byte drift/ownership; and the exact IDML value object. Run the real
  `bun run --filter @snc/shared test` and
  `bun run --filter @snc/shared typecheck` commands. This shared package has
  no build script; do not claim a nonexistent build gate.
- No new browser-geometry test belongs in web Vitest/jsdom. If an existing web
  unit seam is extended, it remains a static import/owner assertion only; all
  new behavioral tests stay in the shared/API harnesses.
- `apps/api/tests/integration/press-primitives-render.test.ts` uses real Chromium
  and the artifact-contract's `inspectTemplatePdf` for actual PDF page boxes,
  computed geometry, fit/overflow behavior, text normalization and raster
  dimensions. This verification dependency makes contract implementation a
  prerequisite for the feature; the shared primitive module itself remains
  independent of contract schemas. They verify the runtime-updated page-variable path against the
  literal baseline and cover the recorded half-letter mechanism.
- A new temporary Typst fixture imports the exact generated definitions and
  compiles with the installed CLI, checking diagnostics and PDF dimensions.
  Reuse experiment tooling/fonts as inputs, but do not rewrite the committed
  evidence fixture or its historical hash to make the new test pass. A string snapshot alone is insufficient; this
  compiler still does not own production Typst execution or PDF containment.
- IDML tests compare only the deterministic point dictionary. They do not open,
  render, ZIP, or certify an IDML document.

## Coordination and bounded risks

The artifact-contract feature owns package manifests, source/projection asset
hashes, font provenance, and render reports. This compiler exports no contract
schemas and has no dependency on those types.

- **Numeric drift:** mitigated by canonical points, exact conversion tests,
  generated-file drift, and API Chromium/PDF evidence.
- **Missing generated CSS:** no fallback can mask it; sole-owner/import tests
  and runtime geometry verification must fail visibly.
- **Composition leakage:** template/API owners retain content width, article,
  image, frame, and other layout values; this source cannot become a layout IR.
- **False target portability:** colors/fonts are not accepted at all, and IDML
  is values-only; no conversion or fidelity claim is implied.
- **Projection identity:** no invented version label; later package contracts
  may identify actual source/projection bytes by SHA.

## Foundation references

- `docs/typesetting-toolchain-landscape.md`
- `docs/scribus-bridge-and-finisher.md`
- `scripts/experiments/press-templates/typst/EVIDENCE.md`
- `scripts/experiments/press-templates/idml/EVIDENCE.md`
- `apps/web/src/components/press/press-template-a.module.css`
- `apps/web/src/components/press/press-template-b.module.css`
- `apps/api/src/services/press-pdf.ts`

## Implementation summary

Implemented the three checkpoints in order:

- `source-and-css`: added the strict shared point source and CSS projector,
  generated owner, build-time generator, sole token import, A/B declaration
  removal, shared ownership tests, and the real Chromium half-letter runtime
  comparison using `inspectTemplatePdf`.
- `typst`: added deterministic ordered `#let` point projection and a temporary
  CLI fixture that imports the exact projection and verifies a 396×612pt PDF.
- `idml`: added the deeply frozen values-only point dictionary and exact shape
  assertions; no XML/package or renderer concerns entered shared code.

Generator choice: `scripts/generate-press-primitives-css.ts` is kept at the
repository script boundary so it can be invoked explicitly during build/tooling
work, creates the generated token directory, and never executes in a request.
The committed CSS owner is byte-compared to the projector in shared tests.

Checkpoint commits:

- `d937596` — source and CSS
- `dd536a4` — Typst
- `4264066` — IDML

Verification evidence: shared typecheck and 25-file shared suite (746 tests),
API typecheck, 15-file API integration suite (68 tests), targeted API renderer
unit suite (3 files / 58 tests), Chromium primitive integration (1 test), and
Typst CLI integration (1 test) passed. The full web suite ran 197 files / 2059
tests with one pre-existing failure in `color-leaks.test.ts`: raw SVG pigments
in the forbidden, unchanged `apps/api/src/services/press-pdf.ts` at lines 916
and 919. The full API unit run exceeded the 180-second command timeout; the
changed renderer unit files passed independently.

## Review record

Standard weight, one fresh-context cross-model pass (Astra xhigh, 2026-09-07).
Verdict: **Approve with comments** — zero blockers. Frozen values, public
names, strict parsing, conversions, projection boundaries, generated-owner
discipline, and both real-tool integration tests (Chromium, Typst CLI 0.15.0)
verified green by the reviewer.

Findings adjudicated:
- **Important (accepted, fixed in-closure):** integration assertions compared
  only outer sheet + PDF page boxes, so a broken `--print-inset` would pass;
  the feature-promised normalized-text and raster-dimension checks were absent.
  Fixed in the review-close commit: content-region bounds asserted against
  independent literals (48,48,432), normalized text via pdftotext, exact
  825×1275 px raster at 150 dpi via pdftoppm + Pillow. All discriminating.
- No nits, no rejected proposals.

Closure: review → done on verified fixes (2026-09-08). Web-suite note: one
pre-existing color-leaks failure (triptych pigments, red since 807804b) is
parked as `idea-color-leaks-triptych-pigments` and is out of scope here.
