---
id: press-template-typst-probe
kind: story
stage: done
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

## Host verification correction

The first implementation's cancellation probe runs only a generic heartbeat
child. That proves the process-kill helper, not the accepted actual WASM
compile/event-loop requirement. Reopened this checkpoint for a real compiler
stress probe and stricter worker-result validation. Those corrections are now
verified. No independent child-story review was added.

## Implementation notes

- Execution capability: `openai-codex/gpt-5.6-luna` xhigh, chosen for the bounded but cross-engine experiment; no nested agents or independent story review.
- Review weight: not applicable; this child checkpoint advances directly to `done` after verification.
- Files changed: isolated `scripts/experiments/press-templates/typst/` package, including pinned `package.json`/`bun.lock`, direct fixture and copied Liberation Sans license/font files, CLI/WASM process harness, cancellation probe, Vitest tests, README, and `EVIDENCE.md`.
- Tests: `bun install --frozen-lockfile --ignore-scripts` (46 installs checked, no changes); `bun run test` (Vitest 4.0.18, 2 files, 9 tests passed, including READY-then-stall lifecycle kill/reap, TERM-resistant initialization failure, worker crash, CLI ENOENT/crash/resource-diagnostic classification, malformed/absent-receipt/missing-output/invalid-field checks, and per-case generated-input hash checks); `bun run probe --repeats=2` (24 actual CLI/WASM results, 0 mismatches).
- Evidence: recorded receipt `results/2026-09-06T22-13-51-507Z/receipt.json`; it records root-relative exact generated `content.json` paths and hashes plus `src/cases.ts` provenance. Normal CLI/Bun raster paths and PDF inspection details are in `EVIDENCE.md`. Normal, narrow-wrap and wide-wrap outputs were byte/text/raster stable within each engine; overflow strict output was absent; missing-font diagnostics remained visible despite emitted PDFs; missing-image diagnostics emitted no PDF. This repair pass claims no fresh visual review; host can compare the prior final raster paths because the template did not intentionally change.
- Cancellation: the actual pinned WASM stress child queried engine `0.14.2`, emitted READY at 199ms, emitted COMPILE_START at 324ms, self-limited the dynamic infinite-loop fixture with COMPILE_COMPLETE at 345ms and close/reap at 362ms with exit code 0, observed 5 pre-compile heartbeats and 0 during compile, and reported stderr. The parent has a distinct 10-second lifecycle deadline from spawn through close and a 300ms compile deadline from COMPILE_START; neither fired. All timers clear on close, TERM-resistant children get bounded TERM-to-KILL escalation and awaited reap, and deadline/timing fields distinguish fired deadline, termination start, and actual close/reap.
- Simplification: kept the harness direct and fixture-local; no registry, generic renderer, production dependency, package admission layer, or universal contract was added.
- Host corrections: diagnostic marker remains outside the measured content
  region; raw PDF hash equality is reported, not a required pass condition
  across timestamps. The repair adds lifecycle and CLI classification
  contracts without changing the template. Nine tests and all 24 actual case
  results passed after these changes. No fresh visual review was performed;
  the host may compare the prior final normal rasters at
  `results/2026-09-06T21-34-52-397Z/`.
- Discrepancies from design: observations are intentionally limited by CLI
  0.15.0 versus WASM 0.14.2. Short self-limited work with no during-compile
  heartbeat is not proof of safe in-process cancellation or sustained
  starvation. Generated per-case content is now the hashed, actually consumed
  input; the source fixture and `src/cases.ts` are separately recorded.
- Adjacent issues parked: none. The separate IDML checkpoint is now done with
  a negative fidelity result; the parent feature is at integrated review.
