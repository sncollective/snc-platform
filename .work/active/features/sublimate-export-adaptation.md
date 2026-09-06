---
id: sublimate-export-adaptation
kind: feature
stage: review
tags: [press, media-pipeline]
parent: null
depends_on: [story-fix-scribus-modern-cleanup]
release_binding: null
gate_origin: null
created: 2026-09-06
updated: 2026-09-06
---

# Adapt the borrowed print/TTS exporters to Sublimate

## Brief

The operator approved adapting the supplied PlayKit shell scripts and Python
exporters for the actual Sublimate template/CSV. Code lives in the separate
Sublimate repository at SNC root games/table/sublimate_LCG; this platform item
tracks the commissioned native-fixture preparation without creating a new
board-game workflow substrate. The broad artifact-experiments feature is not
completed by this delivery.

Replace the other project's multiple templates, Google Sheets placeholders,
and fixed temporary paths with the local modern Template.sla, Template.csv,
pinned/patched ScribusGenerator and Scribus 1.6.6. Deliver local print-and-play
PDFs, TTS texture sheets and individual card previews using the real script
surface. Preserve every selected CSV row, handle empty/partial/full sheets
correctly, and keep source inputs unchanged during export.

## Strategic decisions

- The operator retains originals and authorizes modifying the supplied scripts.
  No Google download, publisher API, platform public endpoint, or game content
  change is included; no push.
- Preserve native artwork aspect. Standard print slots stay 2.5×3.5 inches
  (swapped for H), with centered aspect-fit artwork rather than stretching or
  cropping the 500×720 native page. TTS tiles retain the native aspect.
- Group H and V rows into separate print/TTS sheets, orienting H cards upright;
  preserve relative order and record source row/CardNum mapping for each tile.
- Keep the borrowed 10×7 grid/69-front-card convention with a reserved blank
  last cell; label it as the chosen output recipe, not a claim about all TTS
  import configurations. Print stays a 3×3 grid with cut lines.
- These are home-print/TTS fixtures, not a PDF/X or commercial-print guarantee.

## Simplification opportunity

One local generation path and one layout calculation replace duplicated shell
merge/export sequences. Keep the small native Scripter adapter separate from
host-side orchestration and image packing; do not build a general renderer.

## Design

### Choice and boundary

One local Python orchestrator and one narrow embedded-Scripter adapter, with
three thin shell entry points. Keep pure layout/count logic separately testable.
Rejected: hardcoding another set of names in three shell scripts (duplicates
logic), and building a generic template engine (outside fixture scope).

Source-relative files:
- `PlayKitAll.sh`, `PlayKitPrint.sh`, `PlayKitTTS.sh`: locate their own directory,
  use Python 3, delegate one mode, forward arguments safely and propagate failure.
- `exportDeck.py`: host CLI, input validation, generator invocation, process
  deadlines, native jobs, card rotation, TTS packing and run manifest.
- `exportImages.py`: embedded Scribus adapter for merged-card image/PDF output
  and print-sheet PDF composition. It must not be imported/executed as ordinary
  system Python and pretend that Scribus is available.
- `playkit_layout.py`: card-row metadata, batching and aspect-fit geometry.
- `tests/test_playkit_layout.py` and `tests/test_playkit_pipeline.py`: focused
  unit/process/wrapper contracts. Preserve the existing generator regression suite.
- `README.md`: actual usage, dependencies, output recipe and limitations.

### Core signatures

```python
# playkit_layout.py
@dataclass(frozen=True)
class CardRecord:
    source_row: int       # one-based data row, also merged Scribus page
    card_number: str      # original CardNum; not an output filename
    orientation: str      # normalized H or V

def read_cards(csv_path: Path) -> list[CardRecord]: ...
def batches(cards: Sequence[CardRecord], capacity: int) -> list[list[CardRecord]]: ...
def fit_rect(source_size: tuple[float, float],
             slot: tuple[float, float, float, float]) -> tuple[float, float, float, float]: ...

# exportDeck.py
class ExportError(RuntimeError): ...
def run_command(argv: list[str], *, cwd: Path, timeout: float,
                log_path: Path, env: dict[str, str] | None = None) -> None: ...
def main(argv: list[str] | None = None) -> int: ...

# exportImages.py, called only through Scribus -py
def main(job_path: str) -> None: ...
```

Private job JSON is generated locally by the host, not a public package/API
contract. Card job fields: operation=cards, merged SLA path, output directory,
capture DPI and receipt path. Print job fields: operation=print, output PDF
path, paper orientation/size and ordered pages of image paths with precomputed
fitted rectangles/cut lines. Receipt records completed outputs, page sizes,
counts, overflow findings and runtime identity. Absence of the success receipt
is failure even if Scribus exits zero after catching a script exception.

### Native work first (highest uncertainty)

Inspect the installed Scripter docstrings and verify ImageExport resolution,
newDocument units/orientation, image-frame aspect behavior and PDF page ranges
in an isolated probe before relying on them. Render the merged document once
and export each page with an inclusive range. Report/check every text frame
for overflow; fail visibly instead of silently clipping. Check required open
font availability. Do not run the borrowed PAGE_1/global-constant assumption;
use the module-qualified API verified on 1.6.6.

Capture source pages at 144 dpi initially (1000×1440 for the 500×720-point
fixture); assert/report measured dimensions rather than assuming scale settings
worked. Keep native page size in points in the receipt. H cards are rotated
upright without interpolation; verify the direction with a rendered sample.
Source pages and their source-row identity are retained in the manifest.

### Local pipeline

1. Resolve inputs relative to the script directory by default; accept explicit
   local CSV/template/output overrides. Validate CSV shape, H/V values and card
   identifiers; preserve source-row order. Empty input succeeds with an explicit
   zero-card manifest, without creating a bogus blank sheet or running Scribus.
2. Create a unique staging directory under the chosen output root. Use isolated
   HOME/preferences/logs; invoke the pinned generator without its save-input flag.
   Inputs must not be changed. No network downloads or system configuration edits.
3. Launch native jobs via Xvfb when no display is available. Bound subprocess
   time and terminate the owned process group on timeout, including descendants.
   Check exit codes, native receipts and expected files/counts; report failures
   without publishing an apparently successful run.
4. Host-side Pillow handles right-angle H rotation and RGB PNG packing. Process
   images incrementally rather than keeping every source bitmap in memory.
5. Print V/H groups separately: Letter portrait/landscape, 3×3 standard card
   slots, centered aspect-fit rectangles and cut lines. 500×720 art has narrow
   padding in a 2.5×3.5 slot; no crop/stretch. Record effective resolution and
   physical slot versus fitted-art dimensions. Native print PDFs embed these
   card images, matching the borrowed recipe's raster-imposition approach.
6. TTS V/H groups separately: 10 columns × 7 rows, at most 69 fronts, last cell
   blank. Native-scale tiles are 500×720 for V and 720×500 for upright H, yielding
   5000×5040 and 7200×3500 full sheet PNGs. Those numbers are fixture-derived;
   report them and fail on geometry inconsistent with the selected recipe.
7. Publish completed runs by a same-filesystem rename to a unique final name.
   Never overwrite old runs or delete outside the owned staging directory.
   Failed runs are either removed within that boundary or clearly labeled failed
   with diagnostic logs; no success manifest may describe partial output.

The CLI defaults to all outputs and local Template.sla/Template.csv. The shell
wrappers select all/print/tts. Document the Pillow, Python 3, Scribus and headless
Xvfb requirements, and allow an explicit Scribus executable selection. This is
trusted local fixture tooling, not an external-template sandbox or PDF/X pipeline.

## Verification and implementation order

- Pure tests: capacities 9 and 69 at 0, 1, capacity-1, capacity, capacity+1,
  twice-capacity; mixed orientation grouping/source-order mapping; valid aspect
  fit, malformed CSV/config, and dimensions. No hardcoded expected content text.
- Process tests: propagate nonzero exit and timeout, clean owned process groups,
  require success receipts, never alter inputs or existing runs. Wrapper calls
  from an unrelated working directory preserve paths/arguments and exit status.
- Native acceptance: run all modes on the actual 15-card modern template;
  verify source hashes unchanged, counts/row mappings, correct rotated H images,
  full grid dimensions and blank reserved cell, PDF sheet dimensions/counts,
  effective image resolution and no text overflow. Repeat to prove collision-free
  outputs. Inspect representative print and TTS images with a vision-capable
  reviewer; no claims about a physical printer or actual TTS import are implied.
- Regression: keep the full generator cleanup suite green. Test full-sheet edges
  without generating hundreds of native cards when pure layout assertions prove
  those boundaries. Native failures get diagnosed, not renamed passes.

Implementation order: native job probe/adapter → pure layout and host pipeline →
wrappers/docs → real fixture outputs and integrated review. One cohesive owner,
no child stories: these form one command/output contract with a shared proof.
Worker capability: Luna xhigh for code, host-controlled verification, one standard
fresh Astra implementation review. Existing domain docs/epic remain the operator-
approved foundation anchors; no placeholder foundation files.

## Risks

- H rotation direction and image-resolution APIs must be proved, not inferred
  from XML angle signs or training-data API assumptions.
- Grouping changes global sheet order; the manifest preserves source rows and
  per-group relative order explicitly rather than pretending otherwise.
- Source-card aspect differs from physical trim; letterboxing is deliberate and
  visible, and must not be reported as native art filling the entire trim box.
- Embedded-script errors may leave a zero process exit; require written receipts.
- Preserve the patched generator and source font/layout baseline; do not fix
  unrelated vendor warnings or redesign the card while adapting exports.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — explicit native execution boundary
- `docs/scribus-bridge-and-finisher.md` — source/runtime/print evidence discipline
- `.work/active/features/press-kit-template-artifact-experiments.md` — actual
  fixture inventory, hashes, known borrowed-script defects and native baseline
- `.work/archive/stories/story-fix-scribus-modern-cleanup.md` — prerequisite repair

## Implementation notes

- Source implementation committed in `games/table/sublimate_LCG` as `c79df99`
  (`feat: adapt Sublimate print and TTS exports`). Only the approved source
  scripts, new layout helper, tests, and README were included; Template.sla,
  Template.csv, patched vendor files, and platform production code were not
  changed. The source's accepted refs `a1d37d7`, `727f22d`, and `b561ec0`
  remain intact.
- The isolated Scribus 1.6.6 probe proved the module-qualified `PAGE_1`,
  `newDocument`, `ImageExport.dpi`, `setScaleImageToFrame`, `PDFfile`, and
  `textOverflows` behavior before implementation. H orientation uses the
  host-provided, vision-verified Pillow `ROTATE_90` direction: Battle Group
  Amenthea is upright in the counter-clockwise sample.
- Full source unittest suite: **19 tests passed** with
  `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -v`.
  Native all-mode acceptance passed twice on the real 15-row fixture; the
  published all-mode run has 15 captures, V10/H5 stable mappings, V2 + H1
  Letter print pages in two PDFs, V1 + H1 TTS grids, measured captures
  1000x1440, TTS dimensions 5000x5040 and 7200x3500, no overflow findings,
  and unchanged CSV/template SHA-256 hashes. Standalone print and TTS wrapper
  runs also passed. Failed staging runs are marked and were not published.
- Representative proof paths (from the SNC root) are under
  `games/table/sublimate_LCG/output/sublimate-export-20260906T134326-46e4e99c/`:
  `previews/V/card-0001.png`, `previews/H/card-0007.png`,
  `proof/print-V-page-1.png`, `proof/print-H-page-1.png`,
  `print/V/print-V.pdf`, `print/H/print-H.pdf`,
  `tts/V/tts-V-001.png`, `tts/H/tts-H-001.png`, and `manifest.json`.
  The preflight orientation evidence is `/tmp/sublimate-cleanup-fixed.ZSzGXP/h-counterclockwise.png`
  versus `/tmp/sublimate-cleanup-fixed.ZSzGXP/h-clockwise.png`.
- Execution capability recorded by the design was used: Luna xhigh for the
  cohesive code delivery; the requested standard fresh Astra review remains
  the next host-controlled step. Default review weight is standard.
- Intentional implementation interpretation: TTS raster packing remains on
  the host (Pillow), while the embedded adapter is reserved for native merged
  card capture and print PDF composition. This keeps the agreed narrow
  boundary; it makes no physical-printer, PDF/X, or live TTS-import claim.

## Paused at review checkpoint (2026-09-06)

The operator asked to reassess the games-side work versus Platform's evidence
needs. Source implementation c79df99 is committed and the worker reports the
checks above; the host has not yet completed the planned fresh Astra review
or visual inspection of the new imposed print/TTS sheets. Preserve this at
review, not done. No push occurred. Further games-tooling development should
not be confused with the remaining Platform Typst/IDML integration evidence.
