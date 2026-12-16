---
kind: source
fetched: 2026-12-11T01:01:50Z
version: G'MIC upstream vs Debian package comparison (Google Search grounding retrieval, Dec 2026)
source_url: https://gmic.eu/
status: active
---

# G'MIC `2.9.4` (Debian Package) vs. G'MIC `3.x`/`4.x` Print & Engraving Filters

Retrieval note: Synthesized from Google Search grounding against `gmic.eu` and `debian.org` package information. Root domain URL recorded because search grounding returned opaque redirect URLs.

<span id="s1"></span>
> [Search-retrieved summary — G'MIC & Debian packaging references (`gmic.eu` / `debian.org`)]: Due to upstream packaging transitions and dependency tracking, Debian repositories have remained anchored on G'MIC `2.9.4`, providing a static, frozen set of 2.x-era commands (`halftone`, `fx_halftone`, `fx_engrave`) using older parser and dithering math. By contrast, G'MIC `3.x` and `4.x` releases distributed via `gmic.eu`, Flatpak (`org.gimp.GIMP.Plugin.GMic`), or official static binaries overhaul the interpreter and standard library, expand `halftone` / `fx_halftone` shape and smoothness controls, rewrite engraving and etching filters (*Engrave*, *Multi-layer etch*, *Threshold etch*) for finer line precision, and dynamically fetch over 640 community artistic filters.

Scope: Establishes the feature and filter-catalog gap between Debian's frozen `gmic 2.9.4` binary and upstream G'MIC `3.x`/`4.x`; exact command availability on this host is audited empirically in Local Probe 3.
