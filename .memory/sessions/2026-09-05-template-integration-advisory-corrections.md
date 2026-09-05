# Session note — template integration after Astra advisory (2026-09-05)

## Authority and scope

The operator requested a fresh Astra review, then approved its recommended
corrections. This is a planning revision, not implementation or a completed
feature review. The epic remains implementing (decomposed), and its child
features remain drafting. No render/tool experiment has been performed.
This handoff replaces the execution guidance in the 2026-09-04 snapshot.

## Current entry point

Design `press-kit-template-artifact-experiments` first. It collects real
native Scribus/Scripter input, an IDML with authored reference output, and
a small Typst fixture before production primitive extraction. The existing
CSS registry feature is independently ready.

Astra/local inspection found Typst CLI `0.15.0 (3ae52774)` and no Scribus
executable on PATH. Bun/WASM integration and Scribus/MCP are unverified.
Obtain the operator's actual version and permitted example files; missing
artifacts are evidence gaps, not grounds to claim a synthetic fixture
represents their working pipeline.

## Revised dependency shape

- `press-kit-template-artifact-experiments`: no dependencies.
- `press-kit-template-registry`: no dependencies; inventories existing
  products and variants without changing behavior.
- `press-kit-template-primitives-compiler`: follows artifact experiments;
  extracts only demonstrated shared primitives.
- `press-kit-template-artifact-contract`: follows experiments + registry;
  defines separate declarations/reports and trusted package admission
  against the existing CSS adapter.
- `press-kit-template-typst-track`: follows primitives + contract;
  implements the additional adapter against that boundary.
- `press-kit-template-idml-interchange`: follows experiments + primitives;
  delivers a tested supported subset, not a prerequisite for Typst.

The two existing press features remain top-level siblings. Their item
frontmatter is authoritative for precise producer dependencies; do not
block them on the whole epic or treat coordination prose as a substitute
for dependencies they actually consume.

## Load-bearing corrections

- Native SLA can remain opaque and be driven through Scripter/MCP. Avoid
  a bespoke parser for now, not Scribus itself; no mandatory IDML detour.
- Package descriptors declare capabilities/assets and carry example
  evidence. Per-render reports measure actual content, resolved geometry
  and fit. Share vocabulary/provenance, not object identity or authority.
- Fit requires layout; a dry run may skip PDF serialization. Tested
  guidance is not an exact independent character budget. Preserve
  explicit existing selection/truncation and pagination policies.
- Registry coverage includes the live-page one-pager, distinct from the
  curated single-page products. Preserve A/B identity, themes,
  orientations/default behavior, and EPK photo modes.
- No whole-site token migration or universal card engine. CSS cascade,
  responsive rules and route aliases remain CSS-specific. Platform content
  adapters may remain PressContent-specific within a portable envelope.
- Separate repeat-layout stability from PDF byte reproducibility. Record
  fonts/assets/engine/time; check print recipes against actual printer
  requirements, not a version floor or swatches alone.
- Start with reviewed operator-installed packages and explicit archive,
  XML, filesystem/network and render resource limits. WASM is not an
  automatic isolation or cancellation guarantee.

## Evidence qualification

`docs/scribus-bridge-and-finisher.md` now distinguishes source-reported
capabilities, dated version observations and untested assumptions. It
no longer treats old tags as proof of repository dormancy, absence of a
located spec as proof none exists, or the WIP manual title as proof of its
version-tracking policy. Native/MCP, IDML fidelity and print finishing
remain experiments, not verified platform integrations.

The epic records the accepted advisory findings. Durable direction lives
in `docs/typesetting-toolchain-landscape.md`; feature design and subsequent
findings belong in the items. No production code, installations, package
updates or output fixtures were changed by this correction pass.
