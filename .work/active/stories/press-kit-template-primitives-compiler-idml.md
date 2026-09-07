---
id: press-kit-template-primitives-compiler-idml
kind: story
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-primitives-compiler
depends_on: [press-kit-template-primitives-compiler-source-and-css]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Bounded IDML numeric value projection

Implement `projectPressPrimitivesToIdml` as the exact parent
`IdmlValueProjection`: a readonly `{ target: "idml", pages, spacing }` point
 dictionary containing only the two page boxes and the nine spacing values.
It returns values to the IDML writer; it does not return XML fragments.

The IDML writer/feature owns XML shape, attribute ordering, escaping, page/frame
composition, ZIP/package writing, and renderer evaluation. Template-specific
article width, image height, and frame dimensions are supplied by that owner,
not invented in the shared primitive source. Font provenance remains the
artifact-contract owner. No CMYK/RGB/ICC/PDF-X conversion or Scribus fidelity
claim is part of this story.

Tests assert strict source validation and exact deterministic point values only.
They must not open, render, archive, or treat the projection as an IDML
fidelity result.

Acceptance evidence:
- [x] The return type and values match the frozen parent interface exactly.
- [x] No XML composition, escaping helper, frame constant, ZIP writer, or
  renderer adapter is added here.
- [x] Repeated projections are stable and malformed/unit-bearing source data
  fails before projection.

## Implementation discovery

The IDML boundary is implemented as a deeply frozen values-only projection.
It maps the two page boxes and nine spacing point values without adding XML,
frame dimensions, ZIP handling, or renderer behavior. The shared test compares
the exact object shape and verifies malformed unit-bearing input is rejected
before projection.

Verification: shared typecheck and test (25 files / 746 tests), plus API
typecheck, passed.
