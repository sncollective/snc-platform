---
kind: source
fetched: 2026-12-11T01:00:56Z
version: "2007"
source_url: http://ericbrasseur.org/gamma.html
status: active
---

# Eric Brasseur (2007) — *Gamma error in picture scaling*

Retrieval note: Synthesized from Google Search grounding on 2026-12-11 referencing Eric Brasseur's canonical scaling study (`ericbrasseur.org/gamma.html`) and corroborating digital imaging references.

<span id="s1"></span>
> [Search-retrieved summary — Eric Brasseur (`ericbrasseur.org/gamma.html`)]: Standard image formats encode pixel intensities in non-linear sRGB gamma space ($\gamma \approx 2.2$) so 8-bit values represent perceptual steps rather than physical light emission; sRGB code value 128 emits only approximately 21.4% of the physical light of code value 255, not 50%. When mainstream browsers, image editors, or resizing libraries downsample a 50%-density black-and-white 1-pixel checkerboard (0 and 255) by naively averaging sRGB values directly, they produce code value ~128 (~21.4% physical light) instead of converting to linear light, averaging to 50% physical light, and re-encoding to sRGB ~188 (187.5). This error causes systematic darkening on high-contrast, sharp, or 1-bit dithered imagery whenever software resizes in sRGB instead of linear light.

Scope: Establishes the exact mathematical origin of sRGB downsampling gamma darkening (sRGB ~128 / ~21.4% linear luminance vs. true 50% linear luminance / sRGB ~188) and why mainstream sRGB-space scalers darken dithered images. Verified quantitatively on this container in Local Probe 2.
