---
id: press-kit-template-artifact-experiments
kind: feature
stage: drafting
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-05
updated: 2026-09-05
---

# Native artifact experiments and evidence harness

## Brief

Build a bounded executable harness and evidence deliverable, not a generic
research survey. It runs before portable package claims, production adapters,
or any site migration. The harness compares real native artifacts and the
small Typst input under controlled fixtures, records what each tool actually
supports, and leaves a reproducible evidence bundle for the downstream
primitives and artifact-contract features.

Implementation must obtain an operator-supplied working native recipe before
running the experiment:

- a native `.sla` plus the operator's `scribus-generator`/Scripter recipe,
  exercised only on disposable copies;
- a representative licensed IDML file, authored reference PDF, and the assets
  used by that reference; and
- a small Typst source document representative of the intended template
  boundary.

The currently reported environment observations are planning inputs, not
passing results: the `typst` CLI was found at 0.15.0 (`3ae52774`), Scribus is
absent from `PATH`, and Bun/WASM bindings plus MCP have not been validated.
This planning pass does not acquire files or install tooling. Implementation
must obtain the files and install or invoke appropriate isolated tooling, then
record exact tool/build identities rather than assuming these observations
are sufficient.

## Experiment order and boundaries

1. **Native baseline first.** Run the opaque native `.sla` through the
   operator-supplied Scripter recipe, using disposable copies and the exact
   native inputs. Do not parse or generate SLA as a platform interchange
   format.
2. **MCP increment second.** Repeat only the useful baseline slices through
   the candidate MCP path and record incremental value, failure modes,
   startup cost, and resource behavior. MCP does not replace the native
   baseline or turn SLA into a platform-owned format.
3. **IDML fidelity separately.** Compare the representative authored IDML and
   reference PDF/assets as a distinct interchange/fidelity experiment. An
   IDML detour is not mandatory for the native flow.
4. **Typst separately.** Exercise the small Typst source through the toolchain
   that can actually be isolated and measured. Do not claim Bun/WASM support
   until the harness proves it.

The operator's board-game production remains outside the platform. The
harness may use its recipe as evidence and a design constraint, but it does
not migrate that production flow or add an SLA parser/generator here.

## Fixture matrix

Every engine is run against the same authored content where the format makes
that possible:

- a normal fixture that should fit;
- an equal-length, differently-wrapping fixture, so line-break sensitivity is
  visible even when character counts match; and
- a deliberate-overflow fixture that must fail loudly or report overflow,
  rather than silently shrinking or dropping content.

Fixture manifests include exact hashes for source files, fonts, images, and
other assets. Each run records engine and build identity, OS/runtime, wall
clock and timestamp, configuration and parameters, input geometry, resolved
geometry, overflow/fit findings, missing-font findings, and output hashes.
Reports also cover elapsed duration/deadline outcomes, cold-start stability,
interruption/cancellation, resource usage, and repeated-run stability.
Timestamp metadata is recorded separately from layout determinism; raw
byte-identical PDFs are not required if the
layout result is stable and the metadata difference is explained.

If the Scribus finisher is exercised, the evidence names the exact tested
build and the actual printer recipe: ICC profile, PDF/X output intent,
trim/bleed, embedded or substituted font files, effective image resolution,
and any other print settings. A broad version floor alone is not evidence of
an interoperable PDF/X result.

## Acceptance evidence

- An executable, isolated harness runs all fixtures and emits a reproducible
  evidence bundle with the required provenance and observations.
- The native Scripter baseline is complete before the MCP comparison is
  interpreted; the MCP section reports incremental value rather than a
  generic capability list.
- IDML fidelity and Typst behavior are separate result sections with explicit
  unsupported cases, not a blended score or an implicit dependency on either
  engine.
- The deliberate overflow fixture demonstrates a loud, inspectable result;
  the equal-length wrapping fixture demonstrates why tested capacity cannot
  be reduced to an independent character-count rule.
- Interruption, resource, missing-font, and cold-start behavior are recorded
  for the tool path that is actually run. WASM is not treated as safe merely
  because it is WASM.
- A measured unsupported capability or failed candidate is a valid experiment
  finding, not permission to force the integration to pass. Downstream design
  must resolve any capability gap its promised output depends on. Missing
  representative inputs or an unrun experiment remain explicit blockers to
  that evidence claim, not successful negative results.
- No site templates, existing press routes, or board-game production are
  migrated as part of the experiment. Downstream work may use only evidence
  that the harness actually produced.

## Blocker — representative operator inputs (2026-09-05)

A bounded search under the SNC checkout found no `.sla`, `.sla.gz`, `.idml`
or `.typ` examples, and no Scribus generator/Scripter recipe references in
project Python/shell/config source under games and scripts. This establishes
absence in the searched checkout, not absence from the operator's machine.
The working board-game recipe described in the brief has not been supplied
at a known accessible path.

Required to proceed with this evidence feature:
- a permitted disposable copy of the working native SLA, spreadsheet/sample
  input, generator/Scripter recipe, and referenced fonts/images;
- the operator's actual Scribus/tool versions and permission/license terms
  for retaining any example assets; and
- a representative IDML and its authored reference PDF/assets (operator input
  or a licensed source whose reference output is available).

No synthetic fixture can stand in as proof of the real workflow. A small
Typst source can be authored during implementation, but it does not resolve
the native/IDML evidence gaps. No files were acquired, tools installed, or
render claims made during this check. The feature stays drafting; the
independent registry feature can proceed. Remove this blocker when the
inputs are accessible and provenance is recorded, then run feature-design.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — Typst and IDML lanes, platform
  boundary, and design-authority regime
- `docs/scribus-bridge-and-finisher.md` — native Scripter boundary, IDML bridge,
  finisher constraints, and operator board-game recipe
- `apps/api/src/services/press-pdf.ts` — current CSS/Chromium output behavior
  whose observable fit and truncation rules the fixtures must respect
- `apps/api/src/services/browser-pdf.ts` — current layout fit/preflight signal
