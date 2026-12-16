---
kind: source
fetched: 2026-12-11T01:14:43Z
version: 2026-current (Google Search grounding retrieval 2026-12-11)
source_url: https://skia.org/
status: active
---

# Browser Rendering Engines (Chromium/Skia, Firefox/Gecko, WebKit) — Default sRGB Downsampling Behavior

Retrieval note: Synthesized from Google Search grounding on 2026-12-11 referencing Skia (`skia.org`), Chromium (`chromium.org`), and corroborating browser graphics pipeline documentation on sRGB vs. linear-light image downsampling (root domain used because exact Skia/Chromium doc slugs were not retrieved verbatim).

<span id="s1"></span>
> [Search-retrieved summary — Skia & Browser Graphics Pipeline Docs (`skia.org` / `chromium.org`)]: Major browser rendering engines continue to default to non-linear sRGB space for general-purpose HTML/CSS image downsampling due to performance overhead and backward compatibility with legacy web assets and W3C baselines. Chromium's 2D graphics engine Skia performs most default filtering and scaling in the destination surface's encoded sRGB color space (even though specialized Skia APIs such as `SkSurface::asyncRescaleAndReadPixels` offer `RescaleGamma::kLinear` opt-in). Firefox (Gecko, historically favoring Lanczos3 downscaling) and WebKit/Core Graphics likewise operate in sRGB on standard HTML image scaling paths unless explicitly routed through linear-light kernels, causing high-contrast fine lines and dithered patterns to darken systematically when downsampled by browsers.

Scope: Establishes that modern Chromium/Skia, Firefox/Gecko, and WebKit HTML/CSS downscaling pipelines still default to non-linear sRGB rather than linear light. Locally verified on installed Chromium 148 and Firefox 140 ESR in Local Probe 2b; does not verify Canva's server-side export pipeline.
