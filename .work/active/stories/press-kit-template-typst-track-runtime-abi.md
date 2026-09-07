---
id: press-kit-template-typst-track-runtime-abi
kind: story
stage: implementing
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

- [ ] Host preflight rejects unsupported source.engineVersion; worker queries
  actual sys.version from trusted source before package import. JS 0.7.0 and
  embedded Typst 0.14.2 remain separate provenance fields.
- [ ] Worker maps only copied admitted bytes; no package downloads, system fonts,
  host path resolution or arbitrary user JS. Licensed TTF/OTF bytes are explicitly
  loaded with assets:false; denied/unknown rights fail closed.
- [ ] Controlled wrapper measures the actual returned content under requested
  page dimensions, derives fit from measured bounds, validates one runtime record
  and never reads author-cached capacity/fit claims.
- [ ] Real normal, equal-character narrow/wide and overflow source fixtures prove
  typesetting and bounded-fit behavior. Missing-font warning rejects even when
  PDF bytes exist; missing image fails loudly.
- [ ] Invalid hook, duplicate metadata, source page overrides, host-path and
  @preview attempts test failures/declared limits rather than infer safety from
  the probe's self-limiting infinite loop.
- [ ] Report scope explicitly means wrapper-returned normal flow, not hidden/
  out-of-flow ink fidelity or actual glyph-font usage. Image placement remains
  not-observed; CSS 2C image capture is not ported. Required stronger claims fail
  closed; template labels are not cryptographic attestations.

## State

Design only; no fixtures, source or tests were implemented/run. The parent owns
full interfaces and integrated review. Close this child directly on verified
implementation, never advance it to an independent review stage.
