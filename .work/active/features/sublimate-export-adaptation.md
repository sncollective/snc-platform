---
id: sublimate-export-adaptation
kind: feature
stage: drafting
tags: [press, media-pipeline]
parent: null
depends_on: [story-fix-scribus-modern-cleanup]
release_binding: null
gate_origin: null
created: 2026-09-06
updated: 2026-09-06
---

# Adapt the borrowed print/TTS exporters to Sublimate

## Brief

The operator approved adapting the supplied PlayKit shell scripts and Python
exporters for the actual Sublimate template/CSV. Code lives in the separate
Sublimate repository at SNC root games/table/sublimate_LCG; this platform item
tracks the commissioned native-fixture preparation without creating a new
board-game workflow substrate. The broad artifact-experiments feature is not
completed by this delivery.

Replace the other project's multiple templates, Google Sheets placeholders,
and fixed temporary paths with the local modern Template.sla, Template.csv,
pinned/patched ScribusGenerator and Scribus 1.6.6. Deliver local print-and-play
PDFs, TTS texture sheets and individual card previews using the real script
surface. Preserve every selected CSV row, handle empty/partial/full sheets
correctly, and keep source inputs unchanged during export.

## Strategic decisions

- The operator retains originals and authorizes modifying the supplied scripts.
  No Google download, publisher API, platform public endpoint, or game content
  change is included; no push.
- Preserve native artwork aspect. Standard print slots stay 2.5×3.5 inches
  (swapped for H), with centered aspect-fit artwork rather than stretching or
  cropping the 500×720 native page. TTS tiles retain the native aspect.
- Group H and V rows into separate print/TTS sheets, orienting H cards upright;
  preserve relative order and record source row/CardNum mapping for each tile.
- Keep the borrowed 10×7 grid/69-front-card convention with a reserved blank
  last cell; label it as the chosen output recipe, not a claim about all TTS
  import configurations. Print stays a 3×3 grid with cut lines.
- These are home-print/TTS fixtures, not a PDF/X or commercial-print guarantee.

## Simplification opportunity

One local generation path and one layout calculation replace duplicated shell
merge/export sequences. Keep the small native Scripter adapter separate from
host-side orchestration and image packing; do not build a general renderer.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — explicit native execution boundary
- `docs/scribus-bridge-and-finisher.md` — source/runtime/print evidence discipline
- `.work/active/features/press-kit-template-artifact-experiments.md` — actual
  fixture inventory, hashes, known borrowed-script defects and native baseline
- `.work/archive/stories/story-fix-scribus-modern-cleanup.md` — prerequisite repair
