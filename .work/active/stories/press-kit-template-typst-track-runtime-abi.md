---
id: press-kit-template-typst-track-runtime-abi
kind: story
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-typst-track
depends_on: [press-kit-template-typst-track-contained-runtime]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Fixed source hook and actual Typst measurement

## Checkpoint

Implement parent unit 2 in `workers/template-render/src/typst-worker.ts` and
`workers/template-render/src/typst-wrapper.typ`. Consume the artifact owner's
admitted snapshot and ordinary hashed numeric projection asset. Do not create
another package schema, primitive version or containment worker.

Freeze module export `render(data) -> content`, explicit source entrypoint asset,
virtual /package paths, /job/data.json and the platform wrapper/sys.inputs ABI
from the parent design. render(data) receives the bounded binding object prepared
once by the artifact owner's raw-check -> input-root validation/defaults ->
finite-JSON -> projection pipeline, not a fixed title/body schema; that mapping
is only the first fixture. The worker consumes /job/data.json, not raw PressContent,
and rechecks protocol bounds without repeating domain validation/defaulting. Media
references remain inert JSON, not instructions for storage/network resolution.
This checkpoint may execute imported test source only after the real
contained-runtime proof passes.

## Acceptance evidence

- [x] Host preflight rejects unsupported source.engineVersion; worker queries
  actual sys.version from trusted source before package import. JS 0.7.0 and
  embedded Typst 0.14.2 remain separate provenance fields.
- [x] Worker maps only copied admitted bytes; no package downloads, system fonts,
  host path resolution or arbitrary user JS. Licensed TTF/OTF bytes are explicitly
  loaded with assets:false; denied/unknown rights fail closed.
- [x] Controlled wrapper measures the actual returned content under requested
  page dimensions, derives fit from measured bounds, validates one runtime record
  and never reads author-cached capacity/fit claims.
- [x] Real normal, equal-character narrow/wide and overflow source fixtures prove
  typesetting and bounded-fit behavior. Missing-font warning rejects before any
  PDF is returned; missing image fails loudly.
- [x] Invalid hook, duplicate metadata, source page overrides, host-path and
  @preview attempts test failures/declared limits rather than infer safety from
  the probe's self-limiting infinite loop.
- [x] Report scope explicitly means wrapper-returned normal flow, not hidden/
  out-of-flow ink fidelity or actual glyph-font usage. Image placement remains
  not-observed; CSS 2C image capture is not ported. Required stronger claims fail
  closed; template labels are not cryptographic attestations.

## Implementation notes

Implemented the fixed Typst worker ABI and trusted wrapper. The worker validates
protocol bounds and descriptor/version/output contracts, retains the server job
identity on early validation failures, maps only the immutable admitted snapshot,
loads approved TTF/OTF fonts with `assets:false`, denies fetches, probes
`sys.version` before package source mapping, and reports bounded diagnostics.
The wrapper owns the single `render(data.bindings)` call and emits one measured
normal-flow metadata record; fit is computed from its measured bounds.

The ABI unit suite covers source ordering, virtual mapping, denied fetches,
font policy and wrapper shape. Real container integration covers normal render,
equal-character width-dependent measurement, overflow rejection, missing image
and font failures, host-path and `@preview` attempts, invalid hooks, duplicate
metadata and page overrides. The full API unit/integration suites and API
typecheck pass.

The final rebuilt worker image is local config ID
`sha256:23618b398ebad08ddea7349e250c539800ec3d3dee195113eaa239f719997159`.
The same image passed the trusted preflight (21/21 checks) on Docker 29.7.1,
including cgroup CPU/memory/swap/pids enforcement, private namespaces, network
none, read-only staging, nonroot identity and bounded tmpfs. No image was
pushed. Any future worker/image byte change requires a new preflight receipt.

- Execution capability: inline implementation; the child checkpoint has one cohesive worker/wrapper owner and its contained integration proof.
- Review weight: standard default; child checkpoints close directly without an independent review stage.
- Files changed: `workers/template-render/src/typst-worker.ts`, `workers/template-render/src/typst-wrapper.typ`, runtime staging/protocol/build integration, and ABI unit/integration tests.
- Tests added: worker ABI shape tests and real-container normal, width-sensitive measurement, overflow, rights/resource, virtual-path and wrapper-contract tests.
- Simplification: one fixed wrapper/worker ABI reuses the existing admitted snapshot, protocol schemas and containment supervisor; no second package schema or fallback engine was added.
- Discrepancies from design: protected PDF inspection and PressContent/report integration remain owned by the dependent render-proof checkpoint; this checkpoint returns layout/PDF bytes only after measured fit.
- Adjacent issues parked: none.
