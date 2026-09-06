---
id: press-template-typst-probe
kind: story
stage: implementing
tags: [press, templates, media-pipeline]
parent: press-kit-template-artifact-experiments
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-06
updated: 2026-09-06
---

# Press-shaped Typst CLI/Bun-WASM evidence

## Checkpoint

Implement the experiment package described in the parent feature's Platform
experiment design under `scripts/experiments/press-templates/typst/`. This is
an evidence harness, not the production Typst adapter or primitive compiler.
Use a synthetic press one-sheet, explicit licensed fonts/asset, and pinned
0.7.0 JS/WASM packages. Native Scribus and games-side work are independent.

Temporary API grounding in /tmp/snc-typst-api.HNTe7j verified local font/WASM
initialization, source/shadow mapping, and world compile/query/PDF under Bun.
A real measured fixed-page fixture compiled in both engines with no WASM fetch
attempts; this is setup evidence only. WASM reports Typst0.14.2; CLI is0.15.0.
Do not call them identical engine versions. Inspect published types/source
rather than guessing convenience APIs.

## Acceptance

- Reproducible commands produce per-engine observed diagnostics, fit dimensions,
  hashes, runtime/font/asset provenance and bounded timing/resource evidence.
- Normal, equal-length differently-wrapping, overflow and missing-resource
  fixtures exercise real layout. Strict overflow does not publish a success PDF;
  font fallback warnings are not ignored merely because output exists.
- Repeated outputs are stable within the recorded engine/configuration, or
  differences are reported with evidence. Cross-version observations are labeled.
- Actual cancellation/event-loop behavior is measured in an isolated worker;
  malformed worker output and process failures are not accepted as successes.
- PDF dimensions/text and representative rendered fixture images are inspected.
  Tests protect harness contracts without replacing engine runs with mocks.
- Production package manifests, API/web code, game repositories and global tool
  configuration remain unchanged. Generated outputs/dependencies are ignored;
  the experiment package lock, source fixtures/licenses and bounded evidence
  summary are committed.

## Lifecycle

A verified child checkpoint advances directly to done. It receives no separate
implementation review; the parent feature owns integrated review. Record exact
commands/outcomes and limitations here. Parent completion still requires the
independent IDML evidence; do not advance it on this checkpoint alone.
