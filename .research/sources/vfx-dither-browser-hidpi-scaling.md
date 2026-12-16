---
kind: source
fetched: 2026-12-11T01:00:56Z
version: 2026-current (Google Search grounding batch retrieval 2026-12-11)
source_url: https://web.dev/
status: active
---

# Browser & Canvas HiDPI Pixel Scaling Limits — Fractional DPR, Non-Integer Zoom, and `devicePixelContentBox`

Retrieval note: Synthesized from Google Search grounding on 2026-12-11 referencing web developer scaling guidance across `web.dev` and `webgpufundamentals.org` (root domain used because exact article slugs were not retrieved verbatim).

<span id="s1"></span>
> [Search-retrieved summary — Web Developer HiDPI & Canvas Scaling Guides (`web.dev` / `webgpufundamentals.org`)]: Nearest-neighbor rendering (`image-rendering: pixelated` or `ctx.imageSmoothingEnabled = false`) requires exact integer physical-pixel scaling multipliers (2×, 3×) to remain visually uniform. Under fractional OS display scaling (`devicePixelRatio` = 1.25 or 1.5), non-integer browser zoom (such as 90% or 110%), or fluid percentage/flexbox layouts, individual source pixels map unevenly across 1 versus 2 physical hardware pixels, creating uneven pixel widths ("shimmering") and distortion. Defensive mitigations include avoiding downscaling pixel-critical art (authoring small and upscaling by integers), snapping container bounds to integer physical pixels, and matching `<canvas>` buffers via `ResizeObserver` `devicePixelContentBox`.

Scope: Establishes why nearest-neighbor rendering still distorts under fractional DPR and arbitrary browser zoom, and documents practical web-surface mitigations.
