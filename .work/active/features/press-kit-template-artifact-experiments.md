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
updated: 2026-09-06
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

## Native example located (2026-09-06)

The operator supplied the [Sublimate example](../../../../games/table/sublimate_LCG/README.md)
(SNC root: games/table/sublimate_LCG), clean at git ref `6ee0227` during
read-only inspection. This clears the missing-native-source prerequisite
for beginning feature design; it is not a successful rendering experiment.

Files relative to that example:
- `Template.sla`: saved format marker `Version="1.4.8"`, one 500×720 document
  page. This is a file format/version observation, not the operator's current
  installed Scribus version or a print-size recommendation.
- `Template.csv`: 15 card rows, horizontal and vertical content columns;
  every `%VAR_…%` placeholder found in the template has a matching column.
- `ScribusGenerator/ScribusGeneratorBackend.py`: bundled version
  `3.0.0 python3`, MIT header, with PDF export via `scribus.openDoc`,
  `scribus.PDFfile`, and `save`. The bundled README distinguishes its Python 3
  generation (Scribus 1.5.6+) from the older Python 2 generation. Verify
  actual import/execution on the selected build rather than conflating that
  support claim with the template's 1.4.8 save marker.
- The template names Arial Regular/Bold/Bold Italic and Verdana Regular;
  no nonempty PFILE/PFILE2/PFILE3 image references were found. Font files
  are not bundled in the project-level example. Do not silently substitute
  fonts and call it a fidelity pass.

Input SHA-256 observations:
- Template.sla: ecc9f70cb44113d26cba61dfe38f83d8cf8f3de8b6ff5a9821b7cf533d8ac328
- Template.csv: abc934d87664c875419d4027dace3432aba715c2e5b7e181b50c05a9eb4ffe8e
- ScribusGeneratorBackend.py: ef40a87a81d4e696a339cbfc1fb5c248f7c7e8a6f03030d86b29f66e1838d063

## Remaining evidence gaps

- Confirm the operator's actual tool versions and licensed font availability
  before comparing native layout. Keep input originals read-only; use local
  disposable copies and do not redistribute game/font assets without permission.
- No project-specific print-and-play imposition or TTS PNG exporter/reference
  output was found here; the documented baseline covers mail merge and PDF
  export. Another recipe may extend it. This does not prevent designing the
  available native baseline, but do not claim the full production flow is covered.
- A representative licensed IDML plus authored reference PDF/assets is still
  needed for the separate fidelity leg; it may be separately sourced.

No source files were copied or modified and no tools/scripts executed during
this inventory. The feature stays drafting. Proceed to feature-design using
the real native example, retaining explicit gates for missing evidence rather
than substituting synthetic results.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — Typst and IDML lanes, platform
  boundary, and design-authority regime
- `docs/scribus-bridge-and-finisher.md` — native Scripter boundary, IDML bridge,
  finisher constraints, and operator board-game recipe
- `apps/api/src/services/press-pdf.ts` — current CSS/Chromium output behavior
  whose observable fit and truncation rules the fixtures must respect
- `apps/api/src/services/browser-pdf.ts` — current layout fit/preflight signal
