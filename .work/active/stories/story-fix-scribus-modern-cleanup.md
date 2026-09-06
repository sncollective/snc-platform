---
id: story-fix-scribus-modern-cleanup
kind: story
stage: implementing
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
