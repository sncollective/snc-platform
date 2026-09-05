---
id: press-kit-template-registry
kind: feature
stage: drafting
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-05
---

# Declarative template registry

## Brief

Introduce a declarative registry for the existing CSS/Chromium products while
preserving their observable behavior. The inventory is exactly four products:

1. the band sheet, with vertical and horizontal forms represented as variants
   of one product;
2. the release sheet;
3. the release EPK companion; and
4. the existing live-page one-pager product, which is not described as
   universally single-page merely because of its name.

Each product/variant entry declares identity, web A/B identity, light/dark
modes, orientation default, solo/triptych mode where applicable, capabilities,
and conservative geometry/capacity bounds. The registry is not an external
package-ingestion surface; reviewed package admission belongs to the artifact
contract.

The template owns layout rules and geometry calculation. Actual geometry may
depend on uploaded dimensions and content. Registry entries reference declared
slot bounds and capabilities; the renderer reports resolved geometry and fit
for the actual input. There must be no independent registry mirror of
resolved layout with magic numbers that can drift from the template.

## Fit and capacity semantics

Fit means that the selected template actually lays out/typesets the input
within its declared output geometry. A dry-run may skip PDF serialization, but
it must still run layout and typesetting and return an observed fit result.
Capacity is expressed with tested fixtures, examples, and conservative user
guidance. It is not an exact independent character-count calculation and must
include equal-length content that wraps differently.

The refactor names and tests the current selection/truncation policies rather
than silently removing them: collection caps, word-truncated biography/story
text, and mode-dependent EPK photo selection. Inspect the owning templates
in `apps/api/src/services/press-pdf.ts` for their exact current values;
do not turn this brief into another independently maintained limit table.
Consolidation is not permission to alter selection or overflow behavior.
The live-page one-pager keeps its own pagination policy rather than being
forced through the curated templates' single-page assertion.

## Product and sibling coordination

- The registry remains an independent starting point (`depends_on: []`). It
  consolidates the product inventory and declared capabilities without waiting
  for portable primitives or package tooling.
- `press-kit-template-picker-and-image-specs` consumes this registry
  transitively through its artifact-contract dependency. Its image-spec and
  variant surfaces must use declared capabilities and renderer evidence, not a
  hand-written duplicate.
- `press-kit-programmatic-surface` consumes the contract's per-render report
  for its manifest; this registry remains the producer of product identity and
  declared capabilities, not observed render truth.

## Simplification opportunity

- Consolidate hand-wired registration in `apps/api/src/services/press-pdf.ts`
  and `apps/api/src/routes/press.routes.ts` into declarative product/variant
  entries.
- Keep route behavior, explicit content selection/truncation, and loud fit
  failures while deleting duplicated registration knowledge.
- Keep geometry calculation in templates and observed geometry in render
  reports; do not create a second layout engine or a magic-number mirror.

## Acceptance evidence

- The registry contains the four products above, with band orientation as
  variants rather than separate products, and records web identity/modes,
  orientation defaults, solo/triptych capabilities, and declared slot bounds.
- Existing public render routes and the live-page product resolve through the
  registry without changing their output, fit failures, or explicit
  selection/truncation policies.
- Capacity fixtures include normal, equal-length/differently-wrapping, and
  deliberate-overflow cases. Results are tested layout evidence plus
  conservative guidance, not a character-count oracle.
- Image-spec consumers can derive ratio/pixel guidance from declared or
  resolved slot geometry, including the effects of uploaded dimensions and
  content, without copying independent layout constants.
- The registry does not parse, admit, or execute external Typst/IDML packages;
  those concerns belong to the artifact-contract and adapter features.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — template and design-primitives
  direction
- `docs/scribus-bridge-and-finisher.md` — domain-neutral package constraint
- `apps/api/src/services/press-pdf.ts` — four product render paths and current
  selection/truncation behavior
- `apps/api/src/services/browser-pdf.ts` — layout fit/preflight behavior
- `apps/api/src/routes/press.routes.ts` — public product route mapping
- `packages/shared/src/press.ts` — PressContent and current image-slot model
