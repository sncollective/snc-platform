---
kind: source
fetched: 2026-12-11T01:00:56Z
version: "2021"
source_url: https://surma.dev/things/ditherpunk
status: active
---

# Surma — *Ditherpunk: The article I wish I had about monochrome image dithering*

Retrieval note: Synthesized from Google Search grounding on 2026-12-11 referencing Surma's *Ditherpunk* (`surma.dev/things/ditherpunk`) and corroborated summaries of its dithering taxonomy and linear-gamma discussion.

<span id="s1"></span>
> [Search-retrieved summary — Surma, Ditherpunk (`surma.dev/things/ditherpunk`)]: Monochrome dithering techniques divide primarily into error diffusion and ordered dithering. Floyd-Steinberg error diffusion pushes quantization error onto unprocessed neighbors and preserves overall image brightness well, though it can introduce subtle worm-like artifacts. Atkinson error diffusion, invented by Bill Atkinson for the early Apple Macintosh, distributes only 75% of the error and discards the remaining 25%, making output noticeably brighter, crisper, and punchier on small or low-contrast displays.

Scope: Summarizes the core contrast between Floyd-Steinberg tonal fidelity (with potential worm artifacts) and Atkinson's 75% error propagation for crisp, high-contrast aesthetics.

<span id="s2"></span>
> [Search-retrieved summary — Surma, Ditherpunk (`surma.dev/things/ditherpunk`)]: Ordered Bayer dithering compares each pixel against a static geometric threshold grid (such as 2×2, 4×4, or 8×8); it is fast, parallelizable, and temporally stable across video frames without crawl or flicker, but introduces a recognizable cross-hatch or grid pattern. Blue-noise dithering concentrates noise energy in high spatial frequencies so dots spread evenly without clumps, visible grid lines, or worms, yielding a more organic texture than Bayer matrices. Standard web images are stored in non-linear sRGB gamma space; running dithering thresholds or error diffusion directly on sRGB values muddies dark tones and breaks luminance accuracy, so pipelines should convert pixel values to linear light before dithering.

Scope: Establishes ordered Bayer parallelism/temporal stability vs. grid texture, blue-noise visual advantages, and the requirement to linearize sRGB before dithering math.
