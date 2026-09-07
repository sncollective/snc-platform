---
name: typst-ts-v0-7
description: >
  Verified reference for @myriaddreamin/typst.ts 0.7.0,
  typst-ts-web-compiler, createTypstCompiler, loadFonts, mapShadow,
  runWithWorld and Typst CLI experiment work. Covers local WASM/font loading,
  diagnostics, fit queries and measured limitations; not a production adapter.
user-invocable: false
---

# Typst.ts 0.7.0 — measured Platform reference

## Version boundary

The tested JS wrapper/compiler/renderer packages are pinned to 0.7.0. Their
embedded Typst reports **0.14.2**; the installed CLI reports **0.15.0**.
Do not conflate package version, embedded engine version and CLI version.
The stable package, not the 0.8 release candidate, is the measured baseline.

Durable code/receipts summary:
`scripts/experiments/press-templates/typst/README.md` and
`scripts/experiments/press-templates/typst/EVIDENCE.md`.

## Verified compiler entry

```ts
import { createTypstCompiler } from "@myriaddreamin/typst.ts/compiler";
import { loadFonts } from "@myriaddreamin/typst.ts";

const compiler = createTypstCompiler();
await compiler.init({
  getModule: () => localWasmBytes,
  beforeBuild: [loadFonts([localFontBytes], { assets: false })],
});
compiler.addSource("/main.typ", source);
compiler.mapShadow("/content.json", contentBytes);

const observed = await compiler.runWithWorld(
  { mainFilePath: "/main.typ", inputs: { strict: "false" } },
  async (world) => {
    const diagnostics = await world.compile({ diagnostics: "full" });
    if (diagnostics.hasError) return { diagnostics };
    const fit = await world.query({ selector: "<probe-fit>", field: "value" });
    const pdf = await world.pdf({ diagnostics: "full" });
    return { diagnostics, fit, pdf: pdf.result };
  },
);
```

`localWasmBytes` and font/content bytes are Uint8Array-compatible values
loaded from explicit local files; the example does not fetch remote assets.
The fixture defines the metadata label. In Typst code context, attach labels
through markup, e.g. `[#metadata(value) <probe-fit>]`, not directly after a
code-mode function call.

- `assets: false` is important: default font loading can fetch CDN assets.
- `world.query` already returns parsed JSON. Published 0.7.0 convenience
  `compiler.query` performs another JSON parse; use the verified world API.
- `runWithWorld` frees its world after the callback returns, but the published
  wrapper does not use a finally around arbitrary callback exceptions. Keep
  failure handling explicit and do not infer leak-free long-lived operation.
- Pass `inputs` explicitly for each request; omitted inputs may preserve prior
  values. Reset/re-map shadow assets when changing fixture inputs.
- Diagnostics can accompany output bytes. A missing-font warning plus PDF is
  not a valid typography/fit success. Inspect errors, warnings and actual output.

## Fit and reproducibility

The local fixture measures typeset content with `measure`, emits metadata,
and rejects strict output above the fixed available region. The diagnostic
marker is in the footer margin, not appended as unbudgeted content.
Equal-length narrow/wide text produces different measured heights.

CLI measurement currently exports an unstrict PDF to inspect its marker, then
strictly compiles the same input. This is two actual invocations, not a claim
of a cheap no-layout fit oracle. A future query-based adapter may avoid PDF
serialization, never layout.

CLI supports explicit root/font directory, ignored system/embedded fonts,
package-cache path and creation timestamp. Package-cache isolation does not
block network access by itself. Raw byte hashes are observations; use extracted
text/geometry/raster comparisons to distinguish metadata changes from layout.

## Execution boundary

A Promise-returning API is not proof of nonblocking or cooperatively cancellable
WASM. The tested actual loop self-limited with `loop seems to be infinite`
before the parent process deadline. That does not prove safety for arbitrary
computations. Use bounded process experiments, verify receipts and terminate
owned children; do not load untrusted packages into the API process on the
strength of this probe.

The fetch tripwire observed no fetches for selected inputs. It is not a public
JavaScript sandbox. RSS readings are samples, not guaranteed peaks or production
budgets. No browser/UI dependency or general renderer contract was added to
production by this experiment.

## Sources

- Published 0.7.0 package types/source, inspected alongside the runtime probe.
- https://github.com/Myriad-Dreamin/typst.ts — upstream documentation/source.
- `typst compile --help` and the experiment's actual compiler/query outputs.

Revalidate when package/engine versions, fonts, platform, initialization
options, source inputs or execution boundary change.
