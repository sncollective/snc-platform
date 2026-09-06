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

## Borrowed export recipe supplied (2026-09-06)

The operator added `PlayKitAll.sh`, `PlayKitPrint.sh`, `PlayKitTTS.sh`,
`exportDeck.py`, and `exportImages.py` to the same Sublimate checkout.
They explicitly identified these as a different project's scripts requiring
adaptation. They are untracked additions there, not part of source ref
`6ee0227`. Leave originals untouched and record hashes of the actual inputs
rather than claiming that git ref alone identifies the supplied recipe.

Observed roles:
- Shell wrappers fetch placeholder Google Sheets URLs, merge multiple named
  card types with `ScribusGeneratorCLI.py --single`, then invoke Scribus's
  embedded Python exporter for print or TTS output.
- `exportDeck.py` rasterizes cards and imposes 9 per print sheet with cut
  lines; its TTS path copies native objects into sheets using a 10-column
  grid with a configured 69-card capacity, then exports PNGs. These are the
  borrowed project's settings, not independently verified TTS requirements.
- `exportImages.py` exports individual pages as PNGs through ImageExport.

Adaptation constraints for design:
- Replace the other project's names/paths/download steps with explicit local
  Template.sla/Template.csv inputs and isolated output paths. Do not run the
  supplied network commands or invent missing spreadsheet URLs.
- Keep source dimensions/units and orientation explicit. Sublimate's saved
  page is 500×720, while the borrowed vertical targets use 500×700 and print
  targets use 2.5×3.5 inches. Do not silently crop, stretch, or relabel them.
  Mixed H/V CSV rows need an explicit orientation/output treatment rather
  than passing one borrowed orientation flag for the entire dataset.
- Correct the supplied count logic in the adaptation, with regression cases
  for empty, one, partial, exactly full, and multiple full output sheets.
  A pure arithmetic reproduction (not a Scribus run) shows the current
  `lastPageCards = cardCount % cardsPerPage` range exports zero cards for
  9/9 or 69/69 and omits the last full sheet for 18/9 or 138/69.
  `range(1, cardCount)` in exportImages omits the final page (14 of 15).
- Validate arguments, resolve supported Scribus constants/APIs on the actual
  runtime (including the unqualified PAGE_1 use), create output directories
  before saving, use per-run temporary names, bound process execution, and
  clean up only experiment-owned outputs even on failure. The existing fixed
  temp.sla/temp paths are not safe isolation boundaries for parallel runs.
- Baseline print/TTS output is still unexecuted. Characterize actual document
  switching/copy-paste, image scaling and export resolution before claiming
  compatibility or fidelity. Do not migrate the board-game production flow.

SHA-256 of supplied scripts:
- PlayKitAll.sh: 1b72a15652ac3e4c74f548f887d86ba045ae72a5af6966bd10c1152fa6d97d9e
- PlayKitPrint.sh: 6363b32e9f8b27cc68b1d469d88b7e4a057ee2d4b62c6c52d62cf071aa54aefe
- PlayKitTTS.sh: 2d4666ac37081d23d09d8adea9d48ec8e06f9aff4dc5a79fa166d6b8765f7d0b
- exportDeck.py: f22387158751dff22723488809455ca53852404b77b8db502510b0a0be5ec882
- exportImages.py: d461afa5b30738f28960840caf1894901028f11ee96d689aa164fb286062af53

## Remaining evidence gaps

- Confirm the operator's actual tool versions and licensed font availability
  before comparing native layout. Keep input originals read-only; use local
  disposable copies and do not redistribute game/font assets without permission.
- Print-and-play/TTS scripts are now supplied as a borrowed recipe requiring
  adaptation, but no matching authored output/reference is provided. This
  enables concrete adaptation design; it does not establish a working
  Sublimate exporter or full production-flow fidelity.
- A representative licensed IDML plus authored reference PDF/assets is still
  needed for the separate fidelity leg; it may be separately sourced.

No source files were copied or modified and none of the supplied export
scripts were executed. Inventory and count checks are not a render pass.
The feature stays drafting. Proceed to feature-design using the native
example and borrowed recipes, retaining explicit gates for missing evidence
rather than substituting synthetic results.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — Typst and IDML lanes, platform
  boundary, and design-authority regime
- `docs/scribus-bridge-and-finisher.md` — native Scripter boundary, IDML bridge,
  finisher constraints, and operator board-game recipe
- `apps/api/src/services/press-pdf.ts` — current CSS/Chromium output behavior
  whose observable fit and truncation rules the fixtures must respect
- `apps/api/src/services/browser-pdf.ts` — current layout fit/preflight signal
