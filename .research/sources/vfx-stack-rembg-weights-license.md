---
kind: source
fetched: 2026-12-11T00:58:54Z
version: "rembg, BiRefNet, U-2-Net, and DIS/IS-Net repository license summaries (retrieved via search 2026-12-11)"
source_url: https://github.com/danielgatis/rembg
status: active
---

# Python `rembg` and Underlying Cutout Model Weights (`BiRefNet`, `U-2-Net`, `IS-Net`)

Retrieval note: Batch search grounding retrieved on 2026-12-11 UTC across `github.com/danielgatis/rembg`, `github.com/ZhengPeng7/BiRefNet`, `huggingface.co` BiRefNet cards, `github.com/xuebinqin/U-2-Net`, and `github.com/xuebinqin/DIS`.

<span id="s1"></span>
> [Search-retrieved summary — `danielgatis/rembg` (`github.com/danielgatis/rembg`)]: The Python background-removal wrapper, CLI, and server package `danielgatis/rembg` is licensed under the permissive MIT License, permitting commercial use, modification, and redistribution with copyright/license notice preservation. However, `rembg` loads third-party model weights whose individual licenses can differ from the wrapper's MIT terms and must be audited per model.

Scope: Establishes that `rembg`'s MIT license governs only the Python wrapper/CLI/server code, not every selectable checkpoint weight file.

<span id="s2"></span>
> [Search-retrieved summary — `ZhengPeng7/BiRefNet` & `xuebinqin/U-2-Net` (`github.com`, `huggingface.co`)]: The `ZhengPeng7/BiRefNet` repository and author clarifications (including GitHub Issue #316) release both BiRefNet source code and pretrained checkpoints (`birefnet-general`, `birefnet-general-lite`) under the MIT License. Separately, `xuebinqin/U-2-Net` (`u2net`) is licensed under Apache License 2.0 (`Apache-2.0`), permitting commercial use and distribution subject to copyright/license retention and modification notices.

Scope: Establishes the stated permissive licenses on BiRefNet code/weights (`MIT`) and U-2-Net (`Apache-2.0`). Does not resolve upstream training-dataset license tensions (tracked separately in `vfx-stack-birefnet-dis5k-debate.md`).

<span id="s3"></span>
> [Search-retrieved summary — `xuebinqin/DIS` / `isnet-general-use` (`github.com/xuebinqin/DIS`)]: In `xuebinqin/DIS`, the Apache-2.0 license in the official repository explicitly covers the source code and evaluation metrics, whereas the DIS5K training dataset is governed by separate Terms of Use restricting dataset usage to non-commercial research and academic purposes, and the pretrained `isnet-general-use` weights are distributed via external links without an explicit attached license file—creating commercial compliance ambiguity unless explicit permission is obtained or a clearly commercially licensed alternative is used.

Scope: Establishes why `isnet-general-use` weights carry commercial-use ambiguity despite Apache-2.0 code licensing in `xuebinqin/DIS`.
