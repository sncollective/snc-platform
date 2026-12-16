---
kind: source
fetched: 2026-12-11T00:58:54Z
version: "Print halftone LPI/DPI & responsive web moire/scaling practitioner guides (retrieved via search 2026-12-11)"
source_url: https://vucifer.com/
status: active
---

# Print Halftone LPI/DPI Rules of Thumb vs. Responsive Web Moiré and Integer Nearest-Neighbor Scaling

Retrieval note: Batch search grounding retrieved on 2026-12-11 UTC. Primary technical/practitioner guide domain `vucifer.com` (covering AM halftone vs. FM dither, print screen angles, and digital resampling moiré), corroborated by search summaries from `vectosolve.com` (print moiré/screen angles) and `umbc.edu` (print DPI/LPI/PPI rules of thumb). Specific subpage slugs sat behind search grounding redirects and were not directly crawled. Practitioner/educational guide level—not an ISO or W3C formal specification.

<span id="s1"></span>
> [Search-retrieved summary — Practitioner & educational print guides (`vucifer.com`, `vectosolve.com`, `umbc.edu`)]: In print reproduction, DPI measures physical printer/platesetter dots per inch whereas LPI (lines per inch) measures halftone screen frequency; common print rules of thumb relate output resolution to screen frequency via `DPI ≈ 16 × LPI` and source image resolution `PPI = 2 × LPI`. Amplitude-modulated (AM) halftones vary dot size on a fixed geometric grid (requiring offset CMYK screen angles such as Cyan 15°, Magenta 75°, Black 45° to prevent moiré interference), whereas frequency-modulated (FM) dithering (such as Floyd-Steinberg, Atkinson, or stochastic screening) uses uniform dot sizes varied by spatial density.

Scope: Practitioner/educational print rules of thumb establishing LPI/DPI/PPI relationships, CMYK screen-angle offsets, and the AM halftone vs. FM dither distinction.

<span id="s2"></span>
> [Search-retrieved summary — Digital/web graphics practitioner guides (`vucifer.com`, `vectosolve.com`)]: Displaying pre-rasterized fine halftones or high-frequency 1-bit dither patterns inside fluid, responsive web layouts causes severe digital moiré, shimmering, and muddy contrast shifts as browsers apply bilinear or bicubic resampling against varying viewport widths and HiDPI device pixel grids. Non-integer scaling ratios (e.g., 1.5×) unevenly distort discrete dot grids; mitigations include exact integer nearest-neighbor scaling (2×, 3×, 4×) paired with CSS `image-rendering: pixelated`, pixel-matched multi-resolution `srcset` assets, or vector/shader-computed patterns recalculated at target display resolution.

Scope: Practitioner graphics guidance explaining digital resampling moiré on fluid web layouts and standard web mitigations (`image-rendering: pixelated`, integer scaling, `srcset`, or algorithmic/vector rendering).
