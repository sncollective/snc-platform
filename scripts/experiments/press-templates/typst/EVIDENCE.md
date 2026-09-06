# Recorded Typst evidence

Recorded by `bun run probe --repeats=2` on 2026-09-06. The generated receipt
is ignored at:

`scripts/experiments/press-templates/typst/results/2026-09-06T21-34-52-397Z/receipt.json`

The receipt is the detailed per-run record: diagnostics, observed fit, output
hashes, timing, RSS samples, fetch attempts, commands, and repeat comparisons.

## Tool and input identity

- CLI: `typst 0.15.0 (3ae52774)`.
- Bun/WASM query: embedded Typst `0.14.2`.
- JS/WASM wrapper, compiler, and renderer: `0.7.0` each.
- `bun.lock` SHA-256: `8e4a676443f997c05d94e8628122d8e8e8b58aadba4672d44402cf4a91767578`.
- `fixtures/press.typ`: `c51ca2c019b067346c17fceafdba5bf6a14a014d9ecc96c614ff0ff068d91616`.
- `fixtures/content.json`: `190b7181d1e1db8258c075102a1ce4e1dfafbfea749a1d72f1e59b1aced7376b`.
- `fixtures/hero.svg`: `418d967c5e6c948e48dd02d99a2f163f1f50fd4dfa55b4de313c00d77e767cc2`.
- Liberation Sans regular: `bade59d822652f76e6941aa87b40a87c13d1cc70db98ededb5011127efafd1d3`.
- Liberation Sans bold: `1b5f2da6f4cadce4c05b9ecebe3a6fcd374eb95ae443605e799f4c3287978939`.
- Copied installed font copyright: `f32df582a2aab128c07b2f7e36e7b928dc5f6bd82657b905c04f91459f9e5cf9`.
- Local WASM bytes: `1fc968438a672366dfec39c96c842c26ed29caff4eb1bcaab19a6c60867de5fd`.

## Measured cases

Both engines used the same synthetic case content and performed an unstrict
measurement/PDF invocation followed by a strict invocation. The strict
overflow invocation rejected output; no strict success PDF was emitted.

| Case | CLI observed | Bun/WASM observed | Result |
| --- | --- | --- | --- |
| normal | 320.8890625pt, fit | 320.8890625pt, fit | fit |
| wrap-narrow | 335.60693359375pt, fit | 335.60693359375pt, fit | fit |
| wrap-wide | 438.63203125pt, fit | 438.63203125pt, fit | fit |
| overflow | 2145.905078124996pt, over 720pt | 2145.905078124996pt, over 720pt | diagnostic overflow; no strict PDF |
| missing-font | warning; PDF bytes emitted | warning; PDF bytes emitted | diagnostic, never treated as fit |
| missing-image | file diagnostic; no PDF | access/file diagnostic; no PDF | diagnostic |

The narrow and wide wrap bodies are exactly 600 characters but produce
materially different measured heights. No character-capacity oracle is used.
The missing-font case deliberately preserves the PDF-emitted warning so output
bytes cannot mask a resource failure.

Normal, wrap-narrow, and wrap-wide repeated runs were stable within each engine
for raw PDF bytes, normalized extracted text, and raster PNG hashes. CLI repeats
were cold processes; Bun/WASM repeats were cold then warm requests in one
worker. Raw CLI and WASM PDF hashes differ and are not treated as a
cross-version reproducibility failure. Tests require stable extracted text
and raster layout, not raw PDF byte equality; short repeated runs do not
establish byte stability across different wall-clock timestamps.

The normal PDFs are one Letter page (`612 x 792 pt`) and `pdftotext` contains
the measured marker. Poppler 25.03.0 emits a non-fatal `Suspects object is
wrong type (boolean)` stderr warning while still reporting page dimensions;
the warning is retained in receipts rather than hidden.

## Host visual-check paths

These generated files are intentionally ignored. A host-side bounded visual
check can open either normal raster:

- CLI: `results/2026-09-06T21-34-52-397Z/cli/normal/repeat-1/render.png`
- Bun/WASM: `results/2026-09-06T21-34-52-397Z/bun-wasm/normal/repeat-1/render.png`

Their PDF sources are adjacent `output.pdf` files. The final normal rasters
are decoded-pixel identical across these two engine versions. A vision-capable
reviewer checked the normal image: headline, body and hero are contained and
visible; the diagnostic marker is within the footer margin. This is a bounded
fixture check, not product visual approval or general cross-version fidelity.
The footer is outside the measured content region, so diagnostics cannot add
unbudgeted flow height to an otherwise fitting fixture.

## Boundary and limitations

- Fetch tripwire attempts were empty for selected WASM initialization and all
  fixture requests. This observes the selected source only; it is not a public
  JavaScript sandbox and package installation is not claimed network-free.
- The actual WASM cancellation child queried embedded engine `0.14.2`, emitted
  `READY` at 204ms (child post-init 194.33ms), then emitted `COMPILE_START` at
  329ms and `COMPILE_COMPLETE` at 352ms with exit code 0. It observed five
  pre-compile heartbeats and zero during compile: this pinned engine self-limited
  the dynamic infinite-loop fixture (`loop seems to be infinite`) before the
  external 300ms deadline, so no kill was forced. The parent still arms that
  deadline at `COMPILE_START`, drains stdout/stderr, and records termination
  separately when a future run reaches it. The short observed interval and
  zero during-compile heartbeats are not proof of sustained starvation or
  in-process Promise cancellation safety; this records actual compiler behavior
  and the surrounding process boundary.
- Bun/WASM RSS samples were observed through `/proc` (303,087,616–329,646,080
  bytes in the recorded run). One CLI run yielded a 24,080,384-byte sample;
  the other eleven record `null`. These are sampled observations, not guaranteed
  peaks or comparable production benchmarks.
- Synthetic layout proves mechanics only. It does not certify campaign copy,
  print/PDF-X conformance, production admission, arbitrary package safety,
  or the separate IDML/native Scribus workflow.

## Small primitive candidates

Only these bounded observations are worth carrying forward: physical point
units and fixed page/margin geometry; explicit font-file identity, weight,
license and fallback/error policy; local asset identity; and a render report
shape that separates observed dimensions, diagnostics/status, output hashes,
and engine/version provenance. A universal renderer, registry, capacity
oracle, worker platform, or production API adapter is not supported by this
checkpoint.
