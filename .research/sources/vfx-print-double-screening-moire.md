---
kind: source
fetched: 2026-12-11T01:01:50Z
version: Prepress scanning & rescreening guide (Google Search grounding retrieval, Dec 2026)
source_url: https://www.scantips.com/
status: active
---

# Double-Screening Moiré on Pre-Halftoned Artwork in Commercial Offset Printing

Retrieval note: Synthesized from Google Search grounding across prepress and scanning technical references (`scantips.com`, `hexio.co.uk`, `printwiki.org`). Root domain URL recorded because search grounding returned opaque redirect URLs.

<span id="s1"></span>
> [Search-retrieved summary — Prepress rescreening references (`scantips.com` / `hexio.co.uk`)]: Sending a pre-halftoned raster image (one with a baked-in dot grid) to a commercial offset press risks severe double-screening moiré (checkerboard, herringbone, or wavy interference patterns) because the press Raster Image Processor (RIP) applies its own halftone screen (typically 133, 150, or 175 LPI at fixed CMYK angles) on top of the existing dot pattern. Keeping a file at 300 DPI does not prevent this collision if the baked-in dots are near the press RIP frequency; standard prepress remediation is either descreening back to continuous tone before press output or coordinating with prepress for stochastic/FM RIP screening or sufficiently coarse visible halftone dots well below the RIP frequency.

Scope: Establishes the double-screening failure mode when sending pre-halftoned 300 DPI files to commercial offset RIPs.
