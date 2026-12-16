---
kind: source
fetched: 2026-12-11T01:14:17Z
version: Color-science Kubelka-Munk vs Beer-Lambert overprint optics (Google Search grounding retrieval, Dec 2026)
source_url: https://www.rit.edu/
status: active
---

# Intimate Pigment Mixing (Kubelka-Munk `K/S`) vs. Layered Translucent Ink Overprinting (Beer-Lambert Transmittance)

Retrieval note: Synthesized from Google Search grounding across color-science and optical-modeling references (`rit.edu`, `stevenabbott.co.uk`, `wikipedia.org`, `colormixgame.com`). Root domain URL recorded because search grounding returned opaque redirect URLs.

<span id="s1"></span>
> [Search-retrieved summary — Optical colorant-mixing references (`wikipedia.org` / `colormixgame.com` / `rit.edu`)]: When pigments are intimately mixed together in a single continuous medium (such as blending paints on a palette), particles both scatter and absorb light within the same volume. For an opaque or infinitely thick diffusing layer, the classic Kubelka-Munk single-constant equation relates diffuse reflectance R to absorption (K) and scattering (S) via K/S = (1 - R)^2 / (2R), and mixtures combine linearly in K/S space as (K/S)_mix = sum(w_i * (K_i / S_i)).

Scope: Establishes the exact `K/S = (1 - R)^2 / (2R)` equation and linear `K/S` additivity for intimate pigment mixing in a single scattering medium.

<span id="s2"></span>
> [Search-retrieved summary — Layered overprint optics references (`rit.edu` / `stevenabbott.co.uk`)]: By contrast, sequential overprinting of discrete translucent ink films with negligible internal scattering (S ≈ 0, such as transparent dye or thin ink layers printed over white paper) does not combine by adding K/S values; instead, Kubelka-Munk collapses into the Beer-Lambert transmittance law T(lambda) = exp(-alpha(lambda) * x), and stacked overprint layers act as multiplicative spectral filters whose round-trip reflectance over a paper substrate R_g follows multiplicative transmittance cascades (R_total ≈ T_1^2 * T_2^2 * R_g, ignoring internal boundary reflections).

Scope: Establishes the physical and mathematical divergence between intimate K-M pigment mixing (additive `K/S`) and layered translucent ink overprinting (multiplicative spectral transmittance).
