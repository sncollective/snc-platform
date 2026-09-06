---
id: press-template-idml-probe
kind: story
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-artifact-experiments
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-06
updated: 2026-09-06
---

# Representative IDML/reference-PDF fidelity evidence

## Checkpoint

Acquire one modest real IDML document explicitly paired with its author's
reference PDF and required assets. Preserve the source URL/ref, file hashes,
license/permissions and any font redistribution exceptions in an experiment
fixture manifest. Do not build or adopt a general importer before inspecting
this material. Use the installed native import surface to measure supported
geometry, typography/images and failures against that reference, not a PDF
we generated ourselves and then declared authoritative.

## Acquired source and scope

A targeted follow-up located Paged Media's public generated corpus, whose
source docs explicitly pair generated IDML with InDesign-exported reference
PDFs and state the public fixtures are redistributable. Used the MPL-2.0
option at source revision a6b8606ce1c0326b8301e5e0a58eb2cd435102a5. Generated
geometry.idml from unchanged author source using an isolated manifest; retained
the original geometry.pdf and export metadata, not a self-rendered reference.
The 20 variant labels and page count match; no original export-time IDML hash
is supplied. That pairing limit remains explicit.

This fixture covers geometric transforms and labels only. IDML declares Open
Sans; the reference PDF embeds Minion Pro Regular. The cause of the difference
is not independently established; typography equality is not claimed. Four
OFL Open Sans static faces derived from upstream fonts enable the native
import without changing system fonts. All source hashes, licenses, derivation
and exact build identities live in the committed fixture manifest. The
SimpleIDML near-match was not adopted.

## Acceptance

- Record actual source pairing/provenance and the permission to retain each
  necessary input; represent unavailable fonts/assets honestly.
- Run a bounded native import/output comparison with exact build/settings and
  an authored reference PDF. Opening a file alone is not a fidelity result.
- Record geometry/text/image/crop and missing-resource findings, unsupported
  constructs, and the supported subset warranted by the example.
- Do not copy games-specific exporter code, claim full IDML round-trip support,
  or treat missing input as a successful negative experiment.

## Implementation and verification

- Host-owned bounded fixture acquisition/import probe; no independent child
  review and no renderer SDK adoption.
- Files: `scripts/experiments/press-templates/idml/` contains the pinned input
  pair, export metadata, MPL/OFL notices, font derivation, minimal native
  import/inspection commands and EVIDENCE.md. No game repository or production
  API/web code changed.
- Source input checks: ZIP integrity, 70 entries/64,533 uncompressed bytes,
  exact SHA-256 records, all 20 labels equal to the reference in order.
- `python3 scripts/experiments/press-templates/idml/run.py` completed the native
  import and generated its comparison receipt. Initial missing-font modal was
  observed and bounded, even with -g. Loading all four declared static faces
  in an isolated HOME resolved it; the reproducible runner now preflights fonts.
- Result: import succeeded, fidelity FAILED. The reference has 20 A4 pages;
  Scribus 1.6.6 produced 20 Letter pages. Page-1 visual inspection confirms a
  displaced label and clipped bottom-right square instead of the centered
  reference square. This is not explained away as font mismatch or hidden by
  resizing candidate images to the reference canvas.
- Evidence: `scripts/experiments/press-templates/idml/EVIDENCE.md` and generated
  results/probe-p9curblb post-review receipts (earlier probe-botv65a1 has the
  same native outcome). Four added unittest/real-PDF tests verify native receipt
  shape/count and actual PDF total, rejecting a falsely under-reported receipt
  without rejecting a genuine reference-versus-candidate count difference.
  No positive photo/crop, typography or general IDML round-trip capability is
  claimed.
- This is a completed negative experiment, not a successful bridge. The later
  IDML interchange feature must resolve these failures or establish a different
  tested supported subset before production adoption. No fixes to the input or
  Scribus were made merely to make fidelity pass.

## Lifecycle

Verified evidence checkpoint complete, directly at done. Parent feature review
owns the integrated conclusions; no separate implementation review was run
for this child.
