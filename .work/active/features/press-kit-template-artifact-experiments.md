---
id: press-kit-template-artifact-experiments
kind: feature
stage: done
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

Typst CLI was found at 0.15.0 (`3ae52774`). The operator has installed the
Scribus 1.6.6 AppImage; the runtime preflight below verifies headless Scripter
startup and API availability, not template/export fidelity. Bun/WASM bindings
and MCP are not production-validated. The temporary Bun API probe in the
design section verifies only the named operations; the reproducible fixture
matrix remains to be implemented. Record exact tool/build identities and
actual results rather than treating installation as a complete render pass.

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
`6ee0227`. The operator subsequently confirmed they retain originals and
permit modifying the supplied scripts for Sublimate. Record hashes of actual
inputs and changes; that git ref alone does not identify the recipe. Preserve
the SLA baseline before any native open/save conversion, and compare output
before accepting the modernized document.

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

## Runtime preflight (2026-09-06)

The operator installed the official Linux x86_64 Scribus 1.6.6 AppImage,
linked as the agent user's `scribus` command. Its SHA-256 matches the
release-page checksum:
3919deb7d93ea46377c041074ebe48cba15258ed0a4fe07dde8290b5efb4442e.
The launcher's “experimental bundle” banner describes the packaging; the
program reports Scribus 1.6.6, not a 1.7 development build.

A bounded Xvfb launch with isolated preferences executed a temporary probe
through `-g -ns --prefs <isolated-directory> -py <probe>` and exited 0.
It imported `scribus`, ran `getFontNames`, and reported embedded Python
3.12.3. The supplied recipe's relevant API names are present: ImageExport,
PDFfile, getAllObjects, copyObjects, pasteObjects, moveObject, newDocument,
openDoc, saveDocAs, closeDoc, getPageSize and textOverflows; PAGE_1 and unit/
orientation constants are available under `scribus`. Presence is not proof
that the borrowed scripts' argument or export behavior is compatible.

The runtime inventory lacked Arial Regular/Bold/Bold Italic and Verdana
Regular. The operator explicitly approved open-font substitution; the native
input preparation below records that change. No document was open during the
initial runtime probe. Ephemeral receipts:
/tmp/snc-scribus-preflight.Cqn769/result.json and launch.log; durable findings
are summarized here.

## Open-font native baseline preparation (2026-09-06)

The operator explicitly approved changing to open fonts. Updated the source
Template.sla with eight asserted font-attribute substitutions only; dimensions,
content fields, styles and legacy format marker are otherwise unchanged.
Sublimate source commit: `41f5193` (Template.sla + README only; the supplied
borrowed scripts remain untracked and untouched).

Mapping and installed font provenance:
- Arial Regular → Liberation Sans Regular.
- Arial Bold → Liberation Sans Bold.
- Arial Bold Italic → Liberation Sans Bold Italic.
- Verdana Regular → DejaVu Sans Book.
- Debian packages: fonts-liberation 1:2.1.5-3 (SIL OFL 1.1) and
  fonts-dejavu-core 2.37-8 (Bitstream Vera license; DejaVu changes public
  domain). Their installed copyright files were inspected. No font binaries
  were copied into either repository.
- Updated Template.sla SHA-256:
  abfdaa1ceb4689d27d82c7c707d32395a19895dbdaff9d6f47ba88d6abafdef2.

Verification used isolated temporary inputs/preferences/output, not the
borrowed shell/export scripts. The bundled generator CLI merged the 15-row
sample from the mapped legacy template; a bounded Scribus Scripter probe
opened it, inspected every text frame, and exported all 15 pages. PDF page
size is 500×720 points. `textOverflows` reported no overflow in any frame;
`pdffonts` confirms embedded Liberation Sans Regular/Bold/Bold Italic and
DejaVu Sans, with no Arial/Verdana dependence. A vision-capable Luna reviewer
read pages 1 (vertical) and 7 (horizontal) and found the intended content
legible and within the canvas; the H content is rotated within that canvas.
This is not a claim of fidelity to unavailable proprietary-font output or
validation of the full print/TTS imposition workflow.

### Format conversion regression (unpatched generator)

Native save/reopen through Scribus 1.6.6 preserved the blank mapped template's
object measurements and rendered pixels. But merging the modernized template
with the bundled generator produced different pixels on all 15 pages, despite
zero reported text overflow. The same vision check found severe crossing
borders and clipped/obscured content in modern-generated pages 1 and 7.

Inspected mechanism: legacy PAGEOBJECT directly contains ITEXT/para; native
1.6.6 saves nest these in StoryText. The generator's empty-text cleanup removes
the inner StoryText rather than the containing PAGEOBJECT in that shape,
leaving inactive orientation frames behind. The legacy merge has 65 total
PAGEOBJECTs; the unpatched modern merge keeps 135. That modernized output
was rejected. The focused repair and accepted conversion below resolve this
specific defect; retain this failed case as a regression example. Successful
open/save or zero-overflow checks alone are not an end-to-end pass.

Local receipts are copied under Sublimate's gitignored
output/open-fonts-2026-09-06 directory: cards-legacy.pdf (accepted font smoke
proof), cards-modern.pdf (failed conversion diagnostic), representative PNGs,
and input/template/card comparison JSON. Working probes are ephemeral under
/tmp/sublimate-fonts.TbQGdy. These are pre-fix diagnostics, not the current
patched generator's output.

## Upstream generator comparison (2026-09-06)

At the operator's suggestion, cloned upstream ScribusGenerator into an
isolated temporary checkout and compared it with the bundled 3.0.0 python3
copy. Upstream master currently identifies itself as 4.0.0; tested exact
commit `2b2f1ffd142de19a78686dffa2fe16a27d5d1982` (2026-01-09). The Python 3
line is now master; legacy Python 2 is archive-python2-scribus1.5.x. The 4.0
tag points to `fdd8771` (2024-04-17); the tested master commit includes later
fixes. Runtime source retains the MIT license. These are observed refs and
source claims, not inferred maintenance or arbitrary future compatibility.

Sources:
- [Pinned README](https://github.com/berteh/ScribusGenerator/blob/2b2f1ffd142de19a78686dffa2fe16a27d5d1982/README.md)
- [Pinned backend](https://github.com/berteh/ScribusGenerator/blob/2b2f1ffd142de19a78686dffa2fe16a27d5d1982/ScribusGeneratorBackend.py)

Relevant changes include CSV row-range handling, multi-record/multi-page merge
fixes, a CLI help-format fix, and a macOS GUI. However, `remove_empty_texts`
has the identical Python AST to the bundled function, including its assumption
that ITEXT's parent is the object to remove.

Executed both the open-font legacy SLA and its native 1.6.6 saved form through
the upstream CLI with the same 15-row CSV, isolated HOME/output and disabled
Python bytecode writes. Rendered each merged document in Scribus 1.6.6 and
compared all page pixels at the same 900-pixel raster scale against the bundled
generator results:
- Legacy input: all 15 page rasters match the accepted font smoke baseline;
  65 PAGEOBJECTs, no reported text overflow.
- Modern input: all 15 page rasters match the already-rejected corrupt output;
  135 PAGEOBJECTs, again no reported text overflow.

Result: upgrading alone does not resolve modernization. The operator approved
using this exact upstream pin plus a separately tested cleanup fix; that
adoption and native conversion are completed below. Unmodified upstream must
not be treated as equivalent to the patched local tree.

No vendored files or source template were changed in this comparison. Local
receipts are under /tmp/snc-sg-upstream.iJw2qG (checkout, merged files, PDFs,
page PNGs, render-report.json and comparison.json). This does not complete
the broader experiment feature or its separate IDML/MCP legs.

## Accepted upstream upgrade and native conversion (2026-09-06)

Completed standalone repair `story-fix-scribus-modern-cleanup` with bounded
inline review. Full story evidence is recoverable at platform git ref
`35b39c6`; the terminal item is archived as a bodyless stub.

Sublimate source commits (all local, no push):
- `a1d37d7`: vendor upstream master 2b2f1ff (4.0.0) with MIT license and
  exact provenance; obsolete vendor bytecode/metadata removed.
- `727f22d`: minimal local cleanup patch and six unittest/CLI regression
  tests. Remove the actual PAGEOBJECT after modern StoryText becomes empty;
  guard against treating the last child as a preceding paragraph at index 0.
- `b561ec0`: accept the native Scribus 1.6.6 Template.sla save only after
  the repaired modern merge passed rendered comparison. The source README
  and ScribusGenerator/UPSTREAM.md document the required local patch.

Verification: the bundled and unmodified upstream implementations failed
three assertions in six regression tests; the patch passes all six, including
the actual modernized source-template CLI merge. Re-ran both legacy and
modern 15-row inputs, obtaining 65 PAGEOBJECTs in each. Scribus 1.6.6 exports
both without reported text overflow; all 15 pages from each match the accepted
open-font baseline in RGB pixels at the same 900-pixel scale. The two-page
baseline vision review is not represented as 15 new visual inspections.

Template.sla is now natively saved in 1.6.6 format, with unchanged dimensions,
placeholders and approved open-font choices. Current SHA-256:
1d589184ca427fce8e2a7cafca39873c2618caf2d30d6e1181b466ddb92819da.
This is a real Scribus save, not a hand-edited format marker. Source tests:
`PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -v` from
Sublimate root. Local render receipts: /tmp/sublimate-cleanup-fixed.ZSzGXP.
The borrowed print/TTS exporter files remain untouched and untracked there.

## Table-games handoff and Platform boundary

The operator separated game-exporter continuation from Platform's evidence
work. The parent SNC agent established the table-games scope; its
[table-games entry point](../../../../games/table/AGENTS.md)
records the source checkpoint and canonical NextUp item. That scope's NextUp
.work and ARD .research are initialized.

The Sublimate implementation is committed at c79df99; its independent review
and imposed-sheet visual checks remain pending. On 2026-09-07 the table-games
owner confirmed import into its canonical NextUp item, sublimate-export-adaptation
(SNC-root path: games/table/.work/active/sublimate-export-adaptation.md).
The full original record is preserved byte-for-byte there and in platform git
history at c25b422. Platform retains only a transferred archive ref with stage
review, not a delivery-completion claim. Do not duplicate its work ownership.

This Platform experiment has no lifecycle dependency on finishing the game
exporter. The pinned native load/merge/render evidence and font/format findings
above are sufficient Scribus inputs for its next design pass. Treat unreviewed
game exporter code as a candidate/example, not a supported Platform library.
Continue here with a press-shaped Typst CLI/Bun-WASM probe and a separate
IDML/reference-PDF fidelity probe, then derive the minimal shared primitives
and descriptor/report vocabulary from measured evidence. Do not spend further
Platform work on card imposition, TTS grids or game-tool convenience features.

## Known limits and ownership

- The modern open-font baseline is verified on Scribus 1.6.6 with the pinned
  generator and documented local patch. Original-font equivalence is not
  claimed. Preserve baseline evidence and patch provenance on later changes;
  do not redistribute game/font assets without permission.
- Games-side exporter c79df99 is implemented with worker-reported tests and
  native outputs; its pending review/visual acceptance belongs to the table-
  games handoff, not this feature. No physical-print or live TTS-import
  certification is claimed.
- The paired IDML/reference geometry corpus is acquired and tested. Native
  import completes, but fidelity fails; font provenance differs across the pair
  and photo/crop behavior is not exercised. This is a bounded negative result,
  not production IDML acceptance.
- The Typst probe covers synthetic press content through CLI0.15.0 and
  WASM0.14.2, not arbitrary templates or matched-version engine equivalence.
  Resource observations do not establish an API-process sandbox.

The two Platform evidence checkpoints are verified and the feature is at
review. Production primitives, package contracts and adapters remain separate
features. Further game exporter work is not part of this completion claim.

## Platform experiment design (2026-09-06)

### Scope and architectural choice

Continue on Platform only. Native Scribus load/merge/render evidence above is
an input snapshot; games-side exporter review, polish and MCP ergonomics are
not lifecycle gates. Two independent checkpoints cover the remaining learning:
a press-shaped Typst CLI/Bun-WASM probe, then a separately evidenced IDML
fidelity probe. Do not claim the feature complete until the required evidence
exists. MCP has no distinct Platform operation to compare at this stage; record
it as unvalidated/deferred, not a successful experiment.

Choose a small, standalone experiment package under
`scripts/experiments/press-templates/typst/`, outside production workspaces.
Rejected: adding the compiler to the API before evidence, and building a
universal render/primitive layer before the second engine works. Dependencies
are pinned in this package's own manifest/lock; production manifests remain
unchanged. Use the operator-approved domain docs and epic as foundations.

### API evidence before implementation

A temporary install/probe verified the published 0.7.0 packages:
`@myriaddreamin/typst.ts`, `typst-ts-web-compiler`, and `typst-ts-renderer`
(Apache-2.0). The compiler's actual embedded `sys.version` is 0.14.2, while
local CLI is 0.15.0. Preserve that distinction; cross-engine differences must
not be attributed to Bun/WASM alone. The release-candidate dist-tag is not
needed for this baseline.

Verified initialization: local WASM bytes via `getModule`, binary fonts via
`loadFonts(..., { assets: false })`, `addSource`, `mapShadow`, and
`runWithWorld` with `world.compile`, `world.query`, `world.pdf`. The probe
compiled and returned real fit metadata with no fetch attempts. Query the
world directly: the published convenience `compiler.query` adds another
JSON parse; do not depend on it without a dedicated check. The Promise-returning
API must not be assumed nonblocking; measure event-loop/cancellation behavior.

### Units and exact boundaries

- `fixtures/press.typ`, `fixtures/content.json`, `fixtures/hero.svg`, and
  licensed `fixtures/fonts/`: synthetic press one-sheet (not campaign copy or
  a product design), fixed Letter page/margins and named content/image slots.
  Record all hashes and font licenses. One small direct template is enough;
  no production token compiler. Capture page/content dimensions in points,
  label measured metadata, and fail strict output when actual layout exceeds
  the available region. Never infer fit from string length.
- `cases.ts`: fixtures for normal content, equal-length narrow/wide text that
  actually wraps differently, overflow, missing font and missing image/file.
  Each declares an expectation; measurements are emitted separately. Include
  small read/parse validation tests, not a new content schema framework.
- `wasm-worker.ts`: one process-bound compiler runner with local font/WASM
  inputs, diagnostics and observed fit metadata. Use `runWithWorld` to keep
  query and PDF results tied to one execution. Probe repeated use and
  input changes explicitly; clean up or end the isolated process on errors.
- `run.ts`/`process.ts`: CLI and Bun worker execution, bounded output/time,
  owned-process termination and receipt collection. CLI uses explicit root,
  isolated package cache, explicit font path, ignored system/embedded fonts,
  and fixed creation time. Do not claim a package cache is a network sandbox.
  WASM defaults must not fetch fonts/packages; block and record fetch attempts.
- `tests/*.test.ts`: Vitest checks for fixture expectations, process deadlines,
  diagnostics/status interpretation, missing output and input/provenance
  preservation. Use actual engine runs for engine behavior, not mocked fit.
- `README.md`, `results/` (generated, ignored), and a bounded committed evidence
  summary: commands, exact versions/hashes, repeatability/limitations, output
  paths, and primitive candidates actually supported by these observations.

```ts
type Engine = "cli" | "bun-wasm";
type ProbeStatus = "fit" | "overflow" | "diagnostic" | "timeout" | "failed";
interface ProbeCase { id: string; content: Record<string, unknown>; expected: ProbeStatus }
interface FitObservation { widthPt: number; heightPt: number; limitPt: number; fits: boolean }
interface ProbeResult {
  caseId: string; engine: Engine; engineVersion: string; status: ProbeStatus;
  fit?: FitObservation; diagnostics: string[]; elapsedMs: number;
  peakRssBytes: number | null; outputSha256?: string;
}
async function runCase(engine: Engine, fixture: ProbeCase, outputDir: string): Promise<ProbeResult>;
```

These are experiment-local records, not the eventual package descriptor or
production render report. CLI measurement may compile/query without strict
assertion to collect overflow dimensions, then strict PDF execution must reject
that same oversized content. Record the two invocations and inputs honestly.
Missing-font warnings must be surfaced even if an engine emits PDF bytes.

### Verification

Run each ordinary fixture repeatedly with pinned inputs. Record cold and warm
behavior separately; measure event-loop liveness and terminate a deliberately
long-running child under an external deadline. Memory values may be unavailable
or lower-bound samples; label them, never manufacture a precise peak. A stopped
child proves that boundary's cancellation, not safe API-process WASM execution.

Inspect PDF page size/text, rasterize successful outputs, compare repeat runs
within each engine, and visually inspect the press fixture. Compare across the
0.14.2/0.15.0 engines only as version-skewed observations. Test font/image
failures, loud overflow and the equal-character different-wrap case. Preserve
source inputs and production manifest/lockfiles. No platform API suite is
needed unless production code changes; run the isolated package's tests and
actual fixture commands instead.

### IDML checkpoint

The acquired Paged Media geometry corpus provides the author-generated IDML
and its original InDesign-exported PDF with explicit metadata and public-corpus
licensing. Source pin, font derivation, hashes, pairing limits and negative
native comparison are recorded in `scripts/experiments/press-templates/idml/`.
SimpleIDML's ambiguous pairing/asset rights were not adopted. The original
reference PDF was not regenerated or altered to match the candidate.

### Order, simplification and review

- `press-template-typst-probe`: implement the small reproducible Typst evidence
  package; no dependence on game-exporter completion or IDML availability.
- `press-template-idml-probe`: independent acquisition and native comparison;
  completed with a negative fidelity outcome.
- Reconcile primitive candidates and remaining gaps in this feature after its
  checkpoints. Do not advance production prerequisites on hypothetical evidence.

Stories are checkpoints, not separate review units. One cohesive Typst worker
(Luna xhigh) is sufficient; no broad fan-out. Child verification closes the
checkpoint directly; standard fresh feature review waits for the feature's
actual integrated completion. Risks: version skew, apparently asynchronous
WASM that blocks, missing-resource fallback masked by output bytes, premature
universal contracts, and research-negative claims stronger than the search.

## Implementation notes and integrated evidence

- Execution: one Luna xhigh worker for the Typst package, host-owned bounded
  IDML acquisition/native comparison and corrective verification. Two child
  checkpoints are done; no independent child-story reviews were introduced.
- Typst: commits 077af07, d9ac300 and 1fbbb44. Nine isolated Vitest tests passed
  again under host verification; 24 CLI/WASM case runs match their declared
  expected outcomes. Same 600-character narrow/wide bodies measured about
  335.61pt and 438.63pt; normal fit about 320.89pt; overflow about 2145.91pt is
  rejected by strict output. Missing-font warnings remain diagnostic even when
  bytes are emitted. CLI0.15.0 and WASM0.14.2 are reported separately.
- The host rejected the first generic heartbeat-only cancellation evidence and
  required a real WASM stress run. Actual embedded engine self-limited the
  infinite loop with a diagnostic before the external deadline; no forced kill
  or in-process cancellation safety is claimed. Host tests confirm malformed
  worker output/absent files cannot be accepted as fit.
- Typst normal CLI visual inspection found legible contained content, hero and
  marker. The CLI and WASM normal PNGs are decoded-pixel identical in the
  recorded run; an apparent blank second image in the viewing tool is rejected
  as rendering evidence because pixel contents and extracted PDF text agree.
- IDML: commit e08ac8c acquires the MPL/OFL fixture and runnable native probe.
  All20 variant labels and page counts match the reference. Native import
  requires all four declared font faces even with -g; isolated font setup
  resolves that modal. It then exports20 Letter pages instead of the reference's
  A4 pages. Visual page1 comparison confirms displaced text and a clipped shape.
  Expected Open Sans versus reference-embedded Minion differs; no typography
  equality or broad IDML/photos/crops guarantee is asserted.
- Evidence and commands: `scripts/experiments/press-templates/typst/EVIDENCE.md`
  and `scripts/experiments/press-templates/idml/EVIDENCE.md`. Inputs/locks/licenses
  and concise summaries are committed; generated receipts/artifacts are ignored.
- No production API/web/shared manifests or code changed, and no games-side
  continuation occurred in this Platform run. No production suite was run for
  these isolated probes. No push.
- Scope discipline: actual primitive candidates are point units/page boxes,
  exact font/asset identity and diagnostics/provenance. No universal layout
  model, production renderer adoption or successful IDML bridge is claimed.
  Standard fresh feature review is the next integration boundary.

## Review findings (2026-09-06)

One standard fresh Astra feature review completed. The reported positive
Typst and negative IDML observations are supported, but four P2 harness
integrity issues are accepted as current-cycle blockers before closure:

1. Bound worker shutdown across initialization, READY-to-COMPILE_START and
   failure phases; escalate TERM-resistant children and await reaping.
2. A nonexistent CLI executable must be an invocation failure, not a matching
   expected missing-resource diagnostic. Validate relevant diagnostic meaning.
3. Validate native IDML receipt shape/count and independently check the exported
   PDF total; mismatch within the candidate's own evidence is verification
   failure, not a legitimate reference-versus-candidate fidelity difference.
4. Record hashes of the exact generated Typst case JSON consumed by both
   engines, not only the separate static base fixture.

Closure is fix-verification only under standard weight; no second independent
pass is requested. No production-adapter work, matched-version guarantee,
Rust-renderer adoption or stylistic refactor is required by these findings.

### Fix verification

All four accepted findings are resolved and receiver-verified:
- f3443ee adds separate lifecycle/compile watchdogs, TERM→KILL escalation and
  reaping; real-child tests cover READY-without-compile and TERM-resistant
  initialization failure. CLI launch/crash/invalid-version failures no longer
  satisfy a negative fixture, and exact generated case JSON is hashed.
- e02cbf2 validates IDML receipt shape/count and independently checks the PDF's
  actual total before comparing it with the reference. An under-reported
  candidate is rejected; a consistent shorter candidate is allowed as valid
  negative fidelity evidence.
- Host reran nine Typst Vitest tests (including 24 real engine results) and
  four IDML unittest/real-PDF tests. The post-fix native IDML probe completed
  with the same negative fidelity outcome.
- Host checked all24 result content paths against their exact recorded hashes.
  Final normal CLI/Bun images match the previously visually checked images in
  decoded pixels; no new visual deviation was introduced by the fixes.

No unresolved current-cycle blocker remains.

## Review (2026-09-06)

**Verdict:** Approve with comments after verified corrections.

**Policy:** standard (default), one fresh Astra xhigh integrated feature pass.
The reviewer initially requested the four harness fixes above; the receiving
agent verified those fixes and closes without another independent pass, as
required by the standard policy. Child stories were verification checkpoints,
not separate review units.

**Blockers:** none unresolved; four fixed in f3443ee/e02cbf2 and verified in
631bed6. **Important / Nits / Rejected:** none beyond the accepted experiment
limits already recorded.

The evidence feature is complete, not the production integration epic. Its
results support a bounded Typst experiment and reject fidelity for the tested
IDML→Scribus input/build. They do not certify arbitrary templates, typography
across mismatched source fonts, photo/crop handling, public package admission,
matched engine versions, in-process cancellation, or commercial print. MCP and
games-side continuation remain outside this Platform completion claim.

Retain this full item while its parent epic is active. Downstream design must
consume these explicit limits rather than turning a completed negative probe
into a supported-bridge promise.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — Typst and IDML lanes, platform
  boundary, and design-authority regime
- `docs/scribus-bridge-and-finisher.md` — native Scripter boundary, IDML bridge,
  finisher constraints, and operator board-game recipe
- `apps/api/src/services/press-pdf.ts` — current CSS/Chromium output behavior
  whose observable fit and truncation rules the fixtures must respect
- `apps/api/src/services/browser-pdf.ts` — current layout fit/preflight signal
