---
id: press-kit-template-idml-interchange
kind: feature
stage: drafting
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: [press-kit-template-artifact-experiments, press-kit-template-primitives-compiler]
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-06
---

# IDML interchange + Scribus bridge

## Brief

Build a bounded, evidence-led IDML interchange lane around a supported subset,
not a promise to preserve every InDesign feature. Use the representative
licensed IDML and authored reference PDF/assets from
`press-kit-template-artifact-experiments` to parse designmap, spreads, stories,
resources, geometry, styles, swatches, and image/font references; write a
minimal machine-generated IDML package from the proven design-primitives
subset and template geometry; and compare the result against the authored
reference.

This feature owns production support and fidelity evidence for the subset that
actually survives the experiment. The IDML path is a separate designer-regime
lane: a designer artifact may be the design source of truth, and the platform
records conformance or unsupported differences through fixed-content
render-fidelity checks. It is not a mandatory detour for the native opaque SLA
plus Scripter flow and it is not a gate for the Typst adapter.

Do not build a bespoke SLA parser/writer in this feature. Its IDML bridge
uses Scribus's importer; native SLA/Scripter is a separate direct path, and
the operator's board-game production remains outside platform code. Use font
files demonstrated compatible with the tested Scribus build, with static
instances as the initial candidate. Record exact files, weights/axes,
fallback policy and hashes, and embedding/redistribution permissions.

## Measured constraint from the Platform probe

The acquired Paged Media geometry corpus and original InDesign reference are
recorded in `scripts/experiments/press-templates/idml/EVIDENCE.md`. Scribus
1.6.6 imports20 pages only after all declared font faces are available, but
exports Letter rather than the reference's A4 and displaces/clips page-1
geometry. Source/reference font provenance also differs, so typography is not
certified. This is negative evidence for that input/build, not universal IDML
failure and not a validated bridge.

Design must establish a passing supported subset and explain which source
constructs are outside it before offering production interchange. Do not copy
this diagnostic importer into production, change inputs merely to hide failed
comparison, or add a new Rust rendering engine just because the source corpus
came from that project. IDML production remains independent of the first Typst
package. Future designer authority still requires reference-output fidelity.

## Scribus and print evidence

The bridge criterion names an exact tested Scribus build selected after
checking the operator's real version and current releases. The source pass's
1.6.6 and 1.7.3 versions are candidates, not automatic pins. Scribus was not
on `PATH` during local inspection; obtain and run the isolated tool before
claiming a pass. A reported 1.6.4 PDF/X bug fix establishes neither a universal
compatibility floor nor a printer-conformance guarantee.

Any PDF/X-4 finisher claim must record the actual tested build and printer
recipe: ICC profile, output intent, trim and bleed, font embedding/substitution,
effective image resolution, and all relevant export settings. A generic
version statement without that recipe is not print evidence.

## Dependency and execution posture

The native-artifact experiment is a direct prerequisite for real files,
tooling observations, fidelity fixtures, and the Scripter/MCP boundary. The
primitives compiler is also a prerequisite, but only its proven cross-engine
subset is consumed. This feature does not require the artifact contract or
Typst production to finish; its supported IDML evidence can inform later
package admission without blocking the native Typst flow.

The trusted package-admission core remains the contract feature's concern.
IDML/XML processing must still be exercised under bounded traversal, symlink,
expansion, and XXE rejection, package-root filesystem/network, CPU/time/
memory/concurrency/output, isolation, and cancellation controls when it is
made an adapter. XML or IDML declarations are not trusted merely because they
came from an authored file.

## Acceptance evidence

- A representative licensed IDML file parses into the supported subset with
  page/spread geometry, styles, swatches, stories, resources, and explicit
  unsupported cases recorded.
- A minimal generated IDML package uses only proven primitives and compatible
  font assets, and opens in the exact tested Scribus build. Opening is just
  a smoke check; reference-output fidelity below is the acceptance evidence.
  Keep results from different builds separately identified.
- Fixed-content render comparisons against the authored reference PDF/assets
  record geometry, image placement, typography, color, and fidelity deltas;
  unsupported features fail visibly rather than disappearing silently.
- If PDF/X-4 is exercised, the evidence includes the exact build and complete
  printer/ICC/output-intent/trim/bleed/font/effective-resolution recipe.
- Native SLA/Scripter execution does not depend on IDML, and Typst production
  is not blocked by this lane. No SLA parser/generator or board-game
  production migration is added.
- Interruption, resource, and XML/package safety behavior is recorded for the
  actual isolated tool path; a claim of safety is not inferred from format or
  WASM alone.

## Foundation references

- `docs/scribus-bridge-and-finisher.md` — IDML bridge, native Scripter
  boundary, Scribus version evidence, and print-finisher constraints
- `docs/typesetting-toolchain-landscape.md` — IDML design-authority regime and
  primitives direction
- `apps/api/src/services/press-pdf.ts` — current CSS/Chromium output to use as
  a comparison lane
- `packages/shared/src/press.ts` — current platform content and image-slot
  model
