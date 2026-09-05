---
id: press-kit-template-primitives-compiler
kind: feature
stage: drafting
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: [press-kit-template-artifact-experiments]
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-05
---

# Design-primitives token compiler MVP

## Brief

After the real-artifact experiment establishes which values genuinely cross
engines, extract the smallest useful neutral design-primitives subset from the
existing CSS token architecture under `apps/web/src/styles/tokens/**`. Compile
that proven subset to CSS custom properties, Typst definitions, and IDML
swatches/styles where each target has evidence. This is a shared vocabulary,
not a claim that every site token or every CSS rule is portable.

Preserve the existing CSS/Chromium output as an observable behavior. Generated
CSS need not be byte-identical to hand-authored CSS; equivalence is checked by
rendered geometry, color, typography, and fit behavior. CSS selectors,
cascade, responsive expressions, and route-resolved aliases remain owned by
the CSS target. Do not turn them into a universal layout IR, a card engine, or
a second template-composition language.

The compiler does not invent a font or print policy. For every portable font,
record exact files, weights, axes, fallback hashes, and licenses. Represent
color spaces and units explicitly, and keep target-specific print policy
visible rather than pretending CSS RGB, Typst output, and IDML/Scribus print
have identical guarantees. Unsupported values stay target-specific until
experiments prove otherwise.

## Dependency and execution posture

The artifact-experiments feature is a real prerequisite: this compiler may
extract only the cross-engine subset demonstrated by its fixtures and
provenance. The registry remains independent and owns template/product
identity and geometry declarations; the compiler owns neither layout
composition nor registry capacity.

The trusted package-admission core and engine execution remain separate. This
feature emits target primitives for adapters; it does not treat generated
values as proof that a package or render is safe, complete, or portable.

## Acceptance evidence

- The source data and generated artifacts cover only a documented, experiment-
  proven subset; site-wide token migration is not a prerequisite or an
  implied outcome.
- CSS consumers retain their observable visual and fit behavior. The existing
  color-leaks test is necessary but insufficient: rendered comparison and
  geometry/typography checks cover cascade, font, unit, and layout effects that
  a token-leak test cannot prove.
- Typst definitions and IDML swatches/styles are generated only for values the
  corresponding experiment supports, with target-specific gaps recorded.
- Font provenance includes exact file identity, supported weights/axes,
  fallback hashes, and license information. Color-space, unit, and print
  policies are explicit for each target.
- Repeated fixture renders distinguish stable layout/geometry from timestamp or
  build metadata. The compiler does not require raw byte-identical PDFs as a
  determinism criterion.
- Generated style-grammar cards, broad capacity arithmetic, and a universal
  layout model remain out of scope unless later evidence gives them a concrete
  owner.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — design-primitives direction and
  the CSS/Typst/IDML boundary
- `docs/scribus-bridge-and-finisher.md` — static-font and print-finisher
  constraints
- `apps/web/src/styles/tokens/**` — existing CSS token source to inspect
- `apps/api/src/services/press-pdf.ts` — current print-facing token use and
  output behavior
