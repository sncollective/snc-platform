---
kind: source
fetched: 2026-12-11T01:01:50Z
version: GEGL 0.4 / GIMP 3.0 newsprint operation docs (Google Search grounding retrieval, Dec 2026)
source_url: https://gegl.org/
status: active
---

# GEGL `gegl:newsprint` Operation Parameters and Color Models

Retrieval note: Synthesized from Google Search grounding against official `gegl.org` and `gimp.org` operation documentation. Root domain URL recorded because search grounding returned opaque redirect URLs.

<span id="s1"></span>
> [Search-retrieved summary — GEGL / GIMP operation documentation (`gegl.org` / `gimp.org`)]: The `gegl:newsprint` operation powers GIMP's Newsprint halftoning filter and exposes key-value properties including `color-model` (supporting monochrome black-on-white / white-on-black, RGB, and CMYK separation modes), `period` and indexed per-channel variants (`period2`, `period3`, `period4`) defining pixel spacing across one screen repetition, `angle` and indexed variants (`angle2`, `angle3`, `angle4`) controlling per-channel grid rotation in degrees, `aa-samples` controlling per-pixel anti-aliasing oversampling (where lower values such as 1 yield harsh bi-level digital dots and higher values produce smoother transitions), and `black-pullout` controlling how much black (K) ink is extracted from neutral gray CMY areas during CMYK separation.

Scope: Establishes `gegl:newsprint` high-level parameters from upstream documentation; exact local GIMP 3.0.4 property count, `gchararray` enum string requirements in `Gimp.DrawableFilter`, and `black-pullout` `[0.0, 1.0]` range (versus a search-reported `0.00–4.00` range on `gegl.org`) are verified empirically in Local Probe 2.

<span id="s2"></span>
> [Search-retrieved summary — GEGL operation reference (`gegl.org`)]: One search-retrieved `gegl.org` summary reports `black-pullout` as a double ranging from `0.00` to `4.00`, while another search summary references `cb-angle` as a secondary channel angle parameter name.

Scope: Records search-retrieved parameter range and name claims from `gegl.org` summaries; local GIMP 3.0.4 / GEGL 0.4 runtime introspection is tested independently in Local Probe 2.
