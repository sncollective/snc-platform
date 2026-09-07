---
id: press-kit-template-artifact-contract
kind: feature
stage: drafting
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: [press-kit-template-artifact-experiments, press-kit-template-registry]
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-07
---

# Template package artifact contract + trusted admission

## Brief

Define a provisional, domain-neutral template package envelope and its trusted
admission boundary. A package descriptor declares identity, source, content-
field/schema mapping, assets, capabilities, fixture evidence, and previews.
Those fields describe what the package claims to provide; imported capacity
claims and previews are untrusted declarations to verify against execution.

A per-render report is a distinct artifact/type. It records the selected
package/variant and what the engine observed for the actual input: resolved
input and output geometry, layout/typesetting fit, overflow, missing fonts,
asset results, effective parameters, and engine/build provenance. The
contract shares vocabulary and provenance across renderers, but neither the
descriptor nor the report is a disguised copy of the other. A report is
authoritative only for its recorded execution, not for every future input.

## Trusted admission core first

Admission is reviewed and operator-installed only. The core validates package
boundaries before any engine-specific execution:

- enforce bounded ZIP/XML traversal checks and reject traversal, symlinks,
  expansion bombs, and XXE;
- keep reads inside the package root, with no uncontrolled network access or
  dependency fetch during admission or rendering;
- enforce CPU, time, memory, concurrency, and output-size bounds; and
- test isolation and cancellation, including cleanup after interruption.

WASM is not automatic safety inside the API process. The core must have a
real isolation and resource policy even when an engine is compiled to WASM.
The package contract owns this admission posture; engine-specific execution is
integrated later by the Typst adapter.

## Contract and fit semantics

The first contract tests use the existing CSS/Chromium adapter, so the
contract can be validated without requiring Typst production or IDML support.
A dry-run may skip PDF serialization, but it must still perform layout and
typesetting. Capacity records tested examples and conservative guidance; it
is not an exact independent character-count oracle. Normal, equal-length/
differently-wrapping, and deliberate-overflow fixtures are required.

The contract does not silently remove current selection/truncation policies.
Platform adapters must make choices such as member/highlight caps,
mode-dependent EPK photo selection, and bio/story truncation explicit in the
input mapping and per-render evidence. The package envelope can bind a
PressContent-specific adapter, but the envelope itself must also accept a
card-deck model (rows of cards with name/text/cost/art) without PressContent
assumptions.

## Coordination and ownership

- `press-kit-template-artifact-experiments` supplies the real-artifact
  evidence and tool/provenance constraints; it is a direct prerequisite.
- `press-kit-template-registry` supplies product identity and declared bounds/
  capabilities; it is a direct prerequisite. Resolved geometry remains an
  engine/template observation.
- `press-kit-template-typst-track` consumes this actual contract and owns
  Typst-specific execution. The contract must not require Typst production or
  IDML support to be complete.
- `press-kit-template-picker-and-image-specs` and
  `press-kit-programmatic-surface` are separate top-level consumers. Their
  dependency on this feature is the producer edge for capacity/image guidance
  and render-manifest observations; no parent-epic ordering is needed.

## Simplification opportunity

Keep one package-admission and evidence vocabulary instead of two competing
"manifest" and "contract" objects, while preserving the crucial distinction
between declarations and observed render truth. Do not add a universal layout
IR, card engine, or speculative feature-level API signatures.

## Acceptance evidence

- A documented descriptor can be admitted only as a reviewed,
  operator-installed package and includes identity, source, content mapping,
  assets, capabilities, fixture evidence, and previews.
- Imported capacity/previews are verified rather than trusted. The CSS adapter
  produces a distinct per-render report with actual geometry, fit/overflow,
  font and asset findings, and build provenance.
- Malformed or hostile package fixtures cover traversal, symlink, expansion,
  XXE, package-root filesystem/network, resource-bound, output-bound,
  isolation, and cancellation behavior.
- Fit checks perform layout/typesetting even when serialization is skipped;
  capacity guidance is grounded in test fixtures and does not promise an exact
  count independent of wrapping or other layout effects.
- Current content-selection/truncation policy remains explicit and observable
  through the adapter. No registry or contract refactor silently drops those
  policies.
- A small card-shaped schema/binding fixture demonstrates envelope portability
  without pulling PressContent fields into it. No card rendering adapter,
  board-game product core, or production workflow migration is required.
- Contract tests do not require a production Typst renderer or an IDML bridge.
  Those engine-specific paths may consume the accepted contract later.

## Design-to-autopilot handoff (operator, 2026-09-07)

The operator agreed to design the full remaining epic before transferring
main orchestration to GLM-5.3: artifact contract, minimal primitives, Typst
execution, and IDML interchange. Freeze producer interfaces first, then design
dependent consumers against those declared contracts. Dependencies still gate
implementation readiness; a completed design does not claim its code exists.
Stop this pass before implementation. Keep Codex implementation workers and
Astra review; do not inherit GLM for workers. The operator changes the main
model through Pi's model picker after the implementation-ready handoff.

A fresh Astra architecture consultation confirms two material scope decisions
must be resolved before writing final interfaces or advancing stage:

1. **Execution guarantees:** recommended first slice is directory+JSON admission
   for reviewed, trusted source-bound CSS adapters, with explicit rejection of
   unavailable required capabilities. Defer hard CPU/memory/process-tree
   containment to the proposed Typst execution owner inside this epic before
   any imported executable template is run. Alternative: deliver full containment here,
   which requires a larger runtime/provisioning design. Current shared Chromium
   has deadlines and page concurrency, not demonstrated aggregate hard limits;
   agent cgroup controls are not writable. Tool presence is not enforcement proof.
2. **Report floor:** recommended first slice measures print-DOM geometry/fit,
   actual selection/truncation/fallback and image readiness/resource failures.
   Mark glyph-font use, uninspected PDF geometry and uncaptured resource-byte
   identity as not observed rather than fabricating completeness. Alternative:
   require those measurements now, with explicit font/PDF instrumentation scope.
   Requested page size, DOM geometry and emitted PDF geometry are distinct.

These recommendations refine promises in the brief and are PENDING operator
approval, not silent reductions of guarantees. After approval, align this
feature, epic and consumer prerequisite assumptions, then finish exact units,
errors, meaningful tests, checkpoints and the bounded autopilot entry prompt.
No implementation or main-model switch has occurred in this design step.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — package boundary and
  design-authority regime
- `docs/scribus-bridge-and-finisher.md` — domain-neutral board-game constraint
  and native-tool boundary
- `apps/api/src/services/browser-pdf.ts` — current fit/preflight behavior
- `apps/api/src/services/press-pdf.ts` — current selection/truncation behavior
- `packages/shared/src/press.ts` — current PressContent source model
