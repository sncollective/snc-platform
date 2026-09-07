---
id: press-kit-template-artifact-contract
kind: feature
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: [press-kit-template-artifact-experiments, press-kit-template-registry]
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-07
---

# Template package artifact contract + trusted admission

## Brief

Define a provisional, domain-neutral template package envelope and its trusted
admission boundary. A package descriptor declares identity, source, content-
field/schema mapping, assets, capabilities, fixture evidence, and previews.
Those fields describe what the package claims to provide; imported capacity
claims and previews are untrusted declarations to verify against execution.

A per-render report is a distinct artifact/type. It records the selected
package/variant and what the engine observed for the actual input: resolved
input and output geometry, layout/typesetting fit, overflow, missing fonts,
asset results, effective parameters, and engine/build provenance. The
contract shares vocabulary and provenance across renderers, but neither the
descriptor nor the report is a disguised copy of the other. A report is
authoritative only for its recorded execution, not for every future input.

## Trusted admission core first

Admission is reviewed and operator-installed only. The first carrier is a private operator-installed directory plus JSON
manifest, with bounded file counts/bytes, normalized paths, no symlinks and
verified content identities. ZIP/XML carriers are rejected here rather than
parsed optimistically; IDML's specialized ZIP/XML handling belongs to its own
feature. Approval originates with the operator/caller, not a manifest's claim
that it has been reviewed.

The initial executable profile binds only existing trusted, source-bound CSS
adapters, not imported HTML/JS/Typst code. It preserves the existing CSS
execution profile and describes its real limits. Trusted platform HTTP assets
are distinct from package files; a package cannot grant its own network access.
Requested guarantees unsupported by that profile fail closed.

The contract defines execution/observation requirements; the Typst execution
feature, inside this epic, owns and verifies hard CPU/memory/process-tree
containment before any imported executable source runs. A policy field is not
proof of enforcement. This feature does not build that runtime or claim the
shared Chromium process already provides hard aggregate containment.

## Contract and fit semantics

The operator approved report option 2C: measure DOM layout/fit, actual
selection/truncation/fallback and image-readiness/resource failures, and inspect
actual PDF page count, media/crop boxes and rotation when PDF output is produced.
Requested page geometry, measured DOM boxes and emitted PDF geometry are
separate observations. Glyph-font usage and uncaptured resource-byte identities
are explicitly not observed, not empty success lists; deeper instrumentation
is parked as idea-press-font-resource-observability. Requests requiring an
unavailable observation fail closed. Commercial/PDF-X verification is outside
this arc (idea-press-commercial-print-verification).

The first contract tests use the existing CSS/Chromium adapter, so the
contract can be validated without requiring Typst production or IDML support.
A dry-run may skip PDF serialization, but it must still perform layout and
typesetting. Capacity records tested examples and conservative guidance; it
is not an exact independent character-count oracle. Normal, equal-length/
differently-wrapping, and deliberate-overflow fixtures are required.

The contract does not silently remove current selection/truncation policies.
Platform adapters must make choices such as member/highlight caps,
mode-dependent EPK photo selection, and bio/story truncation explicit in the
input mapping and per-render evidence. The package envelope can bind a
PressContent-specific adapter, but the envelope itself must also accept a
card-deck model (rows of cards with name/text/cost/art) without PressContent
assumptions.

## Coordination and ownership

- `press-kit-template-artifact-experiments` supplies the real-artifact
  evidence and tool/provenance constraints; it is a direct prerequisite.
- `press-kit-template-registry` supplies product identity and declared bounds/
  capabilities; it is a direct prerequisite. Resolved geometry remains an
  engine/template observation.
- `press-kit-template-typst-track` consumes this actual contract and owns
  Typst-specific execution. The contract must not require Typst production or
  IDML support to be complete.
- `press-kit-template-picker-and-image-specs` and
  `press-kit-programmatic-surface` are separate top-level consumers. Their
  dependency on this feature is the producer edge for capacity/image guidance
  and render-manifest observations; no parent-epic ordering is needed.

## Simplification opportunity

Keep one package-admission and evidence vocabulary instead of two competing
"manifest" and "contract" objects, while preserving the crucial distinction
between declarations and observed render truth. Do not add a universal layout
IR, card engine, or speculative feature-level API signatures.

## Acceptance evidence

- A documented descriptor can be admitted only as a reviewed,
  operator-installed package and includes identity, source, content mapping,
  assets, capabilities, fixture evidence, and previews.
- Imported capacity/previews are declarations to validate, not proof. The CSS
  adapter produces the approved 2C observations and explicit not-observed states,
  with build/input provenance. It must not assert actual glyph-font use from
  CSS declarations or font readiness.
- Malformed package fixtures cover traversal, symlinks, duplicate/invalid paths,
  bytes/count limits, missing/hash-mismatched files and unapproved execution.
  ZIP/XML carriers are rejected without expansion/parsing. Unsupported execution
  or observation guarantees are rejected rather than silently downgraded.
- Existing CSS behavior is preserved. Its actual timeout/concurrency/output
  protections are distinguished from the hard containment that the Typst
  execution feature must establish before imported code can execute.
- Fit checks perform layout/typesetting even when serialization is skipped;
  capacity guidance is grounded in test fixtures and does not promise an exact
  count independent of wrapping or other layout effects.
- Current content-selection/truncation policy remains explicit and observable
  through the adapter. No registry or contract refactor silently drops those
  policies.
- A small card-shaped schema/binding fixture demonstrates envelope portability
  without pulling PressContent fields into it. No card rendering adapter,
  board-game product core, or production workflow migration is required.
- Contract tests do not require a production Typst renderer or an IDML bridge.
  Those engine-specific paths may consume the accepted contract later.

## Design-to-autopilot handoff (operator, 2026-09-07)

The operator agreed to design the full remaining epic before transferring
main orchestration to GLM-5.3: artifact contract, minimal primitives, Typst
execution, and IDML interchange. Freeze producer interfaces first, then design
dependent consumers against those declared contracts. Dependencies still gate
implementation readiness; a completed design does not claim its code exists.
Stop this pass before implementation. Keep Codex implementation workers and
Astra review; do not inherit GLM for workers. The operator changes the main
model through Pi's model picker after the implementation-ready handoff.

The operator approved the following boundaries after the fresh Astra
architecture consultation and alternatives discussion (1A + 2C):

1. **Execution guarantees:** recommended first slice is directory+JSON admission
   for reviewed, trusted source-bound CSS adapters, with explicit rejection of
   unavailable required capabilities. Defer hard CPU/memory/process-tree
   containment to the proposed Typst execution owner inside this epic before
   any imported executable template is run. Alternative: deliver full containment here,
   which requires a larger runtime/provisioning design. Current shared Chromium
   has deadlines and page concurrency, not demonstrated aggregate hard limits;
   agent cgroup controls are not writable. Tool presence is not enforcement proof.
2. **Report middle ground (2C):** measure print-DOM geometry/fit, actual
   selection/truncation/fallback and image readiness/resource failures, plus
   emitted PDF page count/geometry now. Mark glyph-font usage and uncaptured
   resource-byte identity as not observed. Requested page size, DOM geometry
   and emitted PDF geometry stay distinct. Deeper font/resource instrumentation
   and commercial-print verification are parked outside the arc.

These boundaries are approved, not pending. Align the epic and consumers,
freeze exact producer interfaces, then design dependent execution/interchange
features and the bounded autopilot entry prompt. No implementation or main-model
switch is part of this design pass.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — package boundary and
  design-authority regime
- `docs/scribus-bridge-and-finisher.md` — domain-neutral board-game constraint
  and native-tool boundary
- `apps/api/src/services/browser-pdf.ts` — current fit/preflight behavior
- `apps/api/src/services/press-pdf.ts` — current selection/truncation behavior
- `packages/shared/src/press.ts` — current PressContent source model

## Design decisions and architectural choice

Design complete; **interfaces below are planned, not existing code**. Host owns
validation/commit; no implementation verification is claimed. Domain docs/epic
are the approved foundation equivalents. No UI/mockups. Direct-read mapping used
named source/tests, press-images.ts, integration/library.test.ts, experiment
EVIDENCE.md, Zod and Result/AppError references; no broad scan/fanout.

- **Chosen:** immutable snapshot + narrow source-bound CSS adapter. It proves the
  declaration/observation boundary independently of Typst, IDML and primitives.
- **Rejected:** full sandbox platform here duplicates the Typst runtime owner;
  wrapping unchanged Buffer renderers cannot observe actual omissions or fit.
- **Inherited 1A + 2C:** epic/domain containment language describes the combined
  future, not this CSS slice. Unsupported requirements fail closed.
- **Internal only:** retain public exports, auth/rate limits, statuses, headers
  and errors. No new endpoint, version negotiation or universal layout IR.
- **Advisory:** inherits approved Astra consultation. This worker did not nest
  delegation; the host will run fresh integrated design review. The local
  pre-mortem is not independent review.

## Implementation units

### 1. Portable declarations and observations (checkpoint: schemas-admission)

**Planned files:** `packages/shared/src/template-artifact.ts`, re-exported by
`packages/shared/src/index.ts`. A package is a reviewed collection of template
inputs; a report is evidence from one invocation. Neither is a press-page model.
Card portability example (no renderer or primitive imports):
```json
{"schemaId":"card-deck-fixture","bindings":[{"name":"cards","pointer":"/rows","required":true}]}
```
Input: `{"rows":[{"name":"Scout","text":"Draw a card","cost":1,"art":"art-1"}]}`.

Implement Zod strict objects/discriminated unions in this file; export each
named `...Schema` below and its `z.infer` type with the `Schema` suffix removed.
The following is the exact wire shape specification, not parallel handwritten
production interfaces. All fields are required unless suffixed `?`; no coercion.
`Id` is ASCII `[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}`, `Hash` is 64 lowercase hex,
`Text` is a string of at most 2048 characters, and `Json` is finite JSON data.

| Schema | Fields / variants |
|---|---|
| `TemplateAssetProvenanceSchema` | `{origin:Text, revision:Text\|null, license:Text, redistribution:"allowed"\|"denied"\|"unknown", embedding:"allowed"\|"denied"\|"unknown"}`; origin is citation text, never a fetch instruction |
| `TemplateAssetSchema` | `{id:Id, path:Path, kind:"data"\|"image"\|"font"\|"source"\|"preview"\|"license", sha256:Hash, byteLength:positiveInteger, provenance:TemplateAssetProvenance}` |
| `TemplateContentMappingSchema` | `{schemaId:Id, bindings:Array<{name:Id,pointer:string,required:boolean}>}`; 1–32 unique binding names; schemaId selects a caller-owned validator, not a downloadable schema |
| `TemplateObservationKeySchema` | `"layout"\|"fit"\|"decisions"\|"images"\|"resourceFailures"\|"pdf"\|"glyphFonts"\|"resourceBytes"` |
| `TemplateGuaranteeSchema` | `"hard-cpu"\|"hard-memory"\|"process-tree-cancellation"\|"no-network"\|"package-root-only"` |
| `TemplateRenderRequirementsSchema` | `{observations:TemplateObservationKey[], guarantees:TemplateGuarantee[]}`; unique entries, unknown names rejected |
| `TemplateVariantDescriptorSchema` | `{id:Id,pagination:"single-page"\|"web-pagination",imageSlots:Id[],outputs:Array<"layout"\|"pdf">}`; declarations only, no copied CSS dimensions |
| `TemplateFixtureDeclarationSchema` | `{id:Id,kind:"normal"\|"equal-wrap"\|"overflow",variantId:Id,inputAssetId:Id,previewAssetIds:Id[],guidance:Text}`; input is data, previews are preview assets; equal-wrap supplies two distinct fixture records |
| `TemplatePackageDescriptorSchema` | `{id:Id,title:Text,source:({kind:"adapter",adapterId:Id,revision:Text}\|{kind:"typst",entrypointAssetId:Id,revision:Text,engineVersion:string}),content:TemplateContentMapping,assets:TemplateAsset[],variants:TemplateVariantDescriptor[],requirements:TemplateRenderRequirements,fixtures:TemplateFixtureDeclaration[]}` |
| `TemplateExecutionProfileSchema` | `{id:Id,guarantees:TemplateGuarantee[],limits:{wallMs:positiveInteger,concurrency:positiveInteger,maxOutputBytes:positiveInteger,maxPdfPages:positiveInteger,cpuMs:positiveInteger\|null,cpuQuota:{quotaMicros:positiveInteger,periodMicros:positiveInteger}\|null,memoryBytes:positiveInteger\|null}}`; server-supplied configured controls, not measured peaks |
| `TemplateDecisionSchema` | `{kind:"selection"\|"truncation"\|"fallback"\|"parameter",binding:Id,pointers:string[],reason:Text,beforeCount:nonnegativeInteger\|null,afterCount:nonnegativeInteger\|null,effective:Json}`; emitted where the decision actually occurs |
| `TemplateLayoutGeometrySchema` | `{unit:"css-px"\|"pt",root:Rect,regions:Array<{id:Id,box:Rect,dom:{clientWidth:number,clientHeight:number,scrollWidth:number,scrollHeight:number}\|null}>}`; Rect = `{x,y,width,height}`, finite/nonnegative except x/y; DOM metrics null for non-browser engines, not invented zeroes |
| `TemplateFitSchema` | `{fits:boolean,issues:Array<{code:Id,regionId:Id\|null,message:Text}>}`; false is an observed overflow, not a measurement failure |
| `TemplateImageObservationSchema` | `{ref:Text,inputPointer:string\|null,assetId:Id\|null,outcome:"ready"\|"failed"\|"fallback"\|"omitted",reason:Text\|null,targetPixels:{width:positiveInteger,height:positiveInteger}\|null,naturalPixels:{width:nonnegativeInteger,height:nonnegativeInteger}\|null,domBox:Rect\|null}`; domBox is CSS px on CSS reports |
| `TemplateResourceFailureSchema` | `{ref:Text,kind:"blocked"\|"request-failed"\|"http-error"\|"readiness-timeout",resourceType:Id,status:integer\|null,message:Text}`; safe refs, no signed URL/query/data payloads |
| `TemplatePdfGeometrySchema` | `{pageCount:positiveInteger,pages:Array<{index:nonnegativeInteger,mediaBox:Rect,cropBox:Rect,rotationDegrees:number}>}`; zero-based contiguous pages, boxes in PDF points, not rotated viewport rectangles |
| `TemplateRenderReportSchema` | Shape below; every observation key exists even when unavailable |

```ts
// Planned schema-first exports (helper local to template-artifact.ts).
const observation = <T extends z.ZodType>(value: T) => z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("observed"), value }),
  z.strictObject({ status: z.literal("not-observed"), reason: z.string().max(2048) }),
  z.strictObject({ status: z.literal("failed"), reason: z.string().max(2048) }),
  z.strictObject({ status: z.literal("not-applicable"), reason: z.string().max(2048) }),
]);
export const TemplateRenderReportSchema = z.strictObject({
  package: z.strictObject({ id: IdSchema, digest: HashSchema }),
  variantId: IdSchema,
  mode: z.enum(["layout", "pdf"]),
  outcome: z.enum(["completed", "rejected", "failed"]),
  inputSha256: HashSchema,
  mappedInputSha256: HashSchema,
  renderInput: z.strictObject({ kind: z.enum(["print-dom", "engine-input"]), sha256: HashSchema }).nullable(),
  startedAt: z.iso.datetime(),
  engine: z.strictObject({ name: IdSchema, version: TextSchema.nullable(), adapterBuild: TextSchema }),
  profile: TemplateExecutionProfileSchema,
  requirements: TemplateRenderRequirementsSchema,
  effectiveParameters: JsonObjectSchema,
  requestedPage: z.strictObject({ widthIn: PositiveSchema, heightIn: PositiveSchema }),
  observations: z.strictObject({
    layout: observation(TemplateLayoutGeometrySchema),
    fit: observation(TemplateFitSchema),
    decisions: observation(z.array(TemplateDecisionSchema)),
    images: observation(z.array(TemplateImageObservationSchema)),
    resourceFailures: observation(z.array(TemplateResourceFailureSchema)),
    pdf: observation(TemplatePdfGeometrySchema),
    glyphFonts: observation(z.never()),
    resourceBytes: observation(z.never()),
  }),
  output: z.strictObject({ sha256: HashSchema, byteLength: PositiveIntegerSchema }).nullable(),
});
export type TemplateRenderReport = z.infer<typeof TemplateRenderReportSchema>;
// Same Schema -> z.infer convention for every named schema in the table.
```

Schema refinements: unique asset IDs/paths and variant/fixture IDs; all references
resolve with the stated kind; 1–128 assets, 1–16 variants, at most 64 fixtures,
including normal, two distinct equal-wrap and overflow inputs for each variant.
These remain claims until executed. Font/image rights are explicit even when
unknown. Font family/weight/axes and fallback choices belong to the
primitive/template consumer, which references
this asset ID; it must not redefine asset identity, permission or provenance.
No Node Buffer/process/filesystem types and no primitive imports in shared.
`hard-cpu` means aggregate enforced CPU rate, described by cpuQuota; it does not
mean a cumulative CPU-time ceiling. cpuMs reports such a separate ceiling only
when actually enforced, otherwise null. The legacy CSS profile has cpuQuota
and cpuMs null; the contained Typst profile owns verified quota enforcement.
Unknown/unsupported cumulative-CPU requirements cannot be silently interpreted
as the rate guarantee.

**Source identity:** source.revision is an author/source revision label, not
self-approval, an engine constraint or runtime compatibility proof. Built-in
adapterId selects the source-bound current server adapter; report the actual
current adapterBuild, without requiring its Git commit to equal author revision.
Typst source.engineVersion is required and exact `major.minor.patch` (no ranges,
aliases or inferred defaults). The measured WASM engine is `0.14.2`, distinct
from JS package `0.7.0` and CLI `0.15.0`. The Typst feature defines the fixed
module ABI/render hook and must reject unsupported or mismatched engine versions
before executing package source; admission does not certify that ABI or engine.

`not-observed` means unsupported or execution stopped before measurement;
`failed` means attempted measurement failed; `not-applicable` means the operation
has no such domain (PDF in layout-only, single-page fit in web-pagination).
Empty **observed** lists mean capture completed and found none. CSS glyphFonts
and resourceBytes always use not-observed: readiness is not actual glyph use,
and URL identity is not captured resource bytes. Font request/readiness failures
are resourceFailures; absent-family or fallback glyph usage remains unobserved,
never inferred from document.fonts.check. These two schemas cannot encode observed
success yet; their later owner extends the single schema.

### 2. Immutable reviewed admission and requirement checks (schemas-admission)

**Planned files:** `apps/api/src/services/template-admission.ts`,
`apps/api/src/services/template-content-binding.ts`,
`apps/api/src/services/template-asset-snapshot.ts`,
`apps/api/src/services/press-template-input-models.ts`,
`apps/api/src/services/template-artifact-error.ts`.
The trickiest unit is binding approval to the exact bounded bytes later consumed,
not validating a directory once and reopening changed paths during execution.

```ts
export type TemplatePackageApproval = Readonly<{
  digest: string; approvedBy: string; approvedAt: string;
}>;
// template-asset-snapshot.ts owns the common verified asset port/factory.
export interface TemplateAssetSnapshot {
  readonly assets: readonly TemplateAsset[];
  readonly digest: string; // verified asset-set identity, not approval
  readAsset(assetId: string): Result<Uint8Array, TemplateArtifactError>;
}
export const createTemplateAssetSnapshot: (
  assets: readonly TemplateAsset[],
  contents: readonly Readonly<{ assetId: string; bytes: Uint8Array }>[],
) => Result<TemplateAssetSnapshot, TemplateArtifactError>;
// template-admission.ts consumes that port; approval still binds the full package.
export interface AdmittedTemplatePackage {
  readonly descriptor: TemplatePackageDescriptor;
  readonly digest: string; // full package approval digest
  readonly approval: TemplatePackageApproval;
  readonly assetSnapshot: TemplateAssetSnapshot;
  readAsset(assetId: string): Result<Uint8Array, TemplateArtifactError>; // delegates
}
export const admitTemplateDirectory: (
  directory: string, approval: TemplatePackageApproval,
) => Promise<Result<AdmittedTemplatePackage, TemplateArtifactError>>;
export const checkTemplateRequirements: (
  required: TemplateRenderRequirements, profile: TemplateExecutionProfile,
  supported: readonly TemplateObservationKey[], mode: "layout" | "pdf",
) => Result<void, TemplateArtifactError>;
// template-content-binding.ts owns the preparation port/result/pipeline.
export interface TrustedTemplateInputModel {
  readonly schemaId: string;
  validateAndDefault(raw: TemplateJsonValue): Result<unknown, TemplateArtifactError>;
}
export type PreparedTemplateContent = Readonly<{
  bindings: Readonly<Record<string, TemplateJsonValue>>;
  inputSha256: string;
  mappedInputSha256: string;
}>;
export const prepareTemplateContent: (
  mapping: TemplateContentMapping, inputJson: Uint8Array,
  models: readonly TrustedTemplateInputModel[],
) => Result<PreparedTemplateContent, TemplateArtifactError>;
// press-template-input-models.ts: trusted source-owned callbacks, never JSON code.
export const PRESS_CONTENT_INPUT_MODEL: TrustedTemplateInputModel;
export const PRESS_RELEASE_INPUT_MODEL: TrustedTemplateInputModel;
```

Export `TemplateJsonValueSchema`/`TemplateJsonValue` from shared as bounded finite
JSON; `JsonObjectSchema` is its local record form. Production implementations
infer all wire types; the handles, trusted validator port and preparation result
above are API-only interfaces, not additional JSON/provenance schemas.

- **Private-directory policy (Linux):** caller is a trusted operator/composition
  root supplying an already approved digest. Accepted owners are the running
  service UID or UID 0, including system ancestors. Lstat the entire path: no
  symlinks, and ordinary ancestors/package directories/files must not be group-
  or world-writable. The sole ancestor exception is a root-owned sticky system
  temporary directory such as `/tmp`, immediately followed by a private 0700
  child owned by the service UID or root; all descendants follow the ordinary
  rules. Tests use mkdtemp-created 0700 children there. A 0775 checkout ancestry
  is deliberately not an installation root: use the private temporary location
  or an operator-provisioned compliant root, never silently chmod project dirs.
  Reject special files/multiply linked regular files. Leaf reads use O_NOFOLLOW,
  fstat before/after (identity, size, mtime/ctime), bounded reads and byte hashes.
  Signature stays admitTemplateDirectory(directory, approval). No hostile same-UID
  or root writer protection/openat sandbox is claimed; trusted writers must not
  mutate the installation while the snapshot is captured.
- **Fixed manifest:** `template.json`, strict UTF-8 JSON, at most 128 KiB. Directory
  inventory is bounded while walking: 256 total entries, depth 8, 128 payload
  files, 8 MiB per file, 32 MiB aggregate including manifest. Missing, extra,
  duplicate or changed files fail admission; do not follow a manifest fetch URL.
  Paths are nonempty ASCII relative POSIX paths, at most 240 bytes, components
  `[A-Za-z0-9_][A-Za-z0-9._-]*`; reject empty/`.`/`..` components, backslashes,
  drive/absolute paths, percent escapes and case-fold collisions. Never repair a
  path before checking it. Reserve template.json outside the asset inventory.
- **Allowlist:** data `.json`; image `.png/.jpg/.jpeg/.webp`; font
  `.ttf/.otf/.woff/.woff2`; source `.typ`; preview `.png/.jpg/.pdf`; license
  `.txt/.md`. Extension/kind and basic image/font/PDF signatures must agree.
  JSON is parsed as bounded data. Source/font/image admission verifies identity,
  not executable/decoder safety. `.html/.js/.css/.svg/.zip/.xml/.idml/.sla` and
  other carriers fail without extraction/XML parsing. Generated trusted SVG/QR
  and platform HTTP CSS/fonts are not imported package files. IDML's owner gets
  a separate specialized carrier, not an exception that parses XML here.
- **Digest recipe:** SHA-256 over UTF-8 `JSON.stringify([manifestSha256,
  sortedEntries])`, where sortedEntries are lexicographically path-sorted
  `[path, byteLength, sha256]` tuples from actual captured buffers. Hash manifest
  **raw bytes**, not a reserialized object. Compare supplied approval digest only
  after validating the snapshot. Never issue approval automatically. Freeze the
  parsed descriptor/approval; construct assetSnapshot through the common factory
  below and delegate readAsset to it. Never expose a mutable backing buffer or a
  path to reopen. No installation/cache persistence service is added. Source
  edits after admission cannot affect it.
- **Verified asset-only port:** createTemplateAssetSnapshot requires 1–128 unique
  TemplateAsset IDs/paths and exactly one provided byte buffer per declared ID;
  missing/extra/duplicate buffers reject. Reuse the same shared asset/provenance
  schemas, private path/kind/signature rules and depth-8 path limit; no second
  carrier or provenance model. Bound metadata to 128 KiB canonical digest-input
  bytes, each payload to 8 MiB and aggregate payload to 32 MiB before copies.
  Copy buffers before hashing; verify declared byteLength/hash against those
  copies. Deep-freeze cloned metadata and the handle; readAsset returns a fresh
  copy or INPUT_INVALID for an absent ID. Invalid metadata/buffer inventory is
  INVALID_PACKAGE; limits and hash mismatches use LIMIT_EXCEEDED and
  INTEGRITY_MISMATCH. No filesystem/network I/O, template source/content/variants/
  fixtures or caller approval record is required for a font-only set.
  Asset-set digest is SHA-256 of UTF-8 JSON.stringify(["template-assets", rows]);
  rows are ASCII path-sorted `[id,path,kind,byteLength,sha256,[origin,revision,
  license,redistribution,embedding]]` tuples, with lengths/hashes verified from
  captured bytes. This binds all declared metadata/rights claims but is **not**
  the raw-manifest/full-package approval digest above. Provenance/rights remain
  caller claims: consumers check allowed rights before consumption; identity
  verification is not automatic legal approval. Directory admission reuses this
  factory, retaining its stricter manifest-inclusive aggregate bound. IDML takes
  the same port directly or reuses admittedPackage.assetSnapshot, not a phantom
  executable package or new public resource endpoint.
- **Inert is not executable:** `.typ` bytes can be admitted/identified, but this
  feature registers no Typst executor. Unknown adapter IDs cannot execute. CSS
  admits only a source-bound registry adapter; package source/assets never
  replace its HTML/CSS/script. Denied/unknown rights cannot be treated as permission
  by an asset-consuming adapter; unused evidence assets remain inert declarations.
- **One preparation pipeline:** prepareTemplateContent owns the entire sequence;
  neither CSS nor Typst pre-parses/Zod-validates input or reimplements projection.
  (1) Bound inputJson to 1 MiB **before copying**, snapshot the supplied raw UTF-8
  bytes, and hash those exact bytes as inputSha256. Strict UTF-8/JSON decoding and
  a bounded token walk enforce depth 32 (root depth 1), 50,000 value/container/key
  nodes and forbidden decoded keys `__proto__`, `constructor`, `prototype`
  **before domain Zod can strip unknown keys**. Check every raw subtree, including
  overwritten duplicate-key values; do not rely on walking JSON.parse output
  alone. The bounded token check precedes object materialization with JSON.parse;
  reject nonfinite decoded numbers before invoking the model callback too.
  (2) Select the trusted registered model by mapping.schemaId and call its
  validateAndDefault once on the raw root. schemaId identifies this input model,
  not a bound field's schema. (3) Check the callback result again for bounded
  finite JSON, forbidden keys, depth/nodes and <=1 MiB canonical bytes; reject
  undefined/nonfinite/cyclic/non-JSON results, copy and deep-freeze it.
  (4) Apply RFC 6901 projection to that validated/defaulted root: empty root
  allowed, correct `~0/~1`, no URI fragment/wildcard/expression/prototype tokens;
  own-property reads only and canonical in-range array integers. Missing required
  values error; missing optional values omit the binding. Bound the resulting
  binding object by the same depth/node/1 MiB limits, including duplicated roots.
  (5) Return frozen bindings and mappedInputSha256 over canonical mapped JSON
  **after defaults and projection**, never a raw/pre-default model hash.
  Canonical JSON recursively sorts object keys by JS UTF-16 code-unit order,
  preserves array order and uses JSON.stringify scalar spelling/no whitespace;
  enforce encoded-byte caps while producing it. No eval/schema download/resource
  resolution; server credentials/context never enter these hashes. Raw/model/
  pointer failures use INPUT_INVALID; quotas use LIMIT_EXCEEDED.
  PRESS_CONTENT_INPUT_MODEL (`press-content`) wraps existing PressContentSchema;
  PRESS_RELEASE_INPUT_MODEL (`press-release`) wraps ReleaseOneSheetSchema. Both
  live in the shared API helper press-template-input-models.ts so CSS and Typst
  consume the same source-owned validators/defaults. Card contract tests supply
  a trusted card-deck-fixture validator, not a downloadable schema.
- **Requirements:** union descriptor requirements with caller requirements,
  never weaken either. Admission necessarily performs bounded package-directory
  I/O to validate/hash the snapshot. Render preflight then compares requirements
  against server capabilities before content-asset authorization/metadata/storage
  I/O or browser navigation/launch. Invalid render requirements cause no such
  downstream I/O; they do not undo or forbid earlier admission reads. Reject
  PDF-required/layout-only even if the adapter supports PDF in another mode. After rendering, require each requested observation to be
  `observed` (not failed/not-applicable/not-observed); an observed overflow still
  rejects the curated render. A policy declaration cannot populate guarantees.

**Errors:** one new API `TemplateArtifactError extends AppError`, with
`reason: TemplateArtifactFailureReason` and `report: TemplateRenderReport | null`.
Constructor `(reason, message, report = null)` derives code `TEMPLATE_${reason}`
and status from a fixed local map. Reasons: `INVALID_PACKAGE`, `UNSUPPORTED_FORMAT`,
`PATH_INVALID`, `LIMIT_EXCEEDED`, `INTEGRITY_MISMATCH`, `INPUT_INVALID`,
`UNSUPPORTED_REQUIREMENT`, `FIT_REJECTED` (400); `NOT_APPROVED`, `INPUT_FORBIDDEN`
(403); `ADAPTER_UNAVAILABLE` (503); `ASSET_FAILED`, `PDF_INSPECTION_FAILED`,
`RENDER_FAILED` (502); `RENDER_TIMEOUT` (504). Expected I/O/Zod/browser failures
become Result errors with sanitized messages; no absolute private paths or raw
input in reports. Early admission/authorization failures have no report. Once
rendering starts, failures carry whatever evidence was genuinely captured; PDF
bytes are never returned on a failed Result. Malformed descriptor/mapping or
unknown requirement names there use INVALID_PACKAGE; malformed request/unknown
request requirement names use INPUT_INVALID. A well-formed schemaId not registered
for the selected adapter, or an unavailable adapter, uses ADAPTER_UNAVAILABLE;
this is not malformed JSON/model data. Known observation/guarantee names that the
profile cannot supply use UNSUPPORTED_REQUIREMENT (including glyphFonts/images
where unavailable), never the unknown-name classification.

### 3. Source-bound CSS reporting path (checkpoint: css-evidence)

**Planned files:** new `apps/api/src/services/press-template-render.ts`; additions
inside existing `press-pdf.ts`, `browser-pdf.ts`, `press-template-registry.ts`.
The new request selects an admitted package, never HTML, module path or browser URL.
The trusted context is supplied by an already authorized service/operator caller.

```ts
export type PressTemplateRenderRequest = Readonly<{
  package: AdmittedTemplatePackage; inputJson: Uint8Array; variantId?: string;
  mode: "layout" | "pdf"; requirements: TemplateRenderRequirements;
  parameters: { orientation?: OneSheetOrientation; theme?: PdfExportTheme; destinationUrl?: string };
}>;
export type PressTemplateServerContext = Readonly<{
  actor: LibraryActor;
  creator: RenderCreatorOneSheetInput["creator"];
  exportIdentity: Omit<PdfExportIdentity, "theme">;
  pressPageUrl: string;
  adapterBuild: string;
}>;
export const renderPressTemplate: (
  request: PressTemplateRenderRequest, context: PressTemplateServerContext,
) => Promise<Result<{ report: TemplateRenderReport; pdf: Uint8Array | null }, TemplateArtifactError>>;
// browser-pdf.ts: a private common runner backs old and new exports.
export const renderBrowserPdfWithReport: (
  options: BrowserPdfOptions,
  capture: { mode: "layout" | "pdf"; maxOutputBytes: number; maxPdfPages: number },
) => Promise<Result<BrowserPdfCapture, BrowserPdfCaptureFailure>>;
```

`BrowserPdfCapture` is API-only: `{pdf:Uint8Array|null, browserVersion:string|null,
printDomSha256:string|null, requestedPage:{widthIn:number,heightIn:number},
observations:Pick<TemplateRenderReport["observations"],
"layout"|"fit"|"images"|"resourceFailures"|"pdf">}`.
`BrowserPdfCaptureFailure` is `{error:TemplateArtifactError,capture:BrowserPdfCapture|null}`.
The service constructs the complete/partial report from that per-call capture;
there is no global report sink. Legacy browser exceptions remain unchanged.

- Registry additions are source-bound `prepare` functions beside unchanged
  `render` fields: `prepareCreatorOneSheet`, `prepareReleaseSheet`,
  `prepareReleaseEpk`, `prepareLivePage` in press-pdf.ts, taking their existing
  `Render*Input` and returning `Promise<PreparedPressTemplate>`. That API-only
  type is `{options:BrowserPdfOptions, variantId:string,
  decisions:TemplateDecision[], images:TemplateImageObservation[],
  effectiveParameters:Record<string,TemplateJsonValue>}`. Existing public PDF
  functions call the same preparation then legacy renderBrowserPdf; registry
  render function identity and exports stay intact. The new service dispatches
  `prepare` via PRESS_TEMPLATE_REGISTRY, then the reporting browser path.
- Source adapterId is the existing PressProductId. Band/live products accept
  exactly `{schemaId:"press-content",bindings:[{name:"content",pointer:"",required:true}]}`;
  release products accept exactly
  `{schemaId:"press-release",bindings:[{name:"release",pointer:"",required:true}]}`.
  Their inputJson bytes contain the raw PressContent or ReleaseOneSheet root,
  **not** a `{content:...}`/`{release:...}` envelope. After requirement/context and
  mapping-shape preflight, call prepareTemplateContent(descriptor.content,
  request.inputJson, [PRESS_CONTENT_INPUT_MODEL]) for band/live or the analogous
  PRESS_RELEASE_INPUT_MODEL list for releases. Only a registered model's wrong
  binding name/pointer/required flag is INVALID_PACKAGE; unregistered schemaId
  is ADAPTER_UNAVAILABLE. Use returned bindings.content/release as the already
  validated/defaulted model and returned hashes unchanged. Additional bindings
  are rejected here, not by the neutral envelope. No second Zod/defaulting pass.
  Resolve
  automatic band orientation and EPK mode using existing registry functions;
  caller variantId, if present, must match the actual resolved variant. Validate
  descriptor variant/pagination/output claims against the registry, never use
  manifest claims to choose a different policy. Defaults stay source-owned.
- Before any dimension/byte/HTML I/O, validate context creator.id equals
  actor.creatorId, caller-owned context shape, and content schemas. Collect **all**
  supplied image references (including release.photos[*], artKey, members,
  highlights and unselected arrays); reject foreign legacy keys without probes;
  library keys require canUseAsset(actor,key) before dimensions/downloads.
  Authorization DB lookups are allowed; metadata/storage lookups are not.
  Existing validateOwnedPressKeys misses release.photos and is not sufficient.
  Keep the new collector private to this boundary rather than expanding mutation
  behavior incidentally. No canUseAsset bypass based on admin flags from JSON.
- context.pressPageUrl is server-composed, validated against the configured
  frontend/render origin and exact encoded creator press pathname; reject
  credentials/query/fragment. It is never copied from descriptor/content.
  Caller destinationUrl is only escaped link/QR data under the existing URL
  validation, never a navigation/fetch source. Live-page output observes the
  actual server-rendered page, not asserted equality to the supplied content;
  its report hashes mapped input and explicitly reports no input-driven selection.
  Hash actual post-preparation print DOM serialization as renderInput/print-dom,
  distinguishing SSR content from requested input. Allow up to 64 MiB serialized
  DOM (existing three 10 MiB triptych images are double-base64 embedded), reject
  before further copying/hash when exceeded. This is a post-capture acceptance
  cap, not browser-memory containment or fetched CSS/font/image identity. Missing
  capture is null; missing browser version is null, never invented provenance.
- Reuse actual preparation calculations: decisions append at the real slice,
  normalization/truncateAtWord, orientation, photo-mode, image-validation and
  fallback branches. Extract small shared selection helpers for duplicated
  renderer/planner caps/indexes; do not run slot resolvers as a separate report
  pass or introduce another table of CSS numbers. Remove the module-global
  memberDimensionMemo in favor of per-preparation memo state passed to the
  existing dimension helper, preventing stale/cross-call observations.
- Preserve these policies and report exact selected pointers/counts: members 4;
  highlights vertical 2/horizontal 3; fans 7; streaming links 5; quotes vertical
  1/horizontal 2; first bio paragraph and 440-character word truncation; member
  bio 60/72; highlight description 68 when metric absent; EPK lyric pulls 4,
  story 700, photo threshold 3, hero panels 0–2, body photo 3 vs solo body 1.
  Record normalized original/output text lengths and actual resulting text hash
  in decision.effective, not copies of private prose. Density stays vertical
  compact/horizontal normal, with no retries. Record triptych failure -> solo
  fallback separately from declared mode; actual raster requests come from the
  branch used, not the planned triptych canvas. Apply existing bounded image
  reader to triptych embeds rather than its unbounded download loop; retain
  ordinary image-failure fallback and rendered output semantics.
- Add stable `data-template-region`/`data-template-image` markers only where
  needed to join preparation and DOM. Non-package images use input pointers or
  generated/platform refs, not invented file hashes. Per-call listeners capture
  requestfailed/HTTP >=400 from navigation through final readiness; intentional
  script blocks are identified, not treated as unexpected resource failures.
  No extra fetches/body reads. Unexpected document/stylesheet/font/image request
  failures reject the new path with ASSET_FAILED plus captured evidence; explicit
  preparation fallbacks remain successful recorded policy. Assemble concurrent
  events in stable pointer/ref order rather than completion order.
- Extract one measurement function from assertSinglePageFit, retaining its 1px
  epsilon, visibility, sheet boundary and bottom-padding/anchored-chrome rules.
  The legacy assert uses the same measured issues and same errors. Capture print
  media geometry after fonts/images settle and credit-wrap refinement; on the new
  path wait for assets again after print-media activation, so print-only loads are
  not missed. Final geometry must be after that second wait. Layout-only performs
  exactly that work and skips only page.pdf/inspection. No character oracle.
  Observe sheet + marked regions; live-page uses document body geometry and
  fit:not-applicable, not a fabricated single-sheet measurement.
- `trusted-css-existing` profile: default browser deadline 30,000ms, shared
  Chromium page concurrency 2, asset-wait cap 8,000ms. The browser deadline begins
  at renderBrowserPdf entry (including slot wait), **not** earlier storage/DB
  preparation. No hard aggregate CPU/memory/process-tree/no-network guarantee:
  guarantees `[]`, cpuMs/cpuQuota/memoryBytes null. Existing scripts filter is not an
  allowlist sandbox; retained-head platform HTTP resources are trusted separately.
  Manifest network/resource permissions cannot change it. maxOutputBytes 16 MiB
  and maxPdfPages 100 apply to the new reporting path only. No hard-limit test
  claim here; Docker availability (29.7.1, Linux/cgroup2/systemd; no direct writable
  cgroups) is an input to Typst runtime design, not proof this profile is contained.

### 4. Actual PDF inspection producer (checkpoint: pdf-inspection)

**Planned file:** `apps/api/src/services/template-pdf-inspection.ts`.
**Planned dependency:** exact `pdf-lib@1.17.1` in apps/api/package.json + root
bun.lock when implementing, not installed during this design.

```ts
export const inspectTemplatePdf: (
  bytes: Uint8Array, limits: { maxOutputBytes: number; maxPdfPages: number },
) => Promise<Result<TemplatePdfGeometry, TemplateArtifactError>>;
```

Chosen over pdfjs-dist (unneeded rendering/font machinery) and external Poppler
(new deployed executable/process owner): the required surface is generated,
size-bounded page dictionaries, not hostile arbitrary-PDF rendering. Verified
published npm metadata and packed declarations ephemerally on 2026-09-07:
PDFDocument.load accepts Uint8Array/ArrayBuffer; getPageCount/getPages;
PDFPage.getMediaBox/getCropBox return x/y/width/height; getRotation().angle.
CropBox defaults to MediaBox per the API; report effective crop geometry, not
whether the dictionary explicitly declared it. LoadOptions supports
ignoreEncryption, throwOnInvalidObject, updateMetadata and parseSpeed.

Check nonzero <=16 MiB output **before copying or calling PDFDocument.load**;
call with `{ignoreEncryption:false,throwOnInvalidObject:true,updateMetadata:false}`.
Reject parse errors, encryption, >100 pages and non-finite/invalid boxes or
rotation; normalize valid quarter turns to 0/90/180/270. Preserve box origins and
unrotated dimensions. Chromium output uses default PDF user units; do not apply
these point claims to arbitrary UserUnit-scaled PDF imports. No regex PDF parser.
Successful PDF-mode reports always include observed PDF geometry; single-page
products reject pageCount != 1, while web-pagination may contain multiple pages.
Requested inches, measured CSS px and emitted PDF pt stay separate even when
preferCSSPageSize lets CSS override requested dimensions. A mismatch is observed,
not silently rewritten to the request. Layout-only pdf is not-applicable/output
null; PDF-mode parse failure returns error and no artifact, never a success report.

Byte/page checks are acceptance/parser-entry bounds, **not** hard limits on
Chromium's prior allocation or pdf-lib's in-process parsing. No Promise timeout
is represented as process containment. The future Typst adapter must inspect
its generated PDF inside its protected execution boundary, then validate the
portable report/output on return; never parse imported executable output in the
API merely because this helper exists.

## Testing and acceptance checkpoints

- **schemas-admission:** new `packages/shared/tests/template-artifact.test.ts`
   and `apps/api/tests/services/template-admission.test.ts`,
   `template-asset-snapshot.test.ts`, `template-content-binding.test.ts`. Asset
   tests cover real licensed font-only bytes with no template descriptor, reuse
   from a full admitted package, metadata/input/output mutation isolation,
   inventory/hash/quota failures and rights-claim digest changes without approval.
   Preparation tests reject forbidden/deep/oversized unknown raw subtrees before
   a stripping validator runs, including escaped keys/overwritten duplicates;
   defaults precede root/field projection. Same semantic defaulted bindings with
   different raw whitespace/omitted defaults retain different exact raw hashes
   but identical mapped hashes. Test post-validator invalid/oversized values,
   projection amplification and unregistered-model vs malformed-input vs known
   unavailable-observation errors. Temporary private directory factory, no
   checked-in binary corpus. Exercise valid CSS and card declarations, untrusted
   previews/fixture claims, missing/wrong approval, path/alias/symlink/hardlink/
   special-file cases, exact byte/count boundaries, mutation before/during/after
   snapshot, missing/extra/hash-mismatched files, carrier rejection without
   parser invocation, unknown requirements, unavailable execution and safe JSON
   pointer cases. Invalid render requirements/foreign keys prevent downstream
   content-asset metadata/storage I/O, not earlier admission directory reads.
- **css-evidence:** extend existing services/browser-pdf.test.ts,
   press-pdf.test.ts and press-template-registry.test.ts; new
   services/press-template-render.test.ts. Preserve public exports and all current
   policy fixtures; exercise full image authorization including release photos,
   actual truncation/selection/fallback, no duplicated planner reads, simultaneous
   reports with distinct inputs/resources, deadlines/queue/page/listener cleanup,
   print-only resource failures, overflow and PDF-required/layout-only rejection.
   Verify glyphFonts/resourceBytes stay unavailable, not empty observed arrays.
   All CSS fixture descriptors use the exact required empty-root content/release
   mapping above and raw input-model roots; assert those displayed forms and
   reject envelope/non-root/optional/additional-binding forms for these adapters.
- **pdf-inspection:** new services/template-pdf-inspection.test.ts uses actual
   pdf-lib-generated multi-page, differing MediaBox/CropBox and rotated PDFs;
   malformed/encrypted/oversized/page-limit cases exercise fail-closed behavior.
- **contract-proof:** add integration/template-artifact.test.ts with real Chromium + actual inspector
   (no browser/inspector mocks), using controlled local HTTP CSS/fonts/images and
   source-bound registry preparation. Assert normal fit, equal-character narrow/
   wide wrap with different measured heights, overflow without output, Letter
   612x792pt vs EPK 396x612pt, layout-only typesetting, broken image/resource and
   multi-page live-page behavior. Repeat runs compare geometry/decisions, not raw
   PDF bytes. Include one retained-head real-app check using integration/library
   fixture setup to cover actual web assets, not only a synthetic head.

Retain existing routes/press.test.ts auth/disabled-press/error/one-pager regression
coverage. Replace the page-count/MediaBox PDF regex assertions in
integration/library.test.ts with inspectTemplatePdf; keep unrelated image-content
checks unless independently superseded. Existing browser mocks must evolve to
structured capture results; do not loosen assertions to arbitrary truthiness.
Implementation gates (actual package scripts):
`bun run --filter @snc/shared typecheck`, `bun run --filter @snc/shared test`,
`bun run --filter @snc/api typecheck`, `bun run --filter @snc/api test:unit`, and
`bun run --filter @snc/api test:integration`. Shared has no build script; do not
use the stale build-shared instruction. No new UI/endpoint means no new E2E journey. Integration evidence requires
real Chrome and reports inspector/browser versions; unavailable tooling is a
failed verification prerequisite, not a green skip. This design run did not run
production tests or claim those future results.

## Implementation order and simplification

One feature owner carries four checkpoints, not separate worker APIs. Producer
order is explicit so CSS code never imports a mocked/unimplemented inspector:
1. press-kit-template-artifact-contract-schemas-admission (no sibling dependency).
2. press-kit-template-artifact-contract-pdf-inspection (depends on 1; unit 4's
   actual helper/dependency and its focused tests).
3. press-kit-template-artifact-contract-css-evidence (depends on 2; unit 3).
4. press-kit-template-artifact-contract-contract-proof (depends on 3; integrated
   real-Chromium/inspector proof and public regression gates).

Unit numbering describes concerns, not permission to implement a consumer
before its producer. No production tests or implementation are claimed by this
design pass.

Consolidate preparation, selection and fit logic only where this report needs
one authority. Replace stale global member dimensions and unbounded triptych
reading in touched preparation. No general filesystem framework, new worker,
public upload/preview API, standalone planner/report oracle, schema downloader,
card renderer or primitive compiler. Keep public renderer exceptions as the
existing external contract, not a new compatibility framework.

## Risks and pre-mortem

- **Approval race:** snapshot verified bytes, never reopen paths for execution;
  hostile writers in the private installation parent violate the trust premise.
- **False evidence:** instrument actual branches and per-call capture; test
  fallback/concurrency and print-only loads in real Chrome, not only mocks.
- **Resource safety:** byte/parser-entry bounds are not hard aggregate limits.
  Reject stronger requirements; Typst owns contained execution/inspection proof.
- **Mutable web resources:** DOM/package hashes do not identify downloaded
  CSS/font/image bytes or glyph use. Keep these not-observed; no PDF/X claim.
- **Fallback:** unsupported capture rejects the request rather than substituting
  declarations. No remaining operator question; deep fonts/prepress stay parked.

## Producer contract for dependent designs

- **Shared owner:** template-artifact.ts exports schema-inferred
  TemplatePackageDescriptor, TemplateAsset/TemplateAssetProvenance,
  TemplateContentMapping, TemplateVariantDescriptor, TemplateFixtureDeclaration,
  TemplateRenderRequirements, TemplateGuarantee, TemplateObservationKey,
  TemplateExecutionProfile, TemplateRenderReport and the named observation types.
  These are planned contracts; dependent designs import the implementation later.
- **Admission/asset owner:** admitTemplateDirectory returns AdmittedTemplatePackage
  with assetSnapshot and delegated copied readAsset. createTemplateAssetSnapshot
  supplies the same verified port for font-only resources; asset-set digest is
  distinct from full-package caller approval. Shared metadata/rights claims are
  not legal certification. Specialized IDML handling stays separate; no ZIP/XML
  exception to directory admission.
- **Execution seam:** checkTemplateRequirements enforces descriptor+caller union
  against capabilities/mode. prepareTemplateContent(mapping, rawBytes, trustedModels)
  owns bounded raw checks -> input-root validation/defaults -> bounded finite model
  -> RFC6901 bindings -> canonical mapped hash; exact raw hash remains separate.
  CSS requires content/release empty-root bindings; Typst uses the same PressContent
  validator with approved field bindings. No duplicated adapter pipeline or
  separate public projection API. Programmatic orchestration reuses these owners and
  the same errors/report vocabulary.
- **Typst:** source requires exact engineVersion (measured WASM `0.14.2`, not JS
  package `0.7.0`); revision is only an author/source label. Its owner defines the
  fixed module ABI/render hook, rejects unsupported/mismatched engines before
  source execution, establishes CPU/memory/process-tree/network/package-root
  guarantees, and inspects PDFs inside that protected boundary. Admission supplies
  inert verified bytes, not an executor, ABI certification or containment proof.
- **Primitives/IDML:** reference asset IDs/paths and this provenance owner; no
  primitive types enter the contract. Shared geometry values retain explicit
  observation units; declarations/previews are not observed fit. Unsupported
  observations fail closed; not-observed/failed/not-applicable are distinct.

## Implementation notes — schemas-admission (2026-09-07)

Units 1–2 are implemented without adding dependencies or touching renderer,
PDF, registry, or route code. The shared module now owns the strict descriptor,
asset, requirement, profile, observation/report, and bounded finite-JSON
schemas. The API admission core captures a private directory once, validates
raw manifest and payload identities, computes the manifest-inclusive approval
digest, and delegates immutable copied bytes to the common asset snapshot (whose
rights metadata is intentionally distinct from approval). Requirement checks
fail closed for unsupported capabilities. Content preparation is the sole
bounded raw-JSON/model/default/RFC-6901/canonical-hash pipeline; Press content
and release models are trusted source-owned adapters. The acceptance tests use
an existing licensed Liberation Sans fixture and no new binary or dependency.

## Implementation notes — pdf-inspection (2026-09-07)

Unit 4 is implemented in `apps/api/src/services/template-pdf-inspection.ts`
with the exact `pdf-lib@1.17.1` dependency. The producer checks nonzero output
bytes against the configured parser-entry bound before loading, rejects
malformed/encrypted PDFs and invalid page geometry, enforces the page bound,
and reports effective media/crop boxes with preserved origins and normalized
quarter-turn rotations. Focused real pdf-lib fixtures cover multi-page
geometry, explicit and default CropBoxes, rotations, malformed/truncated,
overbudget, over-page-limit, encrypted, negative-box, and invalid-rotation
cases. API typecheck and the full unit suite pass (2,081 tests).

## Implementation notes — css-evidence (2026-09-07)

Unit 3 now provides source-bound preparation and reporting through
`press-template-render.ts`. The existing registry render identities and public
PDF exports remain unchanged while each product shares a preparation branch
that emits actual selection/truncation/fallback/image evidence. Per-call member
dimension memo state replaces the old module-global memo, and triptych embeds
use the bounded image reader.

The structured Chromium path captures print-media geometry after a second asset
settle, fit issues, marked image observations, print-DOM hashing, browser
provenance, and sorted per-call resource failures. The service performs exact
adapter mapping and descriptor/requirement/context preflight, authorizes every
supplied image reference before preparation I/O, validates the server-composed
creator press URL, and assembles schema-valid complete/partial reports under
the fixed `trusted-css-existing` profile. Layout-only still typesets; PDF
serialization is the only skipped phase. Glyph-font use and resource-byte
identity remain explicitly not-observed, and PDF geometry comes from the
inspector producer.

Verification for this checkpoint: API typecheck, shared typecheck, and the
full API unit suite passes (132 files, 2,089 tests). The next checkpoint owns the
real-Chromium integration proof.

## Implementation summary

All four contract checkpoints are implemented and integrated:

- **Schemas/admission** (`28a700d`): strict shared artifact/report schemas,
  bounded finite JSON, private-directory admission, approval-bound immutable
  asset snapshots, requirement checks, and the single trusted content
  preparation/defaulting/projection/hash pipeline.
- **PDF inspection** (`19ec963`): `pdf-lib@1.17.1` parser-entry bounds,
  fail-closed malformed/encrypted/page-limit/geometry handling, and actual
  media/crop/rotation observations.
- **CSS evidence** (`01b77eb`): source-bound registry preparation, explicit
  selection/truncation/fallback evidence, per-call browser capture, second
  print-media asset settle, fit/layout/image/resource observations, and
  schema-valid reports with unavailable glyph/resource-byte states.
- **Integrated contract proof** (`89418b9`): real Chromium and real inspector
  integration tests for admitted private packages, trusted local HTTP CSS/font/
  image resources, normal/equal-wrap/overflow/layout-only/failure/EPK/live
  pagination paths, raw-vs-mapped hashes, repeat-run determinism, and a
  retained real application head. Legacy library PDF assertions now use the
  same inspector instead of regex parsing.

The final verification run is green: shared typecheck; shared tests (24 files,
727 tests); API typecheck; API unit tests (132 files, 2,089 tests); and API
integration tests (13 files, 66 tests). The real Chromium reports include the
browser version and adapter build, and every integrated PDF geometry assertion
comes from `inspectTemplatePdf`.

### Deviations and discoveries

The integrated equal-wrap proof required a measurable body region; the prior
prepared one-sheet markup exposed only the fixed sheet root. Commit `89418b9`
adds a stable `story` region marker to the horizontal and vertical About
sections as a minimal reporting seam, without changing layout policy or output
semantics. Live-page tests correctly omit `fit` from required observations
because web-pagination reports `fit: not-applicable`. No production hard
containment or Typst execution claim was added.

## Review record

- **Weight:** standard
- **Independent review:** one cross-model Astra pass on 2026-09-07
- **Verdict:** Request changes
- **Adjudication:** 8/8 receiver-confirmed; 0 rejected; 0 parked

All receiver-confirmed findings were fixed in the corrective commit:

| Finding | Fix and discriminating test |
| --- | --- |
| B1 | Re-validate projected bindings for forbidden keys, depth, node count, and canonical bytes, counting duplicated roots (`apps/api/src/services/template-content-binding.ts:384-400`). Projection depth/node/forbidden and byte-amplification regressions are covered by `apps/api/tests/services/template-content-binding.test.ts:97-132`. |
| B2 | Track document/stylesheet/font/image requests through the final print-media readiness acceptance window, force background/pseudo-background resolution, and finalize failures after serialization (`apps/api/src/services/browser-pdf.ts:467-499,646-857`). Delayed print-only HTTP failure is exercised with real Chromium in `apps/api/tests/integration/template-artifact.test.ts:451-461`. |
| B3 | Observe all live `document.images`, preserve stable generated refs, emit fallback/failed/omitted outcomes honestly, and fail closed on invalid instrumentation (`apps/api/src/services/browser-pdf.ts:817-841`; `apps/api/src/services/press-template-render.ts:267-294`). Real-Chromium marked-fallback and unmarked live-image regressions are in `apps/api/tests/integration/template-artifact.test.ts:416-450,516-536`. |
| B4 | Removed fabricated array-shaped geometry fallback; structured capture mocks now exercise the production measurement shape. Admission path fixtures cover symlink, hardlink, FIFO, mutations, and exact file/count limits (`apps/api/src/services/template-admission.ts:132-150`; `apps/api/tests/services/template-admission.test.ts:105-214`). Authorization denial-before-I/O and unconditional unavailable-observation assertions are in `apps/api/tests/services/press-template-render.test.ts:103-142`; stale geometry mocks are updated in `apps/api/tests/services/browser-pdf.test.ts:245-258`. |
| I1 | Resource references are protocol-aware: data URLs collapse to `data:`, HTTP(S) references use a neutral origin `/resource` identifier, and marker refs remain stable (`apps/api/src/services/browser-pdf.ts:117-133`). HTTP signed-path and data-payload regressions are in `apps/api/tests/integration/template-artifact.test.ts:463-474,544-564`. |
| I2 | Missing browser image/resource capture is `not-observed`, never an empty success list; inspected PDF geometry is attached before single-page policy rejection (`apps/api/src/services/press-template-render.ts:267-294,464-468`). Unit regressions are in `apps/api/tests/services/press-template-render.test.ts:121-169`. |
| I3 | Concurrent member/highlight evidence is captured locally and merged by input order without changing rendering concurrency (`apps/api/src/services/press-pdf.ts:633-658`). Controlled reversed-delay preparation test: `apps/api/tests/services/press-pdf.test.ts:298-326`. |
| I4 | The integration font fixture resolves from `import.meta.dirname`, not an absolute checkout path (`apps/api/tests/integration/template-artifact.test.ts:38`). |

Final verification:

| Command | Outcome |
| --- | --- |
| `bun run --filter @snc/shared typecheck` | PASS |
| `bun run --filter @snc/shared test` | PASS — 25 files, 746 tests |
| `bun run --filter @snc/api typecheck` | PASS |
| `bun run --filter @snc/api test:unit` | PASS — 132 files, 2,098 tests |
| `bun run --filter @snc/api test:integration` | PASS — 15 files, 72 tests |

No finding was judged differently on re-inspection.
