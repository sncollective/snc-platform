# Bounded IDML/InDesign-reference probe

This is one geometric-transform fixture, not adoption of the Paged engine,
a general importer, or a press-template fidelity claim.

## Source and permissions

The fixture comes from [paged-media/core](https://github.com/paged-media/core)
at `a6b8606ce1c0326b8301e5e0a58eb2cd435102a5`. Its authors describe their
[generated public corpus](https://docs.paged.media/docs/idml/test-corpus/how-we-test/)
as their own content, with paired InDesign-exported reference PDFs that may
be redistributed. We use the MPL-2.0 option; the complete license is in
`fixtures/LICENSE-MPL-2.0.txt`. Source/provenance and hashes are recorded in
`fixtures/provenance.json`.

- `geometry.idml` was emitted by the unchanged upstream `paged-gen` geometry
  sample source through a standalone temporary Cargo manifest. It has 20 pages.
- `reference.pdf` is the original upstream `corpus/generated/geometry.pdf`,
  not a PDF produced by this probe. The author's export metadata names the
  IDML/PDF pair, InDesign 20.0.1.32 and export preset/date.
- The source revision's generated input has no recorded export-time IDML hash.
  Page count and the 20 variant labels match; do not claim byte identity with
  the author's original IDML input merely from those checks.
- The IDML declares Open Sans but the reference PDF embeds Minion Pro Regular.
  The cause is not independently established. Typography equality is outside
  this result. Do not extract or redistribute the PDF's Minion subset as a font.
- Four Open Sans static faces are derived from upstream's OFL variable fonts
  (weight 400/700, width 100; regular/italic), with fontTools 4.57.0 and updated
  names. `fixtures/font-derivation.json` records input/output hashes;
  `fixtures/fonts/LICENSE.txt` carries the font license. No reserved font name
  is declared in its copyright header. No system fonts are installed by the run.

## Run the existing fixture

Requires Python 3, Scribus, Xvfb and Poppler tools on PATH:

```sh
python3 scripts/experiments/press-templates/idml/run.py
```

The script validates pinned hashes, creates an isolated HOME containing all
four required font faces, invokes Scribus with isolated preferences and a
45-second process-group deadline, and validates its success receipt's count,
page sequence and shape. It independently checks the exported PDF's total
against that receipt before inspecting every page size, extracting fonts/text and bbox-layout data, and rasterizing every page at
150 dpi without hiding canvas differences by resizing one to match the other.
Results are ignored under `results/probe-*/`.

A completed probe exits zero even when the measured **fidelity is failed**.
The terminal message and `comparison.json` distinguish these states. A timeout,
missing receipt, missing output, invalid fixture hash or native import failure
raises an error. `import_probe.py` is an embedded Scripter script; do not run it
as ordinary Python. Candidate receipt/PDF disagreement is a verification
error; a consistent candidate with a different count from the reference is
valid negative fidelity evidence.

Receipt regression tests (also use Poppler's pdfseparate):

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover \
  -s scripts/experiments/press-templates/idml/tests -v
```

## Regenerate the IDML (optional)

The committed IDML is sufficient for the import probe; no Rust toolchain or
renderer SDK is required at runtime. To regenerate it, create sibling `source/`
and `generator/` directories in a disposable working area. Check out the pinned
upstream source into `source/`, copy `fixtures/generator-Cargo.toml` and
`fixtures/generator-Cargo.lock` into `generator/` as Cargo.toml/Cargo.lock, then:

```sh
cargo run --manifest-path generator/Cargo.toml --locked --bin paged-gen -- \
  emit --sample geometry --out generated
```

The recorded generation used installed Rust 1.94.0 rather than upstream's
1.94.1 pin; no toolchain was installed. The standalone manifest binds upstream
source unchanged and excludes dev-only renderer/git dependencies. Pin/select
an appropriate installed toolchain explicitly rather than triggering an
unintended global toolchain update. Do not regenerate the reference PDF.

## Checkpoint-1 feasibility gate

Run the bounded gate with:

```sh
python3 scripts/experiments/press-templates/idml/feasibility.py
```

It verifies the unchanged negative fixture twice on exact Scribus 1.6.6,
preflights all four static OFL faces, calls the artifact owner's
`inspectTemplatePdf`, records Poppler bbox/text/raster and Pillow measurements,
and writes the committed `feasibility.json` receipt. A nonzero exit is correct
until the operator supplies both positive pair slots in
`fixtures/supported/manifest.json`. Place those independently authored,
licensed baseline and edited IDML/PDF pairs under `fixtures/supported/`; never
self-render or repair a reference. An operator may explicitly pass a verified
1.7.3 build with `--scribus-1-7-3`, but this machinery never downloads one.
See [SUPPORTED.md](SUPPORTED.md) for the diagnostic matrix and not-earned
write subset. `requirements.txt` pins the already-installed Pillow 11.1.0;
no installation is performed by the gate.

## Recorded outcome

See [EVIDENCE.md](EVIDENCE.md) and the latest committed
[feasibility.json](feasibility.json). The observed import completes, but does
**not** preserve this fixture's page dimensions or first-page placement. This
is negative evidence against assuming “opens in Scribus” means a faithful
bridge.
