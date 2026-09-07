---
id: press-kit-template-typst-track
kind: feature
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: [press-kit-template-primitives-compiler, press-kit-template-artifact-contract]
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-07
---

# Typst execution adapter and contained execution foundation

## Brief and design status

Add an internal Typst render path consuming the artifact owner's reviewed,
immutable directory snapshot and portable Result/report. **This feature owns
hard CPU-rate, aggregate memory and process-tree containment inside the epic,
before any imported executable source runs.** The later programmatic service
reuses this foundation; it is not a prerequisite or a second worker owner.
CSS/Chromium stays unchanged. No public endpoint, picker, automatic registry
registration, production package activation, IDML prerequisite or site migration.

Design complete; interfaces and files below are **planned, not implemented**.
The operator requested design of the remaining epic before manually switching
main orchestration to GLM for implementation autopilot. This pass changes only
this feature and its three child checkpoints; no code, installs, containers,
commits, push, model switch or execution-proof claims. Implementation remains
gated by the two producer features and the containment checkpoint. Design checks:
work-view resolves all three children; the eight-item dependency closure is
acyclic; targeted document links and git diff --check pass. These are planning
checks, not production verification.

## Grounding and architectural choice

Read the approved parent/domain foundations instead of absent VISION/SPEC,
artifact-contract and numeric-primitives designs, project rules, Typst reference,
experiment EVIDENCE/README and actual wasm-worker.ts, wasm.ts, process.ts,
fixtures/press.typ, browser-pdf.ts, press-template-registry.ts, press.ts,
index.ts, package scripts and integration harness. Direct-read mapping; no
nested agents. Inherits approved Astra 1A + 2C advice; local pre-mortem is not
independent review. No UI surface or mockups.

- **Choose fresh per-job Docker/OCI + Bun/WASM:** pinned JS packages 0.7.0 and
  their measured embedded Typst 0.14.2 preserve the verified runWithWorld/query
  seam. A separately scheduled supervisor owns wall expiry; Docker/cgroup2 owns
  kernel containment. Fresh processes avoid retained world/input/cache state.
- **Reject local CLI/process groups:** CLI 0.15.0 is a different engine; process
  groups and sampled RSS do not prove aggregate memory containment. Direct host
  cgroups are not writable. CLI is not an automatic fallback.
- **Reject API-resident WASM or a warm generic worker pool:** synchronous compile
  can starve cancellation; the probe's infinite loop self-limited. Pool state,
  generic jobs and deployment orchestration are not needed for one internal lane.

Host read-only evidence supplied for this design: Docker server 29.7.1,
Linux/cgroup2/systemd, daemon accessible. **No limit/provisioning proof follows.**
The selected immutable image, daemon-visible staging root and controller permission
must be available and proven at checkpoint 1. Local-ID proof needs no publication;
a provisioned deployment still needs its own verification, not host assumptions.

## Producer alignment requests

The host reconciled this addition into the artifact owner's planned shared
schema; consumers must not maintain a parallel profile shape:

```ts
// TemplateExecutionProfileSchema.limits, required for every profile:
cpuQuota: z.strictObject({
  quotaMicros: PositiveIntegerSchema,
  periodMicros: PositiveIntegerSchema,
}).nullable()
```

Define `hard-cpu` as **aggregate cgroup CPU-rate enforcement**, not a cumulative
CPU-time ceiling. `cpuMs` remains a cumulative CPU-time limit or null; this
profile has `cpuMs:null`. CSS has `cpuQuota:null`. Typst has
`cpuQuota:{quotaMicros:100000,periodMicros:100000}`. If a consumer requires a
cumulative CPU budget, reject it; neither per-process RLIMIT_CPU nor quota × a
JavaScript timeout certifies that guarantee. Consume the producer's aligned
schema before implementation; do not maintain a parallel consumer profile.

No requestedPage change is needed: the internal Typst request below requires
actual caller-requested dimensions before execution, and the wrapper consumes
those exact dimensions. Never populate requestedPage from the emitted PDF.
No primitive types/version fields enter template-artifact.ts. Consume the
numeric compiler's `projectPressPrimitivesToTypst(...).text` as ordinary hashed
`.typ` source bytes inside an approved package, never a mutable runtime injection.
The frozen exports are `snc_page_{letter|half_letter}_{width|height}` and
`snc_print_{baseline|inset|gutter|space_1|space_2|space_3|space_4|space_6|space_8}`.
The primitive feature now depends on the artifact contract for actual PDF proof;
its shared numeric module still imports no contract types. Keep both explicit
producer gates here; that upstream serialization also protects shared-index and
press-pdf ownership.

## Implementation units

### 1. Containment preflight and job controller (contained-runtime checkpoint)

A job is one cold, bounded attempt to typeset reviewed source and inspect its
output. The Docker daemon/controller is trusted infrastructure; package source
never receives its socket, host environment or command-selection authority.

**Planned files:** `apps/api/src/services/template-runtime.ts`,
`apps/api/src/services/template-worker-protocol.ts`,
`workers/template-render/Dockerfile`, `workers/template-render/.dockerignore`,
`workers/template-render/package.json`, `workers/template-render/bun.lock`,
`workers/template-render/src/supervisor.py`,
`workers/template-render/src/probe-worker.py`,
`scripts/build-template-worker.ts`, `scripts/preflight-template-runtime.ts`.
The protocol module uses strict Zod schemas and inferred types; no parallel
handwritten report/observation vocabulary.

```ts
export type TemplateRuntimeImageReference = Readonly<
  | { kind: "local-image-id"; imageId: `sha256:${string}` }
  | { kind: "repository-digest"; reference: `${string}@sha256:${string}` }
>;
export interface TemplateRuntimeConfig {
  readonly imageRef: TemplateRuntimeImageReference;
  readonly jobRoot: string; // operator-provisioned private, local-daemon-visible root
  readonly deploymentId: string; // server-owned safe Docker label/name component
}
export interface TemplatePageRequest {
  readonly widthIn: number;
  readonly heightIn: number;
  readonly insetPt: number;
}
export interface TemplateWorkerInput {
  readonly jobId: string;
  readonly variantId: string;
  readonly mode: "layout" | "pdf";
  readonly page: TemplatePageRequest;
  readonly dataJson: string;
  readonly requirements: TemplateRenderRequirements;
}
export interface TemplateRuntimeFailure {
  readonly error: TemplateArtifactError;
  readonly capture: TemplateWorkerCapture | null;
}
export interface TemplateRuntime {
  readonly profile: TemplateExecutionProfile;
  execute(input: TemplateWorkerInput, snapshot: AdmittedTemplatePackage,
    signal?: AbortSignal): Promise<Result<TemplateWorkerCapture, TemplateRuntimeFailure>>;
  close(): Promise<Result<void, TemplateArtifactError>>;
}
export const createTemplateRuntime: (
  config: TemplateRuntimeConfig,
) => Promise<Result<TemplateRuntime, TemplateArtifactError>>;
export const proveTemplateRuntime: (
  config: TemplateRuntimeConfig,
) => Promise<Result<TemplateRuntimeProof, TemplateArtifactError>>;
```

The image-reference schema is a strict discriminated union matching the type
above. Validate each digest as exactly 64 lowercase hex characters; repository
references require an explicit valid repository name and no tag. Template literal
types alone are not validation. Local image IDs support build/integration proof
without registry publication; repository digests support provisioned deployment.
Neither branch accepts mutable tags or performs runtime pulls.

`TemplateWorkerCaptureSchema` is API-only:
`{jobId, engineVersion, renderInputSha256, observations, runtime, failure, pdfBytes}`.
`observations` reuses the complete shared observation object; `runtime` is
`{imageId, wrapperSha256, wasmSha256, lockSha256, bunVersion, pythonVersion,
jsVersion, osRelease, architecture, fontAssetIds:string[], mappedAssetIds:string[],
fitScope:"wrapper-returned-normal-flow"}`. Hashes use the shared hash constraint;
strings are bounded. `failure` is null or `{reason, message}` using the artifact
error reasons, never a new public error enum. `pdfBytes` is an internal
Uint8Array|null, transported separately, not JSON/base64. The wire JSON header
replaces pdfBytes with `pdfByteLength` (0..16 MiB) and omits imageId: the controller
inserts imageId from Docker inspection, not from a worker self-claim. Local input
schemas mirror TemplateWorkerInput and bound dataJson to 1 MiB after canonical
serialization; page/variant/job constraints are rechecked inside the worker.
`TemplateRuntimeProofSchema`
is a local receipt `{imageId, daemonId, daemonVersion, kernelRelease,
architecture, profile, checks:Array<{id,passed,evidence}>, checkedAt}`; all checks
below must pass. Server creates it from actual probes, never manifest fields.
createTemplateRuntime runs proof before returning a usable handle; no package can
supply one. The internal caller owns close() in finally; this feature does not
auto-start a runtime in the current public API bootstrap.

#### Enforcement profile and provisioning gate

Profile ID `typst-docker-cgroup2`; fixed initial limits, not package-tunable:
concurrency 1 per deployment slot, wallMs 30000, memoryBytes 536870912,
maxOutputBytes 16777216, maxPdfPages 1, cpuMs null, quota 100000/100000 µs.
Only after proof, guarantees contains hard-cpu, hard-memory,
process-tree-cancellation, no-network and package-root-only. The last means the
Typst virtual world admits package bytes plus generated /job and trusted wrapper
inputs, never ambient host/image files; it is not a claim that the supervisor
cannot read its own runtime. Also pids.max 64 (processes **and threads**),
swap disabled, /tmp tmpfs 64 MiB,
/output tmpfs 20 MiB, JSON capture 256 KiB and stderr 64 KiB. These are proposed
budgets to prove, not measured capacity. If pinned initialization cannot fit,
stop and surface measured evidence before changing/re-proving the profile.

- Build an immutable worker image using digest-pinned base/runtime inputs and
  exact Bun, Python and dependency versions recorded by the build. The first
  implementation gate resolves real digests; no invented digest or floating
  production tag. Pin Typst wrapper/compiler/renderer to 0.7.0 and pdf-lib to
  the artifact owner's exact 1.17.1. Keep worker dependencies outside API startup.
- Build script stages a **fresh allowlisted temporary build context**, not the
  repository root: Dockerfile, worker manifest/lock, bundled worker/shared/helper
  code, supervisor and trusted probe only. Bundle the owner's PDF inspector and
  its narrow Result/error/schema dependencies; do not copy API config/app/env.
  Dockerfile has explicit COPY entries and .dockerignore denies everything else.
  No project .env, secret, credential, Docker config or host home enters context.
  Dependency acquisition is an explicit build/provisioning act, never a render.
  Build the complete intended worker image before its containment proof; ABI
  source may be authored early for that build, but no imported package source
  executes until proof passes. Checkpoints are verification boundaries, not
  exclusive file assignments. Any later worker/image byte change invalidates
  the proof and requires re-proving the final exact image before package use;
  a probe-only image cannot certify the production worker.
- Build/provision image separately. For `local-image-id`, inspect the full config
  ID and require `.Id === imageRef.imageId`; absent RepoDigests is valid. The build
  script returns the actual local config ID for this branch, so local build and
  integration proof need no registry push. For `repository-digest`, require exact
  RepoDigests membership for imageRef.reference and capture that inspected .Id.
  At startup and every job verify the selected branch; create by the captured
  config ID and require container.Image to equal it. Manifest digest and config
  ID are different hashes, never compared as if interchangeable. Runtime uses
  `--pull=never`. Missing/mismatched immutable identity, wrong architecture or
  unsupported daemon is ADAPTER_UNAVAILABLE. No push is authorized by this design;
  publishing/provisioning a repository reference requires separate operator action.
  Do not pull at runtime, install Docker, mount sockets, change global daemon
  settings or loosen sandbox policy automatically.
- Concrete create policy: nonroot UID:GID 65532:65532, no-new-privileges,
  cap-drop ALL, Docker default seccomp (never unconfined), readonly rootfs,
  private PID/IPC namespaces, network none, no published ports, pids-limit 64,
  memory 512m and memory-swap 512m, cpu-period/cpu-quota 100000/100000,
  restart=no, no TTY, log-driver none. Controlled environment only (PATH,
  LANG=C.UTF-8, TZ=UTC, HOME=/tmp); no inherited env or --env-file.
- Mount only this invocation's admitted-byte staging tree readonly at /input,
  with private propagation and no nested mounts. It contains descriptor, data
  and asset copies, not the original installation directory. Worker verifies
  staged asset lengths/hashes against the admitted inventory before mapping.
  Keep jobRoot and each job's host parent 0700. After writing the separate input
  subtree, freeze its mounted root and subdirectories to 0555 and regular files
  to 0444; bind that subtree, not its private parent. UID 65532 traverses /input
  directly through the mount without traversing host ancestors, which stay
  private. A mounted 0700 root owned by the controller is not acceptable. Prove
  nonroot read access and write denial in preflight. /tmp and /output are private
  rw,noexec,nosuid,nodev tmpfs mounts with the sizes above, uid/gid 65532 and mode
  0700. No Docker socket, host /proc, host root, credentials or devices.
  Container kernel tmpfs accounting is part of the memory proof, not assumed.
- Inspect effective container configuration before start. Inside trusted probe,
  read effective cgroup2 cpu.max, memory.max, memory.swap.max and pids.max plus
  namespace/security state. Settings plus observed stress outcomes establish
  this profile. Permission to run docker or successful flag parsing alone does not.

#### Lifetime, transport and ownership

The Python stdlib supervisor is PID 1, never the compiler. It starts its
monotonic 30-second timer **before** spawning Bun; timer remains active through
initialization, compile/query, PDF inspection and output transfer. It uses
nonblocking I/O/select and a separate compiler process, not Bun/Promise timers.
It handles TERM, kills all same-UID descendants in its private PID namespace,
reaps with waitpid, and exits; PID-namespace teardown catches setsid/TERM-resistant
children. The timeout path does not depend on the API event loop. Linux scheduling
is not real-time: record observed deadline overshoot; do not promise zero latency
under host suspension/starvation. Quota bounds CPU rate; memory.max bounds the
aggregate charged job memory including descendants/tmpfs, not host daemon RSS.

Compiler writes only /output/report.json and optional /output/result.pdf.
Supervisor drains bounded diagnostics, rejects output floods, reaps descendants
before reading outputs with no-follow regular-file checks, then streams a single
frame: 4-byte unsigned big-endian JSON length, bounded UTF-8 header, exactly
pdfByteLength opaque PDF bytes, EOF. No source-generated stdout protocol or TAR
extraction. Failure sends no PDF. Supervisor's timer covers blocked output writes.
API bounds header/bytes **before** accumulation, schema-validates the header,
checks job/engine/image identities and output consistency, and hashes bytes;
it never invokes a PDF parser on them. Truncation, trailing bytes, invalid status,
unexpected exit or malformed report are failures even if a PDF was emitted.

Controller uses node:child_process.spawn argument arrays, no shell or inherited
Docker endpoint override; only the approved local daemon endpoint. It journals
job token/container name/staging ownership before create. One deterministic
Docker slot name per deployment makes concurrent creates mutually exclusive;
no unbounded queue (busy returns ADAPTER_UNAVAILABLE). Every attempt also has an
unguessable token label. A collision never authorizes killing another job.
Controller staging/control deadlines are bounded operational timers, distinct
from the supervisor's independently enforced running-job deadline.

On cancellation, timeout, protocol/startup failure or close: cancel owned create/
attach subprocesses, reconcile the token if create/start response was lost,
kill the exact owned container, await stopped state, remove it, reap CLI children,
then remove staging and journal. Finally runs after every outcome, including
success. Never release the slot or return success before cleanup verification.
Bound daemon commands and cleanup to 5 seconds per attempt/10 seconds cleanup;
on daemon failure return ADAPTER_UNAVAILABLE, quarantine runtime, retain journal
for reconciliation and do not claim removal succeeded. Independent supervisor
still bounds a running job. On restart, reap exited token-matching leftovers
and their staging; a running slot is waited out, never adopted/replaced. If it
outlives its supervisor budget, fail closed and require operator recovery.
No user files or unrelated containers are swept. Power/daemon loss prevents
immediate cleanup proof; durable reconciliation is explicit, not a false guarantee.

### 2. Fixed Typst module ABI and measurement (runtime-abi checkpoint)

**Planned files:** `workers/template-render/src/typst-worker.ts`,
`workers/template-render/src/typst-wrapper.typ`.

Accept only descriptor.source.kind typst, exact engineVersion `0.14.2`, explicit
entrypointAssetId resolving to a source asset, one selected single-page variant,
and declared layout/pdf output. Revision remains an author label. Reject engine
ranges, `0.15.0`, web-pagination or unsupported outputs before starting package
execution. Worker independently queries sys.version from **trusted probe source**
in the initialized engine, before mapping/importing any package source; mismatch
fails closed even if image metadata says 0.14.2.

Freeze the entrypoint as a **module exporting `render(data) -> content`**, not a
whole document, not a function name from JSON and not a package fit callback:

```typst
// Package entrypoint: imports may use ordinary admitted .typ assets.
#let render(data) = [
  #text(size: 24pt)[#data.title]
  #par()[#data.body]
]
```

The worker maps strict UTF-8 .typ via addSource at `/package/<asset.path>`;
other consumable data/images via mapShadow at those paths. Generated immutable
JSON is `/job/data.json`; the trusted wrapper is `/platform/main.typ`.
Only explicit `sys.inputs` are `data-path:"/job/data.json"`,
`variant-id:<selected id>` and `job-id:<server job id>` on every run. No inherited
inputs, environment, schema downloader, arbitrary user JS or source eval in the
JS adapter. Missing virtual paths fail rather than falling through to host files.

Wrapper import path is substituted solely from the admitted, path-validated
entrypoint; page numbers are server-validated literals, never raw string code.
It imports the module as `template` and calls
`template.render(json(sys.inputs.at("data-path")).bindings)` once; reject a
non-content result instead of coercing it. Page is fixed to widthIn×72pt,
heightIn×72pt, insetPt margins,
no header/footer. Set fallback:false at the wrapper. A top-level `layout(size =>
...)` obtains the actual available layout width/height; under that same style
context, `measure(body,width:size.width)` measures the returned content. Place
that same value in a nonbreaking width-constrained block in that layout region.

Trusted wrapper emits exactly one `<snc-runtime-layout>` metadata record:
`{jobId, variantId, engine, availableWidthPt, availableHeightPt, insetPt,
contentWidthPt, contentHeightPt}` from sys.version, layout context and actual
measure values.
No package `fits` flag, character count, capacity declaration, preview or cached
metadata is read. Worker queries via runWithWorld/world.query after real compile,
validates one finite record and expected job/variant/engine, compares actual
available size to the requested page minus margins, and computes fits itself:
content width <= availableWidth + 0.01pt and height <= availableHeight + 0.01pt.
Root geometry is the observed wrapper layout area plus its margins; region `body`
is measured content at insetPt; unit pt and DOM metrics null. A size mismatch
rejects with the actual observation retained. This is wrapper layout geometry,
not an emitted-PDF claim. Reject missing/duplicate/invalid records.

**Trust scope:** this measures the runtime-returned normal-flow content, not
arbitrary painted ink, hidden text, glyph use or all out-of-flow placements.
Imported modules may have side effects or return maliciously constructed content;
reviewed source approval remains necessary. Labels/job IDs are joins, not an
unforgeable Typst attestation boundary. Template-authored extra metadata is not
accepted as platform measurement. Report `fitScope` and wrapper hash so callers
cannot mistake this for generic fidelity. Required stronger guarantees are
unsupported, never silently downgraded. No universal layout DSL/static source
policer is introduced; unsupported strict fidelity needs another scoped owner.

Load only approved font asset copies with loadFonts(...,{assets:false}) and
explicit denied fetcher. First profile supports TTF/OTF; reject WOFF/WOFF2 font
consumption until proven. Verify embedding/redistribution permission for consumed
fonts/images before execution; denied/unknown is INPUT_FORBIDDEN. Previews and
license files stay inert. Record mapped IDs and font files passed to loadFonts,
not actual glyph selection. No system fonts, bundled fallback font set, external
package cache, remote assets or @preview download. Deny fetch before compiler
initialization; additionally prove the virtual FS cannot read unmapped image/host
paths. Network-none is a separate kernel barrier, not the fetch function's claim.

Collect bounded structured compiler/query/serialization diagnostics. Missing
font warnings **reject even when PDF bytes exist**; missing image/file or blocked
resource rejects ASSET_FAILED. Unknown warnings reject RENDER_FAILED rather than
being ignored. Avoid raw source snippets, private paths, URLs or arbitrary panic
text in reports/logs; use stable sanitized reason codes/messages. Dispose world
in explicit failure handling; the per-job process is always destroyed, so a
wrapper callback exception cannot poison a later render.

### 3. Internal adapter, portable report and protected PDF proof (render-proof)

**Planned file:** `apps/api/src/services/typst-template-render.ts`.

```ts
export type TypstTemplateRenderRequest = Readonly<{
  package: AdmittedTemplatePackage;
  inputJson: Uint8Array; // exact caller-supplied raw UTF-8 JSON bytes
  variantId: string;
  mode: "layout" | "pdf";
  page: TemplatePageRequest;
  requirements: TemplateRenderRequirements;
}>;
export const renderTypstTemplate: (
  request: TypstTemplateRenderRequest,
  context: { runtime: TemplateRuntime; adapterBuild: string; signal?: AbortSignal },
) => Promise<Result<{
  report: TemplateRenderReport; pdf: Uint8Array | null;
}, TemplateArtifactError>>;
```

This is a service/operator seam only. Descriptor and caller requirements are
unioned and checked before any worker/source execution, then rechecked against
actual observations. Page dimensions must be finite 1..24 inches; insetPt finite
positive and less than half either dimension. No implicit page defaults. The
request establishes page intent; actual PDF dimensions are compared, not copied
into requestedPage. Package approval and content schema are checked before run.

First platform input model is schemaId `press-content`, with a raw PressContent
root, not a bindings envelope. Import PRESS_CONTENT_INPUT_MODEL from the artifact
owner's press-template-input-models.ts and call
`prepareTemplateContent(descriptor.content, request.inputJson, [PRESS_CONTENT_INPUT_MODEL])`
once after request/requirements preflight and before runtime.execute. This shared
producer checks bounded raw JSON/forbidden keys/depth/nodes **before** domain Zod
can strip unknown keys, then validates/defaults the root, checks bounded finite
JSON again, projects RFC6901 bindings and hashes canonical mapped JSON. No Typst
pre-parse, schema-first stripping, second defaulting pass or separate binder.
Accept the approved descriptor's 1–32 bounded bindings (including empty root),
not an adapter-specific key allowlist. The producer owns raw/model/mapped 1 MiB
caps and pointer/prototype rules; cap final /job/data.json at 1 MiB too. JSON
scalars, null, arrays and objects selected from validated PressContent are valid;
binding neither evaluates code nor resolves resources.

`title:/tagline` and `body:/longBio` are the first fixture's mapping, not a universal
ABI. That fixture supplies strings for its own text rendering; other approved
modules handle their chosen bound values. The adapter performs no truncation or
storage/URL resolution. Media references remain inert JSON; only separately
admitted package assets are mapped as files. A template attempting to read a
missing/unmapped file still receives a real compiler/resource failure. Existing
CSS member/highlight/photo/truncation policies are untouched, not silently replaced
by Typst. No claim that unused fields or media references appear in the output.
Record actual mapping selections (original pointers); report decisions cover
only platform mapping/parameters, not all decisions inside arbitrary Typst source.
A well-formed unregistered schemaId returns ADAPTER_UNAVAILABLE; malformed mapping/
request/model input uses the producer's INVALID_PACKAGE/INPUT_INVALID distinction.
Known unavailable observations return UNSUPPORTED_REQUIREMENT. Neutral card
portability remains a contract fixture, not a second rendering product.

Use prepareTemplateContent's inputSha256 (exact original raw bytes) and
mappedInputSha256 (after defaults/projection) unchanged; do not label a parsed/
defaulted root hash as raw-input provenance. Hash actual /job/data.json bytes
separately. dataJson is `{bindings:<mapped object>,variantId:<id>}` on wire;
the wrapper passes `.bindings` to render and variant is available through
sys.inputs. The renderInput engine-input hash covers the exact dataJson bytes;
package digest plus wrapper hash separately bind executable input. No new hash
recipe replaces the producer's approved package digest. Add execution parameters
(page/inset, mapping policy, fitScope, runtime identities and mapped/font asset
IDs) from this invocation, not author-cached declarations.

- `engine` reports Typst/actual 0.14.2/current adapterBuild; runtime additionally
  distinguishes JS 0.7.0, Bun, Python, image ID, OS/architecture, WASM/lock/wrapper
  hashes. Known package asset identities come from the admitted digest/assets;
  they do not populate resourceBytes or glyphFonts.
- On successful layout, layout/fit are observed; decisions are observed for the
  adapter's bounded scope. resourceFailures captures diagnostics and denied
  resolver/fetch attempts (observed empty only after successful capture).
  images remains not-observed: no runtime placement/natural-pixel collector is
  claimed. This is a limited Typst capability; CSS's approved 2C image capture has
  not been ported. glyphFonts and resourceBytes are always not-observed. Required images,
  glyphFonts/resourceBytes or strict fidelity reject as unavailable before run.
- Layout-only compiles and queries the same wrapper, omitting only serialization
  and PDF inspection; pdf is not-applicable, output null. Overflow returns
  FIT_REJECTED with observed fit:false and no PDF, not a successful dry-run.
- PDF mode calls world.pdf only after successful fit/diagnostics. Execute the
  artifact owner's `inspectTemplatePdf(bytes,limits)` **inside the same protected
  worker**, before emitting bytes. Its parser-entry cap is 16 MiB/100 pages;
  the profile's one-page acceptance cap is applied after inspection so ordinary
  multi-page mismatches retain actual geometry. Above 100 pages is inspection
  failure without an invented observation. Inspect actual page count, MediaBox, effective
  CropBox and rotation; reject malformed/encrypted/oversized/nonfinite output,
  pageCount != 1, nonzero rotation or page/crop dimensions/origins differing from
  the requested single-page canvas by >0.01pt. Record observed mismatches before
  rejecting; never rewrite observations. Known Typst output uses default PDF
  units; arbitrary PDF import/UserUnit/prepress is not supported.
- The API validates returned portable geometry/report, PDF length/hash and job
  binding only. It never calls the in-process PDF helper on Typst output. A bad
  parser, malformed image/font or engine allocation therefore stays under the
  same cgroup and supervisor budget as compilation.

Use existing TemplateArtifactError reasons: invalid input/package -> INPUT_INVALID/
INVALID_PACKAGE; unsupported engine/runtime/provisioning -> ADAPTER_UNAVAILABLE;
unavailable observation/variant capability -> UNSUPPORTED_REQUIREMENT; resource
failure -> ASSET_FAILED; fit/page mismatch -> FIT_REJECTED; PDF parser failure ->
PDF_INSPECTION_FAILED; proven OOM/pids/output cap -> LIMIT_EXCEEDED (use trusted
supervisor cgroup memory.events/pids.events or Docker OOM state, never infer OOM
solely from exit 137); wall expiry ->
RENDER_TIMEOUT; cancellation/crash/protocol/compiler -> RENDER_FAILED. Cancellation
has a sanitized explicit message; no fake public 499 endpoint is introduced.
Early rejection has report:null. On execute failure the controller preserves
validated partial evidence in TemplateRuntimeFailure.capture; the adapter joins
it with request provenance to build the shared error's partial failed/rejected
report. Uncaptured observations remain not-observed, attempted failures failed;
no capture is invented for an abrupt kill. Worker failure headers map to this
Result error branch, never ok(capture-with-failure). Failure never returns PDF
bytes. Missing PDF-mode capture cannot produce completed.

## Testing, order and acceptance checkpoints

One feature owner carries three durable checkpoints, not three separate workers:

1. **press-kit-template-typst-track-contained-runtime** — no sibling dependency;
   explicitly also blocked by both feature producers. Implement provisioning,
   controller, supervisor and trusted probes first. No imported Typst until proof.
2. **press-kit-template-typst-track-runtime-abi** — depends on checkpoint 1.
   Fixed source hook, engine pin, mapped local assets and actual typesetting.
3. **press-kit-template-typst-track-render-proof** — depends on checkpoint 2.
   Internal PressContent/report integration, contained inspector, lifecycle proof.

New API unit tests: `tests/services/template-runtime.test.ts` (both immutable
reference branches, local ID with no RepoDigests, tag/digest mismatch rejection,
protocol bounds, cancellation/create ambiguity, cleanup failure quarantine), and
`tests/services/typst-template-render.test.ts` (requirements union, engine/page/input
preflight, no source execution on rejection, partial reports). Adapter seam tests
use the real shared preparation and root-model callback: forbidden/deep unknown
raw subtrees fail before stripping/defaulting or runtime.execute; omitted defaults
and explicit defaults project identically while raw-byte hashes differ. Accept
approved alternate keys/root and scalar/null/array/object values, preserve bounded
pointer/prototype/size failures, distinguish unregistered schemaId from malformed
input and unavailable observations, and assert media JSON causes no storage/network
resolution. The complete preparation matrix remains producer-owned. Required images rejects before execution; missing-file diagnostics
remain actual execution evidence. Mocks prove these interfaces, not hard limits. Do not clone the shared admission malformed-input
matrix or assert only Docker flags. Existing browser/press/route regression tests
must pass unchanged; no public route or E2E journey is added.

New `apps/api/tests/integration/template-runtime.test.ts` runs trusted probe
operations in the **same image, entrypoint, cgroup, mounts and controller** as
render jobs, with no imported source. Run local proof using the built config ID
without pushing or requiring RepoDigests; verify UID 65532 reads 0444 input files
through 0555 mounted directories while host ancestors remain 0700. CPU burn across
children/threads observes quota throttling and cgroup usage; multi-process touched allocations including
tmpfs exhaust memory and demonstrate aggregate enforcement/OOM; fork/thread fanout
hits pids.max; direct socket/DNS/connect attempts cannot reach a test host listener;
host-secret sentinel is absent; input/root write and privilege escalation attempts
fail; /tmp/output exhaustion and stdout/stderr flooding fail boundedly. Probe
operations are a fixed trusted allowlist, unavailable through render input.

Run sustained CPU/noncooperative work beyond the independent wall budget, including
an intentionally blocked API event loop while an external test observer watches
container state. Assert supervisor termination and record actual overshoot (initial
acceptance <=2 seconds on an otherwise healthy host). Include TERM-resistant,
setsid descendants, cancellation during start/compile/inspection/transfer, supervisor
crash/OOM, lost create acknowledgement, invalid frames, and abrupt controller exit/
restart reconciliation. Assert stopped/removed owned container, no remaining job
processes, cleaned mounts/staging, slot recovery, and an unaffected neighboring
canary. CPU quota evidence is aggregate cpu.stat/throttling, not low sampled RSS or
the Typst self-limiting loop. Daemon-loss tests must assert quarantine/journal then
reconciliation, not fabricate instantaneous cleanup.

New `apps/api/tests/integration/typst-template-render.test.ts` uses real admission,
real container/compiler and the real bundled inspector. Approved **test-only**
package fixtures under `apps/api/tests/fixtures/typst-template/` include source,
generated numeric projection source asset, licensed TTF regular/bold, local PNG,
manifest and normal/equal-wrap/overflow raw PressContent-root JSON bytes (no
content/bindings envelope). Fixtures use the shared model's defaults before
projection, not a separately parsed input path. The fixture entrypoint imports and
uses the projection's spacing definitions; its caller supplies requested page
inches from PRESS_PRIMITIVES point values divided by 72. Test actual use, not just
an unused asset hash. Use two equal-character narrow/wide bodies and assert
different measured heights; normal fits, overflow returns no
PDF. Missing image and nonexistent font warn/error loudly; a PDF accompanied by
font warning is rejected. An approved alternate-binding fixture maps members,
enabled, location and banner (array, boolean, nullable value and media object) to
a module that handles those values; inert media triggers no resolution. Invalid
engine/version, unmapped host path, @preview import, duplicate/spoofed metadata
and page overrides fail or demonstrate the
explicit measurement limit without widening its claimed scope. Exercise image
corruption and parser timeout via trusted probe controls, not only mocked flags.

Actual inspector fixtures create differing media/crop boxes, rotation, multiple
pages and malformed/encrypted/oversized bytes **inside the boundary**. Assert
observed geometry/error reports and that no host PDF parser is invoked. Repeat
cold normal/wrap runs compare geometry, decisions, normalized extracted text and
raster dimensions using contained diagnostic tools if needed; timestamp metadata
and output hashes are recorded separately. Raw PDF byte identity is not a gate.
No synthetic fixture certifies the operator's actual artwork or PDF/X fidelity.

Preflight runs in each deployment/test environment and after changes to image,
daemon/kernel, runtime profile or mount/security policy. Cache only for that live
verified runtime; inspect effective job settings again per job. Failure/unavailable
provisioning is a failed prerequisite, never a green integration skip. Tests may
set a longer explicit timeout than the current 30-second Vitest integration
baseline for wall/stress cases; do not globally weaken unrelated test timeouts.
Commands at implementation: shared/API typecheck, shared tests, API test:unit and
API test:integration using their real package scripts. Shared has no build script.

## Simplification, risks and stop conditions

- Reuse admission/prepareTemplateContent/report/error/PDF-inspection owners; keep one
  runtime reused later by programmatic orchestration. No generic job queue,
  container platform, second package schema or duplicated PDF parser.
- Keep experiment code/evidence isolated rather than promoting its inherited-env,
  process-group/RSS harness to a production safety boundary. No CSS cleanup here.
- Highest risk is production enforcement/provisioning, not the Typst hook. Stop
  before package execution if the chosen local config ID or repository digest
  cannot be verified, local daemon staging/nonroot input access is unavailable,
  or cgroup enforcement, independent wall/process cleanup or least-privilege
  mounts cannot be proven. Missing RepoDigests alone does not block local-ID
  build/integration proof. No registry push, local Bun/CLI fallback or silent
  global config changes; deployment publication needs separate operator action.
- Containment does not defend a compromised host kernel/Docker administrator or
  malicious trusted controller. Daemon access is privileged infrastructure; the
  operator must approve the deployment account/socket arrangement.
- Wrapper measure does not certify arbitrary source fidelity. Unknown/required
  observations fail closed. Deep glyph/resource-byte identity and commercial
  PDF/X remain parked under the epic's named backlog items.
- Real package installation/activation needs operator approval separate from
  test-fixture approval. This feature may complete with the verified internal
  lane without activating an authoring-project package or changing public products.
- Revisit the cold-WASM choice only with measured startup/budget failure or a
  concrete engine-version requirement; changing engine/image invalidates proof.

## Foundation references

- `docs/typesetting-toolchain-landscape.md`
- `docs/scribus-bridge-and-finisher.md`
- `scripts/experiments/press-templates/typst/EVIDENCE.md`
- `scripts/experiments/press-templates/typst/README.md`
- `.agents/skills/typst-ts-v0-7/SKILL.md`
- `apps/api/src/services/browser-pdf.ts`
- `apps/api/src/services/press-template-registry.ts`
- `packages/shared/src/press.ts`

## Implementation notes — corrective pass

The review-closure pass is complete. The worker now bundles the artifact owner's `template-pdf-inspection.ts` with Bun's self-contained dependency closure (pdf-lib plus the required shared schema/error code) as `template-pdf-inspection.bundle.js`; the API never parses worker PDF bytes. PDF inspection runs inside the protected worker after fit/diagnostics, with parser-entry caps of 16 MiB/100 pages and the one-page profile check applied afterward. Observed page geometry is retained before page-count, rotation, media/crop origin/size mismatch rejection. Real protected-probe fixtures cover normal geometry, differing boxes, rotation, multiple pages, malformed/encrypted-like input, and oversized input.

The preflight probe now enters through the production supervisor entrypoint and records discriminating kernel observations: effective cgroup CPU/memory/swap/pids, CPU throttling, aggregate memory events, pids fanout, supervisor PID/namespace membership, refusal to a real provisioned host listener, no-new-privileges, seccomp/capabilities, immutable input/root, tmpfs sizes plus bounded `/tmp` and `/output` exhaustion, and host-secret absence. Per-job Docker inspection validates the effective identity, namespace/network/rootfs, cgroup, tmpfs, lifecycle, logging, capability and privilege settings before start. Supervisor finalization terminates/reaps descendants first, opens output files once with `O_NOFOLLOW` and `fstat`, bounds descriptor reads, and keeps the wall deadline over finalization/transfer. Terminal timeout and cgroup memory/pids reasons are authoritative and survive best-effort artifact transfer.

Controller reservation is synchronous before staging, ownership is attempt-local, close waits for in-flight cleanup, and cleanup uncertainty becomes persistent fail-closed quarantine with durable journal retention and explicit reconciliation. Wire parsing is incremental: the four-byte header length and declared PDF length are bounded before allocation/acceptance, and trailing bytes are rejected. Resource reports contain only stable platform-owned reason codes and admitted inventory paths; package panic text, URLs and private paths cannot cross the report boundary.

## Review record

- **Weight:** standard; one independent cross-model Astra pass on 2026-09-07 returned **Request changes**.
- **Adjudication:** all 8 findings (B1-B5, I6-I8) were receiver-confirmed against this feature specification.
- **B1:** bundled and invoked the artifact-owner inspector inside `workers/template-render/src/typst-worker.ts`; adapter consumes observed protected geometry. Positive and adversarial boundary tests live in `apps/api/tests/integration/typst-template-render.test.ts`.
- **B2:** trusted probes run through `supervisor.py` using the production image entrypoint; discriminating network/namespace/tmpfs checks and effective per-job Docker settings are enforced in `template-runtime.ts` and `probe-worker.py`; concurrent/close lifecycle coverage is in `apps/api/tests/integration/template-runtime.test.ts`.
- **B3:** synchronous reservation and attempt-local cleanup ownership in `template-runtime.ts`; integration test asserts deterministic second-call `ADAPTER_UNAVAILABLE` and close coordination.
- **B4:** persistent quarantine/journal state, cleanup evidence preservation, and retrying close/reconciliation in `template-runtime.ts`.
- **B5:** supervisor descendant termination, no-follow descriptor reads, regular-file checks and bounded finalization transfer in `supervisor.py`.
- **I6:** supervisor terminal-reason authority maps wall expiry and real cgroup memory/pids events to stable reasons; worker failure evidence no longer receives an engine version as a reason argument.
- **I7:** incremental controller frame parser rejects oversized headers, oversized declared PDF lengths and trailing bytes before accumulation.
- **I8:** Typst diagnostics are classified internally but report stable resource codes and only admitted asset paths.

## Final proof and verification

Final local image config ID: `sha256:c197801f2182b00c33cbe81c991cbbbef42daa54a12b12fa92e62ebb37482594`; base `python:3.12-slim-bookworm@sha256:782412e85d0f0984994c290652577d4018aff08145c85b262bb63dc0c7522254`; worker lock SHA-256 `3cd36af9ab4c00a08bcee3405fa4d152023ad2389f44ded7b5bacb1f62bdceaf`. No image was pushed.

The broadened production-boundary receipt passed **22/22** checks, including `production-supervisor-entrypoint`, cgroup2 CPU/memory/swap/pids, CPU throttle, aggregate memory enforcement, pids enforcement, private PID/IPC namespace membership, refusal to a real host listener, seccomp/no-new-privileges/cap-drop, read-only input/root and bounded tmpfs size/exhaustion. The final focused Typst/runtime integration run passed **2 files / 9 tests**; the full API integration suite passed **18 files / 87 tests**; the full API unit suite passed **135 files / 2,113 tests**; API typecheck and shared typecheck passed. The first corrective commit is `c5810898`; this review-close record is the second commit.

CSS/browser behavior, public routes, production package activation, glyph/resource-byte observations, PDF/X, IDML and programmatic transport remain unchanged and out of scope.
