---
id: press-kit-template-typst-track
kind: feature
stage: drafting
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: [press-kit-template-primitives-compiler, press-kit-template-artifact-contract]
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-05
---

# Typst execution adapter

## Brief

Build the production Typst adapter only after the artifact-experiments,
primitives, and trusted artifact-contract work has produced evidence. The
adapter consumes an accepted package descriptor and the proven primitive
subset, maps a platform content adapter into the package's declared fields,
executes the actual Typst source, and emits a distinct per-render report.
That report must describe observed geometry, layout/typesetting fit,
overflow, fonts/assets, parameters, and exact engine/build provenance; it is
not a re-emission of package declarations.

The candidate CLI/WASM route remains an empirical choice. The reported Typst
CLI observation (0.15.0, `3ae52774`) is not a substitute for the isolated
harness result, and Bun/WASM bindings remain unvalidated until the experiment
proves them. Do not make speculative registry registrations: a Typst template
enters the registry only through an accepted artifact contract and a verified
adapter result. Native CSS/Chromium remains available while this track is
proved.

## Execution and fit semantics

The adapter must perform real layout/typesetting for fit checks. A dry-run may
skip PDF serialization, but it cannot skip typesetting or overflow detection.
Capacity is based on normal, equal-length/differently-wrapping, and
deliberate-overflow fixtures plus conservative guidance, not an exact
character-count oracle.

Determinism separates layout/geometry from metadata. Repeated runs should
produce stable layout and measured geometry under a pinned source, primitive
set, fonts, assets, engine build, OS/runtime, and parameters. Timestamp/build
metadata is recorded and normalized or compared separately; raw byte-identical
PDFs are not a go/no-go requirement.

Execution inherits the contract's reviewed operator-installed admission and
resource/isolation/cancellation policy. WASM does not make an in-process API
execution automatically safe. Exact font files, weights/axes, fallback
hashes, licenses, color-space choices, units, and target-specific print
policy are part of provenance and evidence.

IDML is a separate supported-subset/fidelity lane, not a prerequisite for the
native Typst flow and not a gate for this adapter. The adapter must not claim
that IDML or Scribus is required merely because the native experiment also
examines them.

## Spike-to-adapter boundary

The native-artifact experiment first establishes what can be measured. This
feature then turns only the accepted package/primitive vocabulary into a
production execution path. It does not absorb the operator's opaque SLA or
Scripter recipe, add an SLA parser, or migrate the existing site before
learning is complete.

## Acceptance evidence

- A verified Typst package is admitted through the actual artifact contract;
  no package is registered through a speculative Typst-only path.
- The adapter renders a small contract-compliant template using the proven
  primitive subset and a platform content adapter, while preserving domain
  neutrality of the package envelope.
- Normal, equal-length/differently-wrapping, and deliberate-overflow fixtures
  report layout/typesetting fit and loud overflow behavior.
- Reports capture resolved geometry, missing fonts, exact source/assets/build/
  runtime provenance, effective parameters, and repeated-run stability.
- Cold start, interruption/cancellation, resource bounds, and cleanup are
  tested using the isolated tool path actually selected by the experiment.
- Layout determinism is assessed independently of timestamp metadata; raw PDF
  byte identity is not used as the sole gate.
- CSS/Chromium remains a functioning lane, and IDML support is neither
  required for this feature nor silently assumed.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — Typst track and platform package
  boundary
- `docs/scribus-bridge-and-finisher.md` — native-tool boundary and IDML bridge
- `apps/api/src/services/browser-pdf.ts` — CSS fit/preflight behavior to match
  at the contract boundary
- `packages/shared/src/press.ts` — PressContent adapter source model
