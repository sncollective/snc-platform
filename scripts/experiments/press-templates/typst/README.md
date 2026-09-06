# Press-shaped Typst evidence probe

This is an isolated Platform experiment, not a production adapter or generic
renderer. It compiles one synthetic press one-sheet through the local Typst CLI
and the pinned `@myriaddreamin/typst.ts` Bun/WASM wrapper.

## Reproduce

From this directory:

```sh
bun install --frozen-lockfile --ignore-scripts
bun run test
bun run probe --repeats=2
```

The probe writes ignored receipts, PDFs, text inspection, and PNG raster output
under `results/<run-id>/`. It runs the unstrict measurement invocation first,
then the strict invocation with the same case content. Overflow must therefore
be observed before the strict compile rejects output. `--cases=normal,overflow`
can bound a local run while iterating.

The CLI invocation explicitly supplies the fixture root and font directory,
ignores system and embedded fonts, uses a private package-cache directory, and
sets creation time to zero. This package cache is not a network sandbox. The
Bun/WASM worker supplies local WASM/font bytes, maps only selected fixture
files, and records fetch-tripwire attempts; this is not a sandbox claim for
arbitrary JavaScript. The cancellation evidence uses a separate child that
loads those same pinned WASM/font bytes, queries `sys.version`, emits `READY`,
then runs an actual bounded Typst loop after `COMPILE_START`. The parent drains
stdout/stderr, applies a distinct 10-second lifecycle bound from spawn through
close plus a 300ms compile bound from that marker, and reaps the owned process
group with bounded TERM-to-KILL escalation. Heartbeats before/during
compilation, the fired deadline (if any), and self-limiting versus external
termination are recorded; this is not a generic timer stress test or an
in-process Promise-cancellation claim.

## Fixtures and cases

`fixtures/press.typ` is a direct, fixed Letter template with a measured 720pt
content limit. `fixtures/content.json` and `fixtures/hero.svg` are synthetic;
no campaign copy is used. Only Liberation Sans regular/bold are copied into the
package, with the installed copyright text in `fixtures/fonts/LICENSE.txt`.
Cases cover ordinary fit, equal-length narrow/wide text with different measured
wrapping, deliberate overflow, missing font, and missing image. Fit dimensions
are observed from layout metadata/PDF marker text, never inferred from a string
capacity rule.

The package pins all three 0.7.0 JS/WASM packages in its own manifest and
lockfile. The wrapper's embedded Typst is 0.14.2; the local CLI used by the
baseline is 0.15.0. Cross-version differences are reported as observations,
not attributed to Bun alone.

See [`EVIDENCE.md`](EVIDENCE.md) for the committed bounded result summary and
host-comparison PNG paths from the recorded run; no fresh visual review is
claimed for this repair pass.
