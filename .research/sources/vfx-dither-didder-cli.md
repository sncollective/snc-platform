---
kind: source
fetched: 2026-12-11T01:00:56Z
version: didder 1.3.0 (Google Search grounding batch retrieval 2026-12-11)
source_url: https://github.com/makeworld-the-better-one/didder/blob/main/MANPAGE.md
status: active
---

# didder CLI Manual (`makeworld-the-better-one/didder`) — Commands, Algorithms, Parallelism, and Upscaling

Retrieval note: Synthesized from Google Search grounding on 2026-12-11 against `github.com/makeworld-the-better-one/didder` (`MANPAGE.md`) and corroborated by local CLI help output (`~/.local/bin/didder --help`, version `1.3.0`).

<span id="s1"></span>
> [Search-retrieved summary — didder MANPAGE (`github.com/makeworld-the-better-one/didder`)]: `didder` exposes three primary dithering subcommands—`edm` (Error Diffusion Matrix), `odm` (Ordered Dithering Matrix), and `bayer` (Bayer ordered dithering)—alongside `random`. Because `edm` processes pixels sequentially and diffuses quantization error to neighboring unprocessed pixels, it cannot be parallelized across CPU cores; `--strength` around 80% is noted to reduce noise in error diffusion. In contrast, `odm` and `bayer` are fully parallelizable across CPU cores; `odm` accepts preprogrammed matrices, inline JSON, or a path to a JSON matrix file, and a `--strength` of 64% is frequently recommended for color-palette ordered dithering to reduce color distortion.

Scope: Establishes `didder`'s core subcommands, sequential vs. parallel execution model, custom JSON matrix support in `odm`, and documented `--strength` heuristics. Does not establish internal color distance formulas (see `vfx-dither-makeworld-dither-lib.md` and Local Probe 1).

<span id="s2"></span>
> [Search-retrieved summary — didder MANPAGE (`github.com/makeworld-the-better-one/didder`)]: `didder`'s `edm` subcommand supports classic error-diffusion kernels including `Atkinson` (which distributes only 6/8 of total error for high-contrast output), `FloydSteinberg` (4-neighbor classic kernel), `Stucki` (3-row matrix for smoother output), `Sierra` / `Sierra3` (plus `TwoRowSierra` / `Sierra2` and `SierraLite` / `Sierra2_4A`), `Burkes` (faster 2-row matrix), and `JarvisJudiceNinke` (3-row, 12-neighbor matrix historically used for high-resolution print). The global `--upscale` flag scales up the dithered result by an integer factor after dithering; the manual recommends using `--upscale` rather than external scalers so sharp pixel edges are preserved without blurring.

Scope: Establishes `didder`'s supported error-diffusion matrix roster and built-in post-dither `--upscale` flag. Exact runtime and output behavior on this host are verified in Local Probe 1.
