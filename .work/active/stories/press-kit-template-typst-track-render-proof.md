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
its API service/integration tests. Connect real admission, bounded PressContent
mapping, the proven runtime and the artifact owner's inspector bundled inside
that runtime. Return the existing portable Result/report vocabulary. No new
public endpoint, picker or production package registration.

## Acceptance evidence

- [ ] Union descriptor/caller requirements before execution; reject unavailable
  observations, unsupported mode/variant/engine and invalid content/page inputs.
  Caller-requested geometry is mandatory and never inferred from emitted PDF.
- [ ] Validated PressContent accepts the approved descriptor's 1–32 bounded
  bindings, including alternate keys and scalar/null/array/object values, within
  1 MiB input/mapped/final JSON limits and producer pointer/prototype rules.
  title/body is a fixture example, not an adapter allowlist. Media references
  stay inert JSON with no storage/network resolution or implied rendering.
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
