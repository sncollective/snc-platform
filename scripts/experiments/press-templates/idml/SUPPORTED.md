# Bounded IDML interchange evidence matrix

This file is an evidence record for checkpoint 1, not a production parser
contract. The only committed native source is the known-negative corpus. Its
structure is diagnostic; it has not earned a writable or faithful subset.

## Build matrix

| Build | Exact identity | Binary recorded | Fixed negative import | Positive source/reference | Earned write subset |
| --- | --- | --- | --- | --- | --- |
| Scribus 1.6.6 | required initial build; verified by `feasibility.py` | path and SHA-256 are in `feasibility.json` | 2 bounded repeats: import completes, fidelity fails (A4 reference becomes Letter) | **not established: operator pair missing** | **not earned** |
| Scribus 1.7.3 | optional comparison build only when explicitly provisioned by operator | unavailable unless an operator path is selected and release identity is checked | not run when unavailable; no download/install | **not established** | **not earned** |

The gate never substitutes an arbitrary Scribus executable for 1.7.3. A
completed `run.py` process is not a fidelity pass: `comparison.json` has an
independent `fidelity` result and the existing negative result is deliberately
complete.

## Diagnostic structure observed in the negative corpus

Fixture archive: `geometry.idml`, SHA-256
`a9f41c004ff683f393a62282c1d4d839de4a9bbc746d1837294fd8bbc1584d65`; 70 ZIP
entries and 64,533 expanded bytes. The source/reference pair is MPL-2.0 under
the permission statement in `fixtures/provenance.json`; the original
export-time IDML hash is not available. Entry hashes are preserved in the
negative run receipts and source provenance.

| XML construct/field observed | Diagnostic evidence | Write status |
| --- | --- | --- |
| `designmap.xml` root and `idPkg:*` resource/spread/story references | inspected in the unchanged archive | not earned |
| Per-spread `Spread`, `Page`, `PageCount`, and `ItemTransform` | inspected across 20 spreads/pages | not earned |
| `Page` `GeometricBounds`, `AppliedMaster`, `MasterPageTransform` | inspected; supplied pages use non-empty masters | not earned |
| `TextFrame` and `Rectangle` records | 20 labels and rectangular path records inspected | not earned |
| `PathGeometry` / four `PathPointType` anchors | rectangular points observed; source also carries transform variants | not earned |
| Standalone `Story` / `ParagraphStyleRange` / `CharacterStyleRange` / `Content` | 20 standalone label stories observed | not earned |
| `Resources/Graphic.xml`, `Fonts.xml`, `Styles.xml`, `Preferences.xml` | source-owned resource declarations observed | not earned |
| `XML/BackingStory.xml`, `XML/Tags.xml`, `XML/Mapping.xml` | inert XML scaffolding observed | not earned |
| Default paragraph/character/object styles and explicit Open Sans style | observed; reference PDF embeds Minion Pro instead | not earned |
| CMYK `Black`/`Paper` swatches and `Swatch/None` | observed in source resources | not earned |
| Empty master-spread XML and `aid` document processing instruction | observed scaffolding; no general opaque preservation claim | not earned |
| Missing `DocumentPreference` | diagnostic absence only; no repair or guessed preference | not earned |

The negative source intentionally exercises translation, rotation, scale,
mirror, and skew transforms. Scribus 1.6.6 imports all 20 pages but emits
612×792 pt Letter instead of 595.276×841.89 pt A4 and displaces/clips the
first-page geometry. The source declares Open Sans while the reference embeds
Minion Pro Regular. This is negative geometry/font evidence, not a positive
text proof and not a general transform support claim.

## Candidate supported write subset — not earned

The frozen candidate subset is the target to test, not an advertisement. **No
field below is earned until an independent baseline IDML/PDF pair and a
separately authored edited-state pair pass the fixed native gate twice on one
recorded build.** The current receipt therefore reports every write field as
`not-earned` and does not run a writer prototype.

The candidate target, to be proven rather than assumed, is:

- one page and one spread, Letter or half-letter, identity page/spread
  transforms, no applied master artwork;
- at most 32 visible ungrouped axis-aligned rectangles/text frames, each with
  four straight corner path points, translation-only frame transform, zero
  stroke, and opaque process or `Swatch/None` fill;
- standalone unthreaded horizontal text, one paragraph/character style range,
  at most 4,096 characters, plain `Content` and explicit `Br` only;
- flat default character/paragraph/object style groups, explicit font/style/
  point-size/fill, process RGB/CMYK colors with validated ranges, and static
  font faces with exact family/style/PostScript binding and verified rights;
- canonical page-relative frame plans with local `(0,0)` bounds and exactly one
  page-origin subtraction. Translation of a nonzero-local frame must be proven
  against the independent reference, not inferred from the negative corpus.

Images, crops, arbitrary affine transforms, rotation/shear/scale, groups,
threaded or multi-page flows, tables/lists/inline objects/footnotes,
tracking/kerning overrides, variable-font execution, transparency/clipping,
master artwork, gradients/spots/ICC conversion, and commercial print claims
are unsupported. Unknown constructs cannot be silently preserved.

## Required operator input

Populate both `pairs.baseline` and `pairs.edited` in
`fixtures/supported/manifest.json` and place the corresponding files beneath
`fixtures/supported/`. Each pair needs an IDML path and SHA-256 recorded at the
reference export, a one-page PDF and SHA-256, every asset byte hash,
author/tool/export metadata, and a `prototype` plan naming an existing
story/rectangle plus replacement plain text and canonical pageBox for the
disposable XML-writing experiment. `fontBindings` entries must carry exact
family/style/PostScript identity, `static: true`, zero axes, and point to
hashed font assets. The pair also records an explicit redistribution
permission/license record, independent-authorship confirmation,
and evidence of a translated frame with
nonzero local bounds. The baseline and edited state must be separately
referenced; the edited state changes text and rectangle placement.

Until those slots are complete, `feasibility.py` must exit nonzero with
`missing required positive proof`. No self-rendered reference, repair,
rescaling, cropping, re-fonting, or extracted Minion subset can satisfy this
matrix.
