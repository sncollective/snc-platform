---
id: story-fix-scribus-modern-cleanup
kind: story
stage: done
tags: [bug, press]
parent: null
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-06
updated: 2026-09-06
---

# Upgrade ScribusGenerator and repair modern empty-frame cleanup

## Scope

Focused repair commissioned by the platform's native artifact experiment.
Code changes belong to the separate Sublimate repository at SNC root
`games/table/sublimate_LCG`; this story tracks the repair in the existing
platform substrate rather than bootstrapping a board-game work system.
The broader artifact-experiments feature remains unfinished.

The operator approved using tested upstream ScribusGenerator master
`2b2f1ffd142de19a78686dffa2fe16a27d5d1982` (version 4.0.0) instead of the
bundled 3.0.0, followed by a narrow cleanup fix. Preserve unrelated untracked
export scripts. No push or external issue filing is included.

## Symptom

All 15 merged modern-format cards retain inactive orientation frames whose
borders obscure the intended content. The native blank-template save is
faithful, but its merged result is not. Upgrading to unmodified upstream
4.0.0 reproduces identical bad page pixels.

## Root cause

`remove_empty_texts` treats ITEXT's parent as the PAGEOBJECT to remove.
That holds for legacy SLA; modern 1.6.6 files nest runs in StoryText. Cleanup
therefore removes StoryText but retains the empty framed PAGEOBJECT.
The same loop also treats index -1 as a preceding paragraph when an empty
run is first, accidentally deleting an unrelated trailing paragraph.

## Fix approach

Pin/update the vendored upstream tree, then keep a documented minimal local
patch: clean each text container, locate/remove the actual enclosing frame
when its runs become empty, and guard preceding-paragraph removal at index
zero. Preserve nonempty text and unrelated image/shape objects. Keep format
modernization separate until the actual merged-card comparison passes.

## Regression test

Source-relative `tests/test_generator_cleanup.py` uses Python unittest:
legacy vs nested modern empty-frame removal, preservation of active content
and artwork, mixed empty/nonempty runs, first-run paragraph boundary, and
an actual 15-row source-template CLI merge. No Scribus GUI is needed for
these unit/CLI tests. Initial run: six tests, three failing assertions
(modern container ownership and both first-run paragraph cases), confirming
red before the fix. Receipt: /tmp/sublimate-cleanup-before.log.

End-to-end acceptance additionally runs Scribus 1.6.6 on both legacy and
modern merged inputs and compares all 15 pages with the accepted open-font
baseline. Passing structural or zero-overflow checks alone is insufficient.

## Implementation notes

- Execution: host-owned focused repair, no nested implementation or independent
  story reviewer. The change is one cleanup function with source/fixture tests.
- Sublimate commits: a1d37d7 pins upstream 4.0.0; 727f22d applies the local
  cleanup patch, tests and provenance; b561ec0 accepts the native Scribus save
  only after end-to-end equivalence passed. No push.
- Files: vendored upstream tree and UPSTREAM.md; local cleanup patch in
  ScribusGeneratorBackend.py; tests/test_generator_cleanup.py; Template.sla
  and README. Unrelated borrowed export scripts remain untracked/unmodified.
- Red: the bundled and unmodified upstream cleanup each failed three assertions
  across six unittest cases (nested modern owner and first-run paragraph edge).
- Green: full local unittest/CLI suite, six tests, passes with the patch and
  again after the real Template.sla is modernized. The real-data test checks
  page count, no inactive empty text frames and no unresolved placeholders.
- Original reproduction: both legacy and modern inputs now merge to 15 pages
  and 65 PAGEOBJECTs, instead of 135 objects in the failed modern output.
  Scribus 1.6.6 exports both; every page matches the accepted open-font baseline
  in RGB raster pixels at a 900-pixel scale, with no reported text overflow.
  Two representative baseline pages had been visually checked; this pass uses
  exact pixel equivalence for all 15, not 15 new vision reviews.
- Native save: produced by Scribus's saveDocAs, not a hand-edited version field.
  Source placeholders and open-font names retained; new Template.sla SHA-256:
  1d589184ca427fce8e2a7cafca39873c2618caf2d30d6e1181b466ddb92819da.
- Evidence: /tmp/sublimate-cleanup-fixed.ZSzGXP holds merged inputs, PDFs,
  PNG comparisons and render-report/comparison JSON. Unit logs:
  /tmp/sublimate-cleanup-before.log, /tmp/sublimate-cleanup-upstream-before.log,
  /tmp/sublimate-cleanup-final.log. Source tests/provenance and this summary
  are durable; temporary output is not required to recover the code change.
- Adjacent issues: borrowed exporter pagination/dimension/temp-path problems
  remain recorded in the artifact-experiments item and outside this fix. Existing
  upstream Python escape-sequence warnings were not bundled into the patch.
- No platform production code changed; no API test suite was rerun for this
  source-fixture repair. Full experiment/MCP/IDML completion is not claimed.

## Review (2026-09-06)

**Verdict:** Approve.
**Lane:** bounded inline standalone-story review; no independent or cross-model
story review. Reviewed the exact local function diff, tests, pinned vendor
provenance, red/green evidence and real merged-card reproduction.
**Blockers / Important / Nits / Rejected:** none for this scoped repair.

The parent map removes actual frames for the two supported legacy/modern
container shapes, preserves active text and unrelated artwork, and avoids
negative-index paragraph deletion. Tests exercise those invariants and the
real modernized source. Unchanged rendered output for all 15 cards resolves
the reported obstruction, beyond zero-overflow or successful-open assertions.
No claim extends to untested SLA formats, public ingestion, or the still
unadapted print/TTS exporter. The standalone item is eligible for bodyless
archival; full evidence remains recoverable from git history.
