# IDML probe evidence — 2026-09-06

Fixture identity and redistribution/derivation limits are in README and
`fixtures/provenance.json`. This records one acquired fixture and one native
import path, not general IDML capability certification.

## Input evidence

- Author-generated geometry IDML: SHA-256
  `a9f41c004ff683f393a62282c1d4d839de4a9bbc746d1837294fd8bbc1584d65`.
- Original InDesign reference PDF: SHA-256
  `d5b68e11961a9e5d56bd1cde85428bb83b90fc03c9ed9c2fd431dc76e9e285c0`.
- Export metadata: SHA-256
  `9fb558ffdbf3754b2004ae4386cfc81c1c97a9c6ce99bcf891d37fae185823f5`.
- Generated archive: 70 entries, 64,533 uncompressed bytes; ZIP integrity
  checked. All 20 geometry-variant labels and the page count match the reference.
- Fonts differ across inputs: IDML declares Open Sans; the reference PDF
  embeds Minion Pro Regular. Do not attribute all text differences to Scribus.
  The original export-time IDML hash is not recorded by the source metadata.

## Native results

Scribus 1.6.6 initially entered a modal **Missing Font** window despite `-g`.
The source inspection/timeout and X11 window-title evidence distinguish this
from a compile result. Providing all four declared Open Sans faces as static
instances in an isolated HOME resolved the modal; no global fonts/config were
changed. A native receipt now preflights the font inventory before opening.

The post-review verification run is `results/probe-p9curblb/` (the earlier
`probe-botv65a1` recorded the same native outcome). Native receipt counts now
must agree with independently read PDF totals, not merely a queried page range.
Four regression tests pass, including an actual 20-page PDF falsely requested
as one page (rejected), malformed native receipts, and a consistent one-page
candidate versus a 20-page reference (allowed as negative fidelity evidence).

The observed comparison remains:

| Observation | Reference | Scribus candidate |
|---|---|---|
| Page count | 20 | 20 |
| Page size | A4, about 595.276×841.89 pt | Letter, 612×792 pt |
| Embedded label font | Minion Pro Regular | Open Sans Regular |
| First-page label | upper-left | displaced toward center/right |
| First-page rectangle | fully visible near center | bottom-right, clipped |

Every candidate page has the wrong physical canvas for this reference. The
native report's first-page shape also lies partly beyond its page bounds.
A vision-capable reviewer read the reference and candidate page-1 PNGs and
confirmed the displaced/clipped content. The PNGs were not resized to conceal
the canvas mismatch. Zero text overflow from the native frame checks does not
make page placement correct.

**Outcome: import completed; fidelity failed.** Do not patch the fixture or
force a canvas size merely to obtain a green comparison. No positive photo,
crop, typography, print-profile or full-round-trip result is implied by this
geometry/label example.

## What Platform should carry forward

- Package declarations must include exact page geometry and font dependencies,
  including unused declared faces when the importer requires them at open time.
- A headless flag does not guarantee noninteractive operation; preflight inputs
  and bound the process instead of treating a missing report as success.
- Imported document/canvas metrics and actual rendered output are distinct
  from source declarations and text-frame overflow checks.
- The proposed IDML→Scribus bridge is not validated by this result. The IDML
  interchange feature must establish a supported subset and account for these
  failures before treating it as production-ready.
- The fixture is useful negative evidence with explicit provenance limits, not
  a reason to add Paged's Rust renderer as a new platform dependency.
