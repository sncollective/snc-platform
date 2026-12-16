---
kind: source
fetched: 2026-12-11T01:01:50Z
version: Print & prepress halftone reference (Google Search grounding retrieval, Dec 2026)
source_url: https://printwiki.org/
status: active
---

# Halftone Screen Angles, Rosettes, Moiré, and LPI/DPI Gray-Level Math

Retrieval note: Synthesized from Google Search grounding across prepress and print-production references (`printwiki.org`, `yichenlab.com`, `kenthebookprinter.com`, `haematologica.org`, `tektonla.com`). Root domain URL recorded because search grounding returned opaque redirect URLs.

<span id="s1"></span>
> [Search-retrieved summary — Prepress halftone documentation (`kenthebookprinter.com` / `yichenlab.com`)]: Standard CMYK halftone screen angles are typically set to 15°, 45°, 75°, and 0° (or 90°), commonly laid out as Cyan 15°, Magenta 75°, Yellow 0° (or 90°), and Black 45° (chosen because 45° is the least noticeable diagonal for the dominant dark ink). The three primary dark inks (Cyan, Magenta, Black) are spaced 30° apart to avoid visual grid conflict, while Yellow—being visually weak and transparent against white paper—is placed 15° from its neighbors; when properly angled, these grids lock into a circular geometric rosette pattern rather than distracting wavy or plaid moiré interference.

Scope: Establishes traditional CMYK screen-angle spacing (30° rule for C/M/K, 15° exception for Y) and rosette vs. moiré behavior.

<span id="s2"></span>
> [Search-retrieved summary — Digital prepress resolution & halftone math (`printwiki.org` / `haematologica.org` / `tektonla.com`)]: In digital prepress, DPI refers to the physical dot resolution of the output device and LPI (lines per inch) refers to the frequency of halftone screen cells. The halftone cell matrix width is N = DPI / LPI, and the number of distinct gray levels a single halftone cell can represent is (DPI / LPI)^2 + 1 (for example, 600 DPI at 60 LPI yields a 10×10 pixel cell and 101 gray steps). For continuous-tone photographic artwork sent to a commercial press, 300 PPI/DPI is the standard benchmark resolution targeting a typical 150 LPI offset screen (roughly a 2× ratio).

Scope: Establishes the `(DPI / LPI)^2 + 1` gray-step relationship, cell-size formula `N = DPI / LPI`, and the distinction between device DPI (for generating binary halftone cells) and continuous-tone input PPI (300 PPI for 150 LPI offset RIPs).
