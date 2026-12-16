---
kind: source
fetched: 2026-12-11T01:01:50Z
version: Procedural print/collage vs 600-DPI scan library & press proof comparisons (Google Search grounding retrieval, Dec 2026)
source_url: https://pixelbuddha.net/
status: active
---

# Procedural Print/Paper Algorithms vs. Real 600-DPI Scan Libraries and Physical Press Proofs

Retrieval note: Synthesized from Google Search grounding across design-craft and printmaking comparisons (`pixelbuddha.net`, `centurylibrary.com`, `outletpdx.com`, `splitarrowprints.com`, `beamahan.com`, and procedural shader discussions). Root domain URL recorded because search grounding returned opaque redirect URLs.

<span id="s1"></span>
> [Search-retrieved summary — Procedural ink & paper shader techniques (community graphics references)]: Deterministic procedural ink bleed and capillary spread are commonly emulated by passing sharp linework or halftone masks through a Gaussian blur followed by a cutoff threshold (turning smooth diffusion gradients into organic swollen/eroded contours) or via metaball / smooth-minimum signed distance fields (SDF) to bridge neighboring ink drops. Paper-tooth interaction is commonly emulated by using a high-frequency heightmap (such as multi-octave noise) to displace ink boundaries along fiber valleys, optionally guided by a Sobel edge-detection gradient so feathering concentrates on ink perimeters while solid interiors remain intact.

Scope: Establishes the core deterministic procedural operators (Gaussian blur + threshold, metaball/SDF bridging, heightmap displacement, Sobel edge-guided modulation) exercised locally in Probe 4.

<span id="s2"></span>
> [Search-retrieved summary — Collage & texture craft comparisons (`pixelbuddha.net` / `centurylibrary.com`)]: Procedural torn edges and paper noise offer infinite resolution scalability, fast parametric tuning, and clean animation, but closely inspected procedural tears often betray mathematical repetition or vector stepping and lack true loose cellulose micro-fibers, unrefined lignin wood-pulp flecks, physical 3D torn-edge cliff bevels, and organic reverse-side newsprint show-through. Real 600 DPI flatbed scan libraries capture microscopic fiber feathering, paper tooth, foxing, and baked-in back-side show-through authentically, at the cost of fixed pixel dimensions, large file sizes, static non-animatable geometry, and manual masking; hybrid workflows combine 600 DPI physical scans for hero paper/torn-edge assets with procedural displacement and masking.

Scope: Establishes the fidelity vs. scalability trade-off between procedural collage synthesis and real 600-DPI scanned physical asset libraries.

<span id="s3"></span>
> [Search-retrieved summary — Digital print emulation vs. real press proofs (`outletpdx.com` / `splitarrowprints.com` / `beamahan.com`)]: Even high-resolution digital print emulation kits built from scanned analog defects (such as True Grit Texture Supply brush/texture sets) deliver controlled, repeatable raster illusions on a flat sheet or screen—lacking true three-dimensional letterpress debossing, physical soy-ink absorption/smell, raised fused toner sheen, and emergent sheet-to-sheet mechanical entropy (humidity-driven roller misregistration and progressive component wear). Conversely, digital emulation removes physical substrate constraints (such as Riso's 50–210 gsm uncoated sheet ceiling), jam risk, and press-setup cost while keeping revisions instant and commercially predictable.

Scope: Establishes the structural boundary between digital emulation and genuine physical press proofs (used in `## Contradictions` and scope bounds).
