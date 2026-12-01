---
id: "ee9v6pzv-bounded-idml-interchange-and-scribus-fidelity-gate"
title: "Bounded IDML interchange and Scribus fidelity gate"
created: "2026-12-01T01:06:22Z"
updated: "2026-12-01T01:06:23Z"
workflow: "dev"
surfaces: ["api","press"]
parent: "jqa4j280-press-kit-template-integration-platform-lane"
kind: "feature"
domain: ["press"]
stage: "implementing"
---
## Intent

Deliver an internal library/operator lane that inspects a bounded IDML carrier,
rewrites a small proven subset into valid IDML, and supplies fixed-content
Scribus/reference fidelity evidence. A designer's IDML and independently authored
reference govern conformance; opening an archive is not fidelity. CSS remains the
production renderer. No public ingestion/render endpoint, executable template
registration, SLA parser, game workflow, Paged Rust engine, MCP or PDF/X finisher.

**Design complete; checkpoint-1 evidence machinery is implemented, while the
production paths/interfaces below remain planned and unimplemented.** The
feasibility gate deliberately precedes any broad parser/library investment.
The existing negative experiment being done does not satisfy this feature. A
failed gate blocks this feature and may stop full-epic autopilot, as the operator
explicitly permits; it does not block the independent CSS/Typst path. Never close
this feature with a reject-all reader, no-op writer or merely successful import.

Grounding: approved epic/domain documents substitute for absent VISION/SPEC.
Read project rules, producer designs, shared Result/AppError, API test/package
harness and the actual ZIP entries, probe scripts/tests and provenance. Direct-read
mapping; no nested agents. Inherits approved Astra 1A + 2C advice; local pre-mortem
is not independent review. No UI/mockups. Host owns integrated review/commit.

## Boundaries

- Deliver an internal bounded IDML inspection/writer library and fixture-evidence lane only; CSS remains the production renderer.
- No public ingestion/render endpoint, executable template registration, general SLA parser, game workflow, Paged Rust engine, MCP dependency, PDF/X finisher, or production Scribus runtime.
- A positive independently authored and licensed IDML/reference-PDF pair is a hard gate. Negative import completion, a reject-all reader, or a no-op writer cannot close the feature.
- Structural carrier limits and trusted-fixture deadlines are not hard CPU/memory/process containment. Unknown constructs cannot be silently discarded or preserved under an editing guarantee.

## Completed prerequisites

`press-kit-template-artifact-experiments`, `press-kit-template-primitives-compiler`, and `press-kit-template-artifact-contract` were complete before migration. They are recorded here as historical prerequisites rather than live `depends_on` edges.

## Acceptance

- **A1 — Feasibility:** checkpoint 1 preserves the unchanged negative reproduction and earns a useful positive subset with independently referenced source/prototype fidelity evidence, exact build/provenance, and an explicit supported matrix; missing or failed positive evidence leaves the branch blocked.
- **A2 — Bounded carrier:** checkpoint 2 implements the frozen bounded ZIP/XML reader, immutable snapshot, source-owned inspection, coordinate conversion, resource validation, and unsupported-construct policy with actual dependency and adversarial-carrier tests.
- **A3 — Writer proof:** checkpoint 3 performs real non-no-op text/rectangle edits, canonical deterministic writing and reinspection, exact resource preservation, and baseline plus independently referenced edited-state native fidelity proof on the earned build.
- **A4 — Integrated evidence:** API unit/integration and required shared checks pass; original negative evidence remains negative; no arbitrary-output fidelity, native containment, glyph-use, or commercial-print claim is inferred beyond the recorded evidence.

## Design

### Evidence and architectural choice

Existing immutable inputs live at
`scripts/experiments/press-templates/idml/fixtures/`:

- geometry.idml SHA-256 `a9f41c004ff683f393a62282c1d4d839de4a9bbc746d1837294fd8bbc1584d65`;
  reference.pdf `d5b68e11961a9e5d56bd1cde85428bb83b90fc03c9ed9c2fd431dc76e9e285c0`;
  geometry.export.meta.json `9fb558ffdbf3754b2004ae4386cfc81c1c97a9c6ce99bcf891d37fae185823f5`.
- MPL-2.0 author-generated source, original InDesign reference/export metadata,
  70 ZIP entries/64,533 expanded bytes, 20 matching labels/pages. No original
  export-time IDML hash; do not upgrade label agreement into byte identity.
- With all four OFL static Open Sans faces, Scribus 1.6.6 imports 20 pages but
  emits Letter instead of A4 and displaces/clips page-1 geometry. Reference text
  uses Minion Pro, source declares Open Sans: typography equality is unproven.
  Keep font hashes/axes/derivation from fixtures/provenance.json and
  fixtures/font-derivation.json; never extract Minion subsets as font files.
- Structure actually inspected: designmap resource/spread/story references,
  per-spread Page bounds/transforms, rectangular PathGeometry, standalone label
  Stories, default paragraph/character/object styles, CMYK Black/Paper, Fonts,
  empty master pages and XML scaffolding. Preferences contains TextPreference
  only; absence of DocumentPreference is a diagnostic hypothesis, not permission
  to alter supplied input or assume a remedy.

**Choose bounded carrier + format-specific inspection/patch model.** Retain
source-owned resources and narrow editable fields; write canonical XML for the
supported page/frame/story slice. This makes real authoring operations possible
without a universal document model. Reject whole-document conversion/idmlkit
adoption without verified APIs/subset evidence; it hides unsupported semantics.
Reject copying the diagnostic importer as production runtime: trusted-fixture
process-group deadlines are not hard execution containment.

## Checkpoint 1: feasibility before library investment

Planned evidence owner: extend `scripts/experiments/press-templates/idml/run.py`
and `import_probe.py`; add `feasibility.py`, `feasibility.json` (committed receipt),
`SUPPORTED.md` (earned XML construct/build matrix), and
`fixtures/supported/manifest.json` and `requirements.txt` beneath that same IDML
directory. Pin the already installed Pillow 11.1.0 there for bounded PNG pixel
measurement (verified by package metadata, no native run/install). Binary/PDF
inputs get explicit licenses/hashes; bulky repeat outputs remain ignored results.
These are evidence/harness files, not a production adapter or another design doc.

1. Re-run **unchanged** known-negative geometry.idml/reference on exact 1.6.6,
   preflight all four pinned static faces and record executable SHA/build/platform,
   Scripter version, full export settings, font inventory and tool versions. Keep
   its negative result independently identifiable. Do not treat run.py exit zero
   as pass: its comparison.json deliberately permits completed negative probes.
2. Establish a positive, useful subset with one independent, licensed,
   single-page designer-authored IDML/PDF pair: Letter or half-letter, a visible
   filled rectangle and editable text frame using an exactly matched static OFL
   font. The paired source must include a translated frame with nonzero local
   bounds, so coordinate conversion is proven against independent geometry, not
   only zero-origin generated fixtures. Preflight the candidate against the
   carrier quotas/rejections and frozen
   candidate write subset below before native runs; a natively passing but
   structurally unsupported source cannot unlock checkpoint 2. Require source
   hash recorded at reference export, PDF hash, asset hashes, author/tool/export
   metadata and permission. Prefer an operator-supplied pair;
   at most one bounded acquisition/author-reference request, no broad corpus hunt.
   A separately authored second state (changed text and rectangle placement) with
   its own paired reference is required for the final non-no-op writer proof.
   Missing positive inputs is a blocker, not permission to self-render a reference.
3. A derived subset of the existing corpus may diagnose geometry only: record
   source/archive SHA, retained page IDs/entry hashes, deleted dependency inventory,
   derivation script hash and original reference page mapping. Retained content,
   resource declarations, geometry and reference pages remain unchanged. Never
   translate/resize/re-font an input to hide failure, crop/rescale the reference,
   or call this font-mismatched diagnostic the required positive text proof.
4. Initial tested build is 1.6.6. A single comparison build may be **explicitly
   selected as Scribus 1.7.3**, subject to checking its release identity and an
   operator-provisioned exact binary/digest. Record why that build was selected;
   no arbitrary latest, automatic download/install or version sweep. Unavailable
   comparison tooling is recorded, not fabricated or silently replaced.
5. Bound the gate to two builds, two runs per build per fixed case, and one
   disposable minimal XML-writing prototype after a positive source import. Each
   import has the existing 45-second group deadline, 2-second TERM grace and
   5-second kill/reap deadline; tool inspections 30 seconds, PDF 16 MiB/100 pages,
   captured log 1 MiB, raster 150 dpi/4 million pixels per page. Cap total gate
   wall time at 20 minutes excluding operator acquisition/provisioning waits.
   These trusted-fixture budgets are not hard memory/CPU enforcement claims.
6. Pass only if source AND prototype output satisfy the metrics below against
   the independent positive reference twice on at least one recorded build.
   Prototype may canonically re-emit supported fields; it may not repair the
   source/reference to conceal an importer defect. Freeze the passing build and
   exact supported scaffold/field matrix before checkpoint 2. If native defects,
   missing assets/reference, unmatched fonts, modal/timeout or unsupported shape
   prevent a pass within this budget, record measurements and **stop blocked**.
   Keep checkpoint 1 implementing with a body blocker (no invented stage), keep
   checkpoints 2/3 unopened, and surface the operator decision. New build/subset
   or larger scope needs an explicit revised gate; no automated retry loop.

**Fidelity measurements:** independent PDF page count, media/crop boxes and
rotation must agree (0.02 pt box tolerance, exact count/rotation). Compare every
supported frame to page-relative native and reference geometry (0.5 pt), exact
normalized text/line count and text-line bounding boxes (1 pt), no overflow,
missing text, substitution/readiness failure or clipping. Rasterize at identical
150 dpi without alignment/resizing; rectangle fill interiors (inset 2 pixels)
allow at most 2/255 per RGB channel and edges at most 1 pixel displacement.
Use existing Poppler pdfinfo/pdftotext -bbox-layout/pdftoppm plus Scripter and the
artifact owner's inspectTemplatePdf, not handwritten PDF parsing. Text/font
metadata is corroboration, not glyph-to-font instrumentation. Review paired PNGs
with a vision-capable reviewer for unmodeled displacement/clipping; record limits.
Images/crops, arbitrary transforms, CMYK conversion and commercial print are
**unsupported**, not successful empty metrics. Only the earned page size/build
is advertised until the other size independently passes the same gate.

## Checkpoint 2: bounded inert carrier and inspection

An IDML snapshot is an immutable collection of verified archive bytes and an
inspection of design intent. It is **not AdmittedTemplatePackage**, approval to
execute, or a TemplateRenderReport. Font resources use the artifact owner's
TemplateAssetSnapshot, built directly from declared metadata/bytes or reused as
admittedPackage.assetSnapshot; no source/content/variants/fixtures are required
for a font-only bundle. Directory admission still rejects IDML/ZIP/XML unchanged.

Planned production files, all under `apps/api/src/services/`:
`idml-interchange.ts` (public boundary/types), `idml-carrier.ts` (private ZIP/XML
mechanics), `idml-subset.ts` (inspection/support rules), `idml-writer.ts` (output).
No shared re-export or API bootstrap/route registration. Use strict Zod schemas
and inferred types for JSON receipts/plans in idml-interchange.ts. The following
is their exact shape contract; snapshots alone are opaque API interfaces.

```ts
// Imports by reference: Result/AppError, TemplateAsset, TemplateAssetProvenance,
// TemplatePdfGeometry, IdmlValueProjection from @snc/shared;
// TemplateAssetSnapshot/createTemplateAssetSnapshot from template-asset-snapshot.ts.
export type IdmlIssue = Readonly<{
  code: "unsupported-construct" | "unresolved-reference" | "invalid-value";
  entry: string; elementId: string | null; field: string; message: string;
}>;
export type IdmlBox = Readonly<{ xPt: number; yPt: number; widthPt: number; heightPt: number }>;
export type IdmlTransform = readonly [number, number, number, number, number, number];
export type IdmlInspection = Readonly<{
  sourceSha256: string; entries: readonly TemplateAsset[];
  spreads: readonly { id: string; rawTransform: IdmlTransform }[];
  pages: readonly { id: string; spreadId: string; localBox: IdmlBox;
    rawTransform: IdmlTransform; masterId: string | null }[];
  frames: readonly { id: string; spreadId: string; pageId: string | null;
    parentGroupId: string | null; kind: "rectangle" | "text";
    localBox: IdmlBox; rawTransform: IdmlTransform; storyId: string | null;
    objectStyleId: string; fillId: string; strokeId: string; strokePt: number }[];
  stories: readonly { id: string; text: string; paragraphStyleId: string;
    characterStyleId: string }[];
  styles: readonly { id: string; kind: "paragraph" | "character" | "object";
    entry: string; fontName: string | null; fontStyle: string | null;
    pointSize: number | null; fillId: string | null }[];
  swatches: readonly { id: string; space: "RGB" | "CMYK";
    components: readonly number[] }[];
  fonts: readonly { id: string; family: string; style: string;
    postScriptName: string; declaredAxes: readonly number[] }[];
  links: readonly { id: string; entry: string; declaredLocation: string }[];
  issues: readonly IdmlIssue[]; writable: boolean;
}>;
export interface IdmlSnapshot {
  readonly inspection: IdmlInspection;
  readEntry(path: string): Result<Uint8Array, IdmlInterchangeError>;
}
export const inspectIdmlArchive: (
  bytes: Uint8Array, provenance: TemplateAssetProvenance, signal?: AbortSignal,
) => Promise<Result<IdmlSnapshot, IdmlInterchangeError>>;
export type IdmlWritePlan = Readonly<{
  sourceSha256: string; page: "letter" | "halfLetter";
  frames: readonly { id: string; pageBox: IdmlBox }[];
  stories: readonly { id: string; text: string }[];
  fonts: readonly { fontId: string; assetId: string }[];
}>;
export const projectIdmlInspectionToPlanFrames: (
  source: IdmlSnapshot,
) => Result<IdmlWritePlan["frames"], IdmlInterchangeError>;
export type IdmlWriteReceipt = Readonly<{
  sourceSha256: string; outputSha256: string; outputByteLength: number;
  planSha256: string; primitivesSha256: string; assetSnapshotDigest: string;
  preservedEntries: readonly { path: string; sha256: string }[];
  changedEntries: readonly { path: string; beforeSha256: string; afterSha256: string }[];
  fontAssets: readonly TemplateAsset[];
  fidelity: "not-observed";
}>;
export const writeIdmlTemplate: (
  source: IdmlSnapshot, plan: IdmlWritePlan, primitives: IdmlValueProjection,
  assetSnapshot: TemplateAssetSnapshot, signal?: AbortSignal,
) => Promise<Result<{ bytes: Uint8Array; receipt: IdmlWriteReceipt }, IdmlInterchangeError>>;
export type IdmlFailureReason = "INVALID_ARCHIVE" | "LIMIT_EXCEEDED" |
  "PATH_INVALID" | "INTEGRITY_MISMATCH" | "INVALID_XML" | "UNSUPPORTED_SUBSET" |
  "INVALID_PLAN" | "ASSET_REJECTED" | "CANCELLED" | "WRITE_FAILED";
export class IdmlInterchangeError extends AppError {
  // code = IDML_<reason>; 400 except ASSET_REJECTED=403, CANCELLED=408,
  // WRITE_FAILED=500. These are internal Results, not new HTTP contracts.
  constructor(readonly reason: IdmlFailureReason, message: string,
    readonly issues: readonly IdmlIssue[] = []);
}
```

All numeric fields finite, dimensions/point sizes positive, stroke nonnegative;
geometry magnitudes <=10,000 pt. IDs are source-owned strings <=256 characters,
not contract asset IDs (real IDML IDs contain spaces/slashes/$). Entries use safe
paths and generated asset IDs `entry-<SHA256(path)>`, kind source for XML/mimetype,
image/font/license for supported asset extensions. TemplateAssetSchema and
TemplateAssetProvenanceSchema validate identities/rights by reference, without
routing XML through directory admission. Inherited provenance identifies the
archive and revision; it never fabricates independent authorship of each entry.
Issues capped at 256 with an explicit final truncation issue; truncation always
makes writable false. Arrays/strings also obey the carrier quotas below.
Snapshots freeze inspection and keep private copies; readEntry returns a copy.
Check caller input size before copying, copy once before async work, and never
reopen a caller path. No filesystem/network access in these library functions.

### Coordinate contract and narrow inspection-to-plan conversion

All coordinates are points (1/72 inch), x right/y down. IdmlBox xPt/yPt locate
the box's top-left in the explicitly named space; width/height are positive.
Raw IDML GeometricBounds `[top,left,bottom,right]` maps to localBox
`{xPt:left,yPt:top,widthPt:right-left,heightPt:bottom-top}`. For rectangles carrying
only PathGeometry, derive those local bounds from the four corner anchors; when
both representations exist they must agree. No transform is applied. Inspection retains these
**local**, untransformed values, not bounding rectangles mislabeled page-relative.
IdmlTransform is `[a,b,c,d,tx,ty]`, mapping `x'=a*x+c*y+tx`,
`y'=b*x+d*y+ty`. Composition `Tparent ∘ Tchild` applies child first (column-vector
matrix product parent × child), never the reverse. rawTransform preserves the
source ItemTransform tuple; absent transforms use only the format's identity
default `[1,0,0,1,0,0]`, not an inferred geometry repair.

A page's transform maps page-local to spread; an ungrouped frame's maps frame-local
to spread; spread transform maps to pasteboard. A grouped frame's tuple remains
relative to its immediate group and is labeled parentGroupId; no group flattening
is attempted. Unresolved/ambiguous page ownership is pageId:null plus an issue,
not an invented association. Inspection records unsupported raw transforms and
issues with writable:false rather than pretending they are page coordinates.

projectIdmlInspectionToPlanFrames in idml-subset.ts is the only inspection-to-plan
conversion. It requires the earned writable single-page subset, identity page/
spread transforms and ungrouped translation-only frames (`a=d=1,b=c=0`), complete
page ownership and finite positive bounds. Otherwise return UNSUPPORTED_SUBSET
with issues; no general affine inverse/bounding-box or group-transform framework.
Let `P=(page.localBox.xPt+page.rawTransform[4], page.localBox.yPt+page.rawTransform[5])`
be the page top-left in spread coordinates. Each result's pageBox origin is
`(frame.localBox.xPt+frame.rawTransform[4]-P.x,
frame.localBox.yPt+frame.rawTransform[5]-P.y)`; dimensions are unchanged. PageBox
`(0,0)` means the physical page top-left, not the spread/pasteboard origin.
Page origin is subtracted exactly once. The writer retains the supported source
page origin while selecting primitive-owned page dimensions; emits frame-local
bounds/PathPoints from `(0,0)` to `(width,height)` and translation
`[1,0,0,1,P.x+pageBox.xPt,P.y+pageBox.yPt]`. It never retains the old frame-local
origin/translation on top of a page-relative plan. A caller seeds plan.frames with
this helper, then explicitly edits pageBox/text; writing cannot silently convert
an unsupported inspected transform.

Example: page.localBox origin `(-306,-396)`, identity page transform; frame.localBox
`(10,20,100,30)`, rawTransform `[1,0,0,1,-250,-300]` yields pageBox `(66,116,100,30)`.
Canonical output has frame.localBox `(0,0,100,30)` and translation `(-240,-280)`;
reinspection/helper returns the same pageBox. Native/reference comparison uses
this page-relative geometry, never raw localBox equality.

### Actual carrier bounds and dependency APIs

Planned **direct** API dependencies: `yauzl@3.2.0`, `yazl@3.3.1`, `saxes@6.0.0`,
`crc-32@1.2.2`; dev types `@types/yauzl@2.10.3`, `@types/yazl@3.3.0`.
Published metadata and packed README/declarations were read ephemerally on
2026-09-07; nothing installed. Yauzl fromBuffer/lazyEntries/readEntry and
openReadStream expose sizes, CRC and externalFileAttributes; **it does not check
CRC**. Use crc-32.buf incrementally and compare unsigned CRC. Saxes supplies
SaxesParser({xmlns:true,fragment:false}), event callbacks and write/close; never
populate ENTITIES or resolvePrefix. Yazl ZipFile/addBuffer/outputStream/end is the
writer; fixed XML serialization/escaping stays this feature's responsibility.
Do not import buffer-crc32 transitively. Lock direct versions in apps/api/package.json
and bun.lock only during implementation after checkpoint 1 passes.

- ZIP input/output <=8 MiB; <=256 file entries; <=8 MiB per expanded entry,
  <=32 MiB total; each XML <=1 MiB; expansion ratio <=100:1 per entry and total
  (empty compressed payload may only describe an empty file, which this subset
  rejects). Count actual chunks **before retaining them**, not only header sizes.
  Sequential streams, bounded buffers; close/destroy archive/stream on first error
  or abort. Check signal between chunks; no timer pretends to preempt sync parsing.
- ZIP32 only, methods store/deflate only, no encryption, split disks, ZIP64,
  directories, symlink/device/other special modes. Inspect Unix mode bits and
  DOS directory bit. Reject duplicate names, case-fold aliases, duplicate local
  offsets, overlapping entry payload ranges, truncated/CRC/size mismatch and
  local/central filename/method disagreement. Reject data-descriptor bit 3 in
  this initial subset (yazl.addBuffer does not use it).
- Names are raw ASCII relative POSIX <=240 bytes, components
  `[A-Za-z0-9_][A-Za-z0-9._-]*`, depth <=8. Reject traversal, dot/empty components,
  absolute/drive/UNC, backslash, colon, percent, NUL and non-ASCII; no repair.
  Yauzl decodeStrings:false avoids Unicode extra-field filename rewriting; its
  automatic name validation is then disabled, so apply the complete policy here.
  Reject Unicode-path extra fields, links/aliases and unsupported extra fields;
  allow only validated timestamp fields. Compare bounded local-header names to
  central names before streams. The older @types lacks readLocalFileHeader:
  use a private module augmentation in planned `apps/api/src/types/yauzl.d.ts`,
  not `any` or a home-grown ZIP parser. Verified call is
  `readLocalFileHeader(entry, {minimal:false}, callback)`; callback gets Error|null
  and LocalFileHeader with numeric fileDataStart, versionNeededToExtract,
  generalPurposeBitFlag, compressionMethod, lastModFileTime/Date, crc32,
  compressedSize, uncompressedSize, fileNameLength, extraFieldLength, and raw
  Buffer fileName/extraField. Require these flags/CRC/sizes and path to agree
  with central metadata; bound local-header-through-payload ranges before
  openReadStream (never use unchecked openReadStreamLowLevel).
- Require first stored entry `mimetype` with exact
  `application/vnd.adobe.indesign-idml-package`, container rootfile designmap.xml,
  and one designmap root; inventory all entries before resolving references.
  XML, recognized image/font bytes and licensing text only; no nested ZIP, scripts,
  HTML, SVG, executable attachments or external fetch. Unknown files are visible
  unsupported issues and prohibit writing; never silently discard them.
- Strict fatal UTF-8 decoding, optional initial UTF-8 BOM, XML 1.0 declaration
  only, no conflicting encoding. Reject DOCTYPE (internal/external), entity
  declarations, undefined entities, XInclude and xml:base. Built-in XML escapes
  and numeric character references are allowed; validate XML character ranges.
  No DTD loading/network resolvers. Only the known inert `aid` PI is accepted;
  reject stylesheet/other PIs. Saxes validates namespaces and duplicate attributes.
- Parse bounded chunks, max depth 32, 100,000 element/text/attribute nodes per
  archive, 64 attributes per element, 16 KiB attribute values, 256 KiB cumulative
  text per XML. Count before retaining nodes/text; bound even unknown subtrees.
  One oversized token is still capped by the 1 MiB XML limit. No general DOM tree:
  collect only rows above plus private token spans for recognized editable nodes.
- designmap `src` must exactly match inventory paths; all Self IDs unique,
  required references resolve, no cycles/duplicate story ownership. Link URLs
  are inert inspection text, never fetch instructions; redact credentials/query
  in returned diagnostics. Any external link or unbound resource prohibits writing.
  Limits are structural/allocation-entry bounds, **not hard CPU/memory containment**.

## Checkpoint 3: supported writer and integrated proof

**Frozen candidate write subset** (checkpoint 1 can earn a strict subset, not
silently expand it): one page/one spread, Letter or half-letter; identity page/
spread transform; empty/no applied master; <=32 visible ungrouped axis-aligned
rectangles/text frames. Four straight corner PathPoints only (directions equal
anchors), frame transform translation only, zero stroke, opaque process fill or
Swatch/None. No images in the writer; inspection still enumerates Link records.
Standalone unthreaded horizontal text, one paragraph/character style range per
story, <=4,096 characters/story, plain Content and explicit Br only. No tables,
lists, inline objects, footnotes, tracking/kerning overrides, variable-font
execution, transparency, clipping paths, rotations/shear, master artwork or
multi-page flow. Inventory arbitrary source transforms/styles as declared when
possible, but issue unsupported rather than normalize them away.

Styles/swatches/fonts belong to the input. Supported resources are flat default
character/paragraph/object style groups; explicit paragraph AppliedFont,
FontStyle, PointSize and FillColor; object fill/zero-stroke; process RGB/CMYK
colors with exact component ranges. No style inheritance beyond the default
root, nested groups, gradients, spot colors or ICC conversion. Font declarations
may inventory axes from the known source, but writable input requires static
faces/zero design axes and exact source family/style/PostScript binding; fallback
policy is **reject**, never substitution. Every declared face, including unused
faces needed at open time, binds to a font-kind asset of TemplateAssetSnapshot,
with verified bytes/hash and caller-claimed allowed embedding/redistribution
checked before consumption. The common factory validates bounded metadata/bytes,
not legal approval or template execution. The writer
checks declared identity/bindings and verified bytes; only the fixed native gate
checks that those files actually resolve to the declared face. Do not infer font
metadata or actual glyph use from a filename/hash. No global font
installation, manifest font download or primitive font/color types.

The exact element/attribute handling matrix is committed by checkpoint 1 in
SUPPORTED.md: these named editable fields plus known source scaffolding are
allowlisted; every other attribute/element makes writable false. The gate pins
byte hashes for any preserved opaque scaffold (container/empty master/XML tags,
backing story/mapping and inert metadata), including the known `aid` PI. Opaque
preservation is permitted only for that proven scaffold, not arbitrary unknown
semantics. New source scaffold requires explicit evidence/matrix revision, not
an automatic parser allowlist expansion.

Writer details:

- Verify snapshot sourceSha256 matches plan; require writable, complete unique
  frame/story lists matching source IDs (no insert/delete/reorder in this slice),
  complete font bindings and a gate-supported page. Plan selects canonical page
  dimensions from projectPressPrimitivesToIdml's point dictionary; no copied
  constants or fixture frame layout. Templates explicitly own x/y/width/height;
  inset/gutter/spacing may be used by the caller to derive them. plan.frames uses
  pageBox exclusively, seeded through projectIdmlInspectionToPlanFrames rather
  than copying inspection.localBox. All frames must remain within page bounds.
  Values are not evidence of actual text fit.
- Re-emit Page bounds and related supported preference/master bounds consistently;
  do not add guessed preferences to repair the failed corpus. Emit explicit
  zero-origin local rectangular PathPoints and the page-origin-adjusted
  ItemTransform translation defined above, story Content/Br, and
  designmap references from the inspected IDs. Preserve supported resource XML
  and proven opaque entries byte-for-byte. Unknown constructs reject **before**
  any output is returned. No raw caller XML, eval or generalized XML AST API.
- Escape XML text/attributes separately (`&`, `<`, `>`, quotes; attribute CR/LF
  references), validate XML characters and preserve plain-text newlines through
  Br. Serialize finite points with deterministic decimal spelling, no early
  rounding. Fixed schema element/attribute order; source frame z-order retained.
  Parse generated XML with the same strict parser before packing.
- Yazl addBuffer only, mimetype first/store/no extra fields; sorted remaining
  paths, fixed DOS timestamp (1980-01-01 local construction), mode 0100644,
  forceDosTimestamp:true, fixed compression level 6. Reinspect finished archive
  through the real reader and compare supported model with intended plan;
  resource/scaffold SHA values must match. Writer produces real changed story/
  spread bytes when requested, never just passes through the input archive.
- Return fresh bytes and receipt only on complete success; sanitize caught parser/
  I/O/dependency errors. Digest exact output; plan/primitives use fixed-key-order
  JSON bytes (frame/story/font arrays canonicalized by source order). Set
  assetSnapshotDigest to the supplied port's verified asset-set digest, using the
  artifact owner's exact metadata/rights/hash recipe; it is not a template package
  approval digest. A write receipt deliberately says fidelity:not-observed: fixed
  reference proof does not certify arbitrary new text, fit or every output.
  Font files remain separate snapshot resources, not automatically embedded or
  distributed in the IDML ZIP. Missing rights/bindings are ASSET_REJECTED. Reuse
  TemplateAsset/TemplateAssetProvenance schemas and createTemplateAssetSnapshot
  quotas/digest/copy discipline; no duplicate JSON schema or resource carrier.

Planned `IdmlFidelityEvidenceSchema` in idml-interchange.ts is a fixture-only
receipt: `{sourceSha256, candidateSha256, referenceSha256, referenceInputSha256:
string|null, fontAssets:TemplateAsset[], engine:{version,binarySha256,platform},
exportSettings:Record<string,TemplateJsonValue>, referencePdf:TemplatePdfGeometry,
candidatePdf:TemplatePdfGeometry, checks:Array<{name,passed,maxDelta:number|null,
tolerance:number|null}>, outcome:"passed"|"failed"|"not-established",
limitations:string[]}`. Strict bounded fields/arrays; unknown checks cannot create
pass. Named required checks are pages, boxes, rotation, frames, text, text-lines,
overflow, clipping, fill, font-readiness and repeat-layout; positive reference
requires non-null referenceInputSha256. Gate uses this receipt, not a fabricated
TemplateRenderReport with requestedPage or runtime guarantees inferred from PDF.

## Tests, acceptance and execution order

One feature owner carries three linear checkpoints:

1. `press-kit-template-idml-interchange-feasibility` — known-negative reproduction,
   independent positive source/prototype pass or explicit stop; no broad library.
2. `press-kit-template-idml-interchange-bounded-carrier` — depends on 1; real ZIP/XML
   bounds, immutable snapshot, source-owned inspection and unsupported policy.
3. `press-kit-template-idml-interchange-writer-proof` — depends on 2; actual editing,
   canonical writer, negative regressions and fixed-reference fidelity proof.

Planned tests: `apps/api/tests/services/idml-interchange.test.ts` exercises the
public reader/writer using actual ZIP/XML dependencies, not parser mocks. Use
small generated malicious archives for traversal/Unicode/backslash/alias/symlink,
CRC/size/overlap/encryption/ZIP64/descriptor cases; actual streamed expansion and
quota boundaries; invalid UTF-8, DOCTYPE/entities, namespace spoofing/depth/nodes,
reference cycles/unknown constructs, mutation/abort/cleanup and rights/hash
failures. Valid entity escaping, exact resources preserved and a changed story/
rectangle survive write/reinspect. Assert the nonzero-local/translated-frame and
nonzero-page-origin example above through helper -> write -> reinspection/helper;
compare pageBox, not raw transform/localBox equality. Rotation/shear/scale/groups,
ambiguous page ownership and unsupported page/spread transforms cannot yield
writable plan frames. No private-node snapshots as proof of fidelity.

Add `apps/api/tests/integration/idml-interchange.test.ts` for real library +
asset snapshot + owner's PDF inspector on pinned supported artifacts (no
native process required by ordinary API integration). Fixed native acceptance
uses `python3 scripts/experiments/press-templates/idml/feasibility.py`; it returns
nonzero for failed/missing required positive proof. Preserve original run.py's
completed-negative semantics and its four receipt regressions. Final writer
outputs for baseline AND independently referenced edited state must pass native
metrics twice on the selected build, including the paired source's translated
nonzero-local frame and canonical zero-origin output with actual text/geometry
changes. Include a real licensed font-only createTemplateAssetSnapshot bundle
without a template descriptor, then reuse a full admitted package's assetSnapshot
for the same writer input. A direct factory snapshot of that full inventory must
match admittedPackage.assetSnapshot.digest despite different manifest approvals;
a font-only subset is a different inventory and need not share that digest.
Changed rights claims or bytes change asset identity. Caller-buffer/readAsset mutation cannot alter either
write. These resource cases do not replace the independent native/reference proof.
Original negative input remains negative/unsupported, not rewritten into green.
Missing tooling/positive input is a failed prerequisite, never a green skip.

Run API typecheck, test:unit, test:integration; shared typecheck/test if shared
consumption needs verification. No public route/E2E journey. PDF geometry uses
inspectTemplatePdf and Poppler; no new PDF parser or regex inspection. Retain
historical experiment inputs/hashes; consolidate only repeat receipt measurement
helpers when useful, never replace the negative evidence with the new baseline.

## Producer alignment, containment and risks

- **Artifact contract:** explicit direct dependency added for TemplateAsset,
  TemplateAssetProvenance, TemplateAssetSnapshot/createTemplateAssetSnapshot,
  copied resource reads and asset-set digest, TemplatePdfGeometry and
  inspectTemplatePdf. No new descriptor source kind/admission exception/report
  extension needed for inert IDML authoring. Errors remain IDML-specific Results;
  native proof is fixture evidence, not a render adapter's executable report.
- **Primitives:** consume only IdmlValueProjection/projectPressPrimitivesToIdml;
  canonical points, no font/color/version/fixture-frame additions. The producer's
  contract dependency is test reuse, not primitive-module type coupling.
- **Typst containment:** no dependency from Typst to this feature, and no native
  preview runtime delivered here. Its existing TemplateRuntime.execute takes
  admitted Typst packages, not IDML snapshots; do not pretend it already runs
  Scribus. If a production-native preview becomes required, first add a concrete
  IDML consumer dependency on press-kit-template-typst-track and have that runtime
  owner design/prove a pinned Scribus job image/protocol plus render-report
  alignment (requested/observed geometry and unsupported observations), before
  any runtime invocation. This is a scope change, not a local-Scribus fallback.
- **Host alignment request:** synchronize the epic's IDML dependency list with
  the added artifact-contract edge; preserve Typst independence. Only the host
  may edit that producer/epic surface in this design pass.
- **Highest risk:** no supported native fidelity case exists yet. Checkpoint 1
  deliberately stops investment if it cannot earn one. Never drop text proof to
  make an empty/geometry-only bridge count as delivered.
- **False safety:** structural byte/node limits and trusted-fixture deadlines do
  not establish hard CPU/memory/process containment. No imported executable
  template runs through this library; all arbitrary native runtime work waits
  for its separately verified owner/profile.
- **False conformance:** opaque unknown features cannot be silently preserved
  under an editing guarantee, nor dropped. Writer rejects them. Raster/font
  readiness evidence does not assert glyph/resource-byte completeness or PDF/X.
  Deep font/resource instrumentation and commercial verification stay parked.

## Design verification

Only this feature and its three child stories were written. work-view resolves
all checkpoints; the active dependency graph is acyclic, targeted document links
pass (8 references/4 files), and git diff --check passes. Metadata/API inspection
used ephemeral package reads only. The checkpoint-1 implementation now runs the
native negative probe and API unit verification; no production IDML library or
installation was performed. Stage implementing remains correct because the
positive fidelity gate is blocked.

## Foundation references

- `docs/scribus-bridge-and-finisher.md`
- `docs/typesetting-toolchain-landscape.md`
- `scripts/experiments/press-templates/idml/EVIDENCE.md`
- `scripts/experiments/press-templates/idml/README.md`
- `.work/active/features/press-kit-template-artifact-contract.md`
- `.work/active/features/press-kit-template-primitives-compiler.md`
- `.work/active/features/press-kit-template-typst-track.md`

## Implementation notes — checkpoint 1

Checkpoint 1 machinery is now implemented under
`scripts/experiments/press-templates/idml/`. The unchanged geometry corpus was
reproduced twice on verified Scribus 1.6.6 with all four pinned static Open Sans
faces. Both runs imported 20 pages and remained a completed negative fidelity
result: the A4 reference became Letter (+16.724 pt width, −49.890 pt height)
and first-page geometry displaced by up to 396 pt. Receipts include executable
hash/build, Scripter/export settings, font/tool inventory, owner PDF geometry,
Poppler text/raster evidence and bounded logs.

`feasibility.py` performs the receipt self-check and exits nonzero while the
operator-provisioned positive baseline and edited-state pairs are absent.
`SUPPORTED.md` keeps diagnostic XML observations separate from the explicitly
not-earned write subset; the candidate manifest and Pillow pin provide the
operator insertion point. No writer prototype or production IDML code was
started, and checkpoints 2/3 remain unopened.
