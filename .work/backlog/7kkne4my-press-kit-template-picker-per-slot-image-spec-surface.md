---
id: "7kkne4my-press-kit-template-picker-per-slot-image-spec-surface"
title: "Press-kit template picker + per-slot image spec surface"
created: "2026-12-01T01:06:38Z"
updated: "2026-12-01T01:06:38Z"
workflow: "dev"
surfaces: ["api","ui","press"]
stage: "backlog"
kind: "feature"
domain: ["press","creators","content"]
---
The press-kit user surface lets a creator choose a template's visual identity
and then choose a tested variant for their content. Web presentation may flex
without disappearing content; curated print remains fixed-size/fixed-layout,
while the live-page one-pager preserves its web-print pagination policy.
Upload guidance spells out the ratio and pixel
requirements for each resolved image slot.

## Producer boundary

This sibling remains top-level and consumes the artifact contract as its
producer dependency. That dependency transitively brings the declarative
registry: the picker reads declared product/variant capabilities and capacity
vocabulary, while renderer reports provide resolved geometry and observed fit.
It does not maintain a second registry, capacity oracle, or layout-constant
mirror. The programmatic sibling remains separate.

Negotiate the observations needed by each UI action. The 2C CSS contract adds
actual PDF page metadata, but the initial Typst adapter does not yet observe
per-image placement; it must not inherit CSS image-spec claims automatically.
A required unavailable image/font/resource observation fails closed rather than
turning declarations into verified guidance. Layout-only cannot supply PDF
metadata from output it did not produce. This does not defer package asset
identity or existing CSS image-readiness checks.

## Template and variant model

A **template** is the broad style/theme and visual identity. A **variant** is a
tested configuration inside that template: density, orientation, content mode
(solo hero or triptych), section selection, and bounded layout parameters. The
picker exposes a choice rather than silently changing variants when content
changes.

The selectable product inventory is the registry's four products: the band
sheet (vertical/horizontal are variants), release sheet, release EPK, and
existing live-page one-pager. Product metadata preserves web A/B identity,
light/dark modes, orientation defaults, and solo/triptych capabilities. The
live-page one-pager name does not imply that every resulting page is
universally one physical page.

Every offered variant carries tested capacity examples and conservative
fit-guidance, including normal, equal-length/differently-wrapping, and
deliberate-overflow fixtures. Capacity is not an exact independent
character-count guarantee. Fit feedback must perform layout/typesetting even
when a dry-run skips PDF serialization.

The picker must make the current content-selection and truncation policy
visible and stable. Existing print behavior slices members/highlights and
other collections, chooses mode-dependent EPK photos, and truncates bio/story
text; a registry or picker refactor must not silently remove those policies or
claim that all source content will appear in a fixed print layout.

## Per-slot image spec surface

Image specs are derived from template-owned rules and declared/resolved slot
geometry, not hand-written documentation. Each slot communicates its target
ratio, minimum pixel guidance, crop/placement behavior, and the target print
policy used to derive it. Actual geometry may depend on uploaded dimensions and
content; the renderer reports the resolved box and effective resolution so the
picker can explain differences without inventing magic-number mirrors.

Pre-upload checks probe dimensions, compare aspect ratio with the selected
slot, and surface a clear correction path. They may reject or warn according
to the declared tolerance, but must not imply that a nominal ratio alone
proves print quality. Exact font/assets/build provenance and target-specific
color/print policy belong to render evidence, not to a generic UI promise.

## Web and print guarantees

- Web A/B identity and light/dark modes remain intentional identity choices,
  not accidental CSS leakage.
- Orientation default and solo/triptych mode are declared capabilities and
  tested variants.
- Responsive web layout may distribute slack and change geometry, but it does
  not hide content at a breakpoint.
- Curated print output remains fixed-size/fixed-layout for its selected
  variant and fails loudly when its actual layout does not fit. The live-page
  one-pager retains its distinct pagination contract.
- Density is user-facing only through tested variants with fit feedback, never
  as an unmeasured free-form render knob.

## Acceptance evidence

- The picker consumes registry/contract data and shows the four-product
  inventory, variants, identity/mode capabilities, and declared guidance
  without a duplicate layout registry.
- Spec sheets and upload validation derive ratio/pixel guidance from slot
  geometry and report resolved geometry/effective resolution when content or
  uploaded dimensions affect the result.
- Normal, equal-length/differently-wrapping, and deliberate-overflow fixtures
  drive variant fit messaging; dry-run fit performs typesetting/layout.
- Existing explicit selection/truncation policies remain represented and
  user-visible where relevant; content is not silently dropped by the
  refactor.
- Web responsive checks demonstrate that content remains present in both
  template identities and both color modes at supported widths.
- Render provenance and stability evidence distinguish layout changes from
  timestamps/build metadata; raw PDF byte identity is not the sole criterion.
  Use a reusable PressContent fixture factory and per-template render-stability
  CI checks to keep that evidence maintainable.

## Inherits

The press-support rules of thumb apply in full: deterministic print,
loud overflow, measurement-verified changes, luminance-mapped placements, and
extract-and-compare image geometry.

## Foundation references

- `.memory/sessions/press-kit-retrospective-2026-09-03.md` — campaign
  debrief and press-support rules of thumb
- `apps/api/src/services/press-pdf.ts` — current product geometry and
  selection/truncation behavior
- `apps/api/src/services/browser-pdf.ts` — current fit/preflight signal
- `apps/api/src/routes/press.routes.ts` — current picker-adjacent route
  behavior
- `packages/shared/src/press.ts` — current image-slot and PressContent model

## Context

The following legacy prerequisites were already complete at migration. They are retained as historical context rather than live NextUp dependencies:
- `press-kit-template-artifact-contract`
