# Recorded Typst evidence

Recorded by `bun run probe --repeats=2` on 2026-09-06. The generated receipt is ignored at:

`scripts/experiments/press-templates/typst/results/2026-09-06T22-13-51-507Z/receipt.json`

The receipt contains 24 actual engine results (6 cases x 2 engines x 2 repeats), per-case generated-input paths and SHA-256 hashes, diagnostics, fit observations, output hashes, timing, RSS samples, fetch attempts, commands, and repeat comparisons.

## Tool and input identity

- CLI: `typst 0.15.0 (3ae52774)`.
- Bun/WASM query: embedded Typst `0.14.2`.
- JS/WASM wrapper, compiler, and renderer: `0.7.0` each.
- `bun.lock` SHA-256: `8e4a676443f997c05d94e8628122d8e8e8b58aadba4672d44402cf4a91767578`.
- `src/cases.ts` SHA-256: `5031222443c02057226260ab4b228e5373241b9d8b891b4b1c5e2c60c857f2d0`.
- `fixtures/press.typ`: `c51ca2c019b067346c17fceafdba5bf6a14a014d9ecc96c614ff0ff068d91616`.
- `fixtures/content.json`: `190b7181d1e1db8258c075102a1ce4e1dfafbfea749a1d72f1e59b1aced7376b`.
- `fixtures/hero.svg`: `418d967c5e6c948e48dd02d99a2f163f1f50fd4dfa55b4de313c00d77e767cc2`.
- Liberation Sans regular: `bade59d822652f76e6941aa87b40a87c13d1cc70db98ededb5011127efafd1d3`.
- Liberation Sans bold: `1b5f2da6f4cadce4c05b9ecebe3a6fcd374eb95ae443605e799f4c3287978939`.
- Copied installed font copyright: `f32df582a2aab128c07b2f7e36e7b928dc5f6bd82657b905c04f91459f9e5cf9`.
- Local WASM bytes: `1fc968438a672366dfec39c96c842c26ed29caff4eb1bcaab19a6c60867de5fd`.

The receipt also hashes the exact generated `content.json` bytes consumed by both engines:

- normal: `190b7181d1e1db8258c075102a1ce4e1dfafbfea749a1d72f1e59b1aced7376b`
- wrap-narrow: `c9839e0e40e3f1afcee765d7f1fc9a473c802aee7a67fa18fe6d4151fa150c4d`
- wrap-wide: `374742cbad45e60056d03df0aaceed7ecbb49d0b340eabe31572feb99d02207e`
- overflow: `e7dbcb3a06f18ae83ef118519e6118929abdbfbaa3fe731d7fc6a9d73ddf1991`
- missing-font: `ab64c58c7a5256f561aa5fa5e6eacbe3f6c019262bbb201eaa7ce9af3ada116b`
- missing-image: `6bb87b0a83f626b19f1855c597ddb34a59025d34e94a2f3e70d49ba341a91a34`

`src/cases.ts` derives its ordinary base content from `fixtures/content.json`; the per-case files are the actual mapped/input files, not a hash of an unused pretty/static fixture.

## Measured cases

Both engines used the same generated case content and performed an unstrict measurement/PDF invocation followed by a strict invocation. The strict overflow invocation rejected output; no strict success PDF was emitted.

| Case | CLI observed | Bun/WASM observed | Result |
| --- | --- | --- | --- |
| normal | 320.8890625pt, fit | 320.8890625pt, fit | fit |
| wrap-narrow | 335.60693359375pt, fit | 335.60693359375pt, fit | fit |
| wrap-wide | 438.63203125pt, fit | 438.63203125pt, fit | fit |
| overflow | 2145.905078124996pt, over 720pt | 2145.905078124996pt, over 720pt | overflow; no strict PDF |
| missing-font | warning; PDF bytes emitted | warning; PDF bytes emitted | diagnostic, never treated as fit |
| missing-image | typed file/image diagnostic; no PDF | typed access/file diagnostic; no PDF | diagnostic |

The narrow and wide wrap bodies are exactly 600 characters but produce materially different measured heights. No character-capacity oracle is used. The diagnostic marker is placed in the footer outside the measured 720pt content region, so it does not add unbudgeted flow height. The missing-font case deliberately preserves the PDF-emitted warning so output bytes cannot mask a resource failure. Negative CLI results require a valid Typst version and a relevant typed compiler resource diagnostic; spawn, invocation, crash, and invalid-version failures are `failed`.

Normal, wrap-narrow, and wrap-wide repeated runs were stable within each engine for raw PDF bytes, normalized extracted text, and raster PNG hashes. CLI repeats were cold processes; Bun/WASM repeats were cold then warm requests in one worker. Raw CLI and WASM PDF hashes differ and are not treated as a cross-version reproducibility failure. The normal PDFs are one Letter page (`612 x 792 pt`) and `pdftotext` contains the measured marker. Poppler 25.03.0 emits a non-fatal `Suspects object is wrong type (boolean)` stderr warning while still reporting page dimensions; the warning remains in receipts.

Observed execution timings were 9.46–39.77ms per CLI case run and 5.39–165.94ms per Bun/WASM case run. CLI RSS samples ranged from 24,047,616 to 24,137,728 bytes in this run. Bun/WASM samples ranged from 302,759,936 to 330,362,880 bytes. These are sampled observations, not guaranteed peaks or production benchmarks.

## Cancellation and owned-process lifecycle

The actual pinned WASM stress child queried embedded engine `0.14.2`, emitted `READY` at 199ms, emitted `COMPILE_START` at 324ms, emitted `COMPILE_COMPLETE` at 345ms, and closed/reaped at 362ms with exit code 0. It observed five pre-compile heartbeats and zero during compile. The dynamic infinite-loop fixture self-limited with `loop seems to be infinite`; neither deadline fired.

The parent now has distinct bounds: a 300ms compile deadline beginning at `COMPILE_START`, and a 10-second lifecycle deadline beginning at process spawn and remaining active through initialization, `READY`, compile completion, `DONE`, and process close. All timers clear on close. Deadline diagnostics identify `compile` versus `lifecycle`; TERM-resistant children receive owned-process-group TERM, bounded escalation to KILL, and awaited reap. Reported termination timing is the observed close/reap time, separate from termination-start time. This is process-boundary evidence, not safe cancellation of an in-process Promise.

## Host visual-check paths

New receipt rasters are available for host comparison:

- CLI: `results/2026-09-06T22-13-51-507Z/cli/normal/repeat-1/render.png`
- Bun/WASM: `results/2026-09-06T22-13-51-507Z/bun-wasm/normal/repeat-1/render.png`

No fresh visual review is claimed for this repair pass. The template was not intentionally changed; the prior final visual-review rasters remain at `results/2026-09-06T21-34-52-397Z/cli/normal/repeat-1/render.png` and `results/2026-09-06T21-34-52-397Z/bun-wasm/normal/repeat-1/render.png` for host comparison.

## Boundary and limitations

- Fetch tripwire attempts were empty for selected WASM initialization and all fixture requests. This observes the selected source only; it is not a public JavaScript sandbox and package installation is not claimed network-free.
- The cancellation observation records actual compiler behavior and surrounding process-boundary timing; short self-limited work with no during-compile heartbeat is not proof of sustained starvation or in-process Promise cancellation safety.
- Synthetic layout proves mechanics only. It does not certify campaign copy, print/PDF-X conformance, production admission, arbitrary package safety, or the separate IDML/native Scribus workflow.
- The CLI is Typst 0.15.0 while the pinned WASM package embeds Typst 0.14.2; cross-version differences are observations, not Bun-only effects.

## Small primitive candidates

Only these bounded observations are worth carrying forward: physical point units and fixed page/margin geometry; explicit font-file identity, weight, license and fallback/error policy; local asset identity; and a render report shape that separates observed dimensions, diagnostics/status, output hashes, and engine/version provenance. A universal renderer, registry, capacity oracle, worker platform, or production API adapter is not supported by this checkpoint.
