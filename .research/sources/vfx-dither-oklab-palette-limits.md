---
kind: source
fetched: 2026-12-11T01:00:56Z
version: 2026-current (Google Search grounding batch retrieval 2026-12-11)
source_url: https://uxdesign.cc/
status: active
---

# Third-Party Perceptual Color-Space & Palette Quantization Critiques (OKLab / OKLCH vs. CIELAB / CIEDE2000)

Retrieval note: Synthesized from Google Search grounding on 2026-12-11 referencing third-party design-system and color-engineering critiques (`uxdesign.cc`, `medium.com`) evaluating OKLab/OKLCH and CIELAB in palette generation and quantization (root domain used because exact article slugs were not retrieved verbatim).

<span id="s1"></span>
> [Search-retrieved summary — Third-Party Color-Space Critiques (`uxdesign.cc` / `medium.com`)]: Despite OKLab's improved uniformity over CIELAB (1976), practical palette generation and quantization expose three trade-offs: (1) near very dark lightness values ($L < 0.1$), cube-root compression can stretch or distort chroma/hue behavior into dark bands with minimal visible chromatic distinction; (2) uniform numerical steps in OKLab/OKLCH do not automatically yield aesthetically uniform UI or print ramps because human perception exhibits context-dependent effects such as Bezold–Brücke hue shifts and simultaneous contrast, often requiring manual tuning; and (3) highly saturated colors evaluated in uniform space frequently fall outside sRGB or print gamuts, causing abrupt gamut-clipping artifacts under aggressive quantization.

Scope: Establishes third-party counterevidence and practical limitations of OKLab/OKLCH for automated palette generation and constrained-gamut quantization.
