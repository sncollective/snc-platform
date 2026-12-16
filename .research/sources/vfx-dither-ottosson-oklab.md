---
kind: source
fetched: 2026-12-11T01:00:56Z
version: "2020"
source_url: https://bottosson.github.io/posts/oklab
status: active
---

# Björn Ottosson (2020) — *A perceptual color space for image processing* (OKLab)

Retrieval note: Synthesized from Google Search grounding on 2026-12-11 referencing Björn Ottosson's OKLab specification (`bottosson.github.io/posts/oklab`).

<span id="s1"></span>
> [Search-retrieved summary — Björn Ottosson, Oklab (`bottosson.github.io/posts/oklab`)]: OKLab (introduced by Björn Ottosson in 2020 and adopted in CSS Color Level 4/5) maps linear LMS cone responses through a simple cube-root non-linearity and linear matrix transform calibrated against CAM16 (lightness/chroma) and IPT (hue). Compared to CIELAB (1976), whose Euclidean metric suffers from severe perceptual non-uniformities and the well-known blue-to-purple hue shift when desaturating or blending deep blues, OKLab keeps blue hues linear and achieves strong perceptual uniformity with simple matrix math suitable for shaders and fast palette quantization—without requiring the heavy trigonometric weighting corrections of CIEDE2000 ($\Delta E_{00}$).

Scope: Establishes OKLab's mathematical construction, blue-hue linearity advantage over CIELAB (1976), and speed/simplicity advantage over CIEDE2000. Documented palette-quantization limitations are recorded separately in `vfx-dither-oklab-palette-limits.md`.
