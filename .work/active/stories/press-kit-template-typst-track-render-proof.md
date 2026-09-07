---
id: press-kit-template-typst-track-render-proof
kind: story
stage: implementing
tags: [press, templates, media-pipeline]
parent: press-kit-template-typst-track
depends_on: [press-kit-template-typst-track-runtime-abi]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Internal render/report and protected PDF integration proof

## Checkpoint

Implement parent unit 3 in `apps/api/src/services/typst-template-render.ts` and
its API service/integration tests. Connect real admission, the artifact owner's
prepareTemplateContent pipeline, the proven runtime and its inspector bundled inside
that runtime. Return the existing portable Result/report vocabulary. No new
public endpoint, picker or production package registration.

## Acceptance evidence

- [ ] Union descriptor/caller requirements before execution; reject unavailable
  observations, unsupported mode/variant/engine and invalid content/page inputs.
  Caller-requested geometry is mandatory and never inferred from emitted PDF.
- [ ] inputJson:Uint8Array holds raw PressContent-root bytes, no binding envelope.
  Call prepareTemplateContent(mapping, inputJson, [PRESS_CONTENT_INPUT_MODEL])
  once: raw forbidden-key/depth/node checks precede Zod stripping/defaults, then
  bounded finite model, RFC6901 projection and canonical mapped hash. No adapter
  pre-parse or duplicate binder. Test unknown raw subtrees rejected before runtime,
  omitted-vs-explicit defaults projecting equally but retaining distinct raw hashes.
- [ ] Accept approved 1–32 bindings, including alternate keys/root and scalar/null/
  array/object values, within shared raw/model/mapped and final worker JSON 1 MiB
  caps. title/body is a fixture, not an allowlist. Unregistered schemaId gives
  ADAPTER_UNAVAILABLE; malformed descriptor/request gives INVALID_PACKAGE/
  INPUT_INVALID; known unavailable observations give UNSUPPORTED_REQUIREMENT.
  Media references stay inert JSON with no resolution or implied rendering.
- [ ] Approved test packages use hashed numeric Typst projection, licensed fonts
  and local PNG. Normal/equal-wrap/overflow and alternate-binding fixtures use
  actual admission/compiler; missing font/file errors and partial reports preserve
  honest evidence. Runtime proof can use a local image config ID without a push.
- [ ] Layout-only runs actual compile/query and returns no PDF; observed overflow
  rejects with fit:false. Existing CSS selection/truncation and routes stay intact.
- [ ] Actual PDF inspector runs inside the same cgroup/supervisor boundary, not
  in API. Test media/crop boxes, origins, rotation, page count, malformed/encrypted/
  oversized output and inspection interruption with real bytes.
- [ ] Report binds source/input/mapped/render-input hashes, actual engine/image/
  runtime/wrapper identities and scoped measurements. Glyph fonts/resource bytes
  and unavailable image placement remain not-observed, never empty success lists.
  CSS's 2C image capture is not claimed for Typst; required images rejects before
  execution while real missing-file diagnostics remain observable.
- [ ] Repeated cold runs compare measured geometry/decisions and output shape,
  not raw PDF identity; record metadata separately. Cancellation during compile,
  inspection and transfer returns no artifact and cleans the owned job.
- [ ] Shared/API typecheck, shared tests, API unit/integration suites pass using
  real package scripts. Runtime prerequisites failing is not a green skip.

## State and boundaries

Design only; no tests ran. Operator approval for test fixtures does not activate
a production authoring-project package. Deep font/byte observation, PDF/X, IDML,
programmatic transport and public UI remain outside this checkpoint. Close the
child directly on verification, then review the integrated parent feature.
