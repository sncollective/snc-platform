---
id: press-release-epk-body-photo-side
kind: story
stage: done
tags: [press, content]
parent: null
depends_on: []
release_binding: null
gate_origin: null
created: 2026-10-13
updated: 2026-10-13
---

# Per-release EPK body-photo placement

## Brief

Operator requests right-hand body-photo placement for It's a Scam's refreshed
baseline EPK, without changing This Hell or other existing releases. Campaign
confirmed per-release scope on October 13. Add an explicit optional release
input; do not hard-code a slug or globally flip the template. This bounded
placement change is separate from press-release-epk-editorial-crop-fidelity and
must not silently change crop policy, image dimensions, or content.

## Design and acceptance

- Add `epkBodyPhotoSide?: "left" | "right"` to the shared release schema.
  Absence resolves to left; invalid values reject at the existing boundary.
  Existing JSON content needs no migration. The field governs the release EPK,
  not the web release page or other press products.
- Emit the body-photo and credits-column siblings in the selected order. Keep
  DOM and visual ordering consistent; no mirror transform, float, hidden slug
  branch, or new template variant. Existing crop/delivery geometry stays intact.
- Expose the resolved side in preparation evidence. Ensure content persistence
  retains the field through the existing shared-schema JSON path.
- Verify omitted, explicit-left, and explicit-right inputs, invalid input, and
  the photo-absent case. Protect unaffected photo-selection behavior.
- Render left/right through the real browser/PDF path. Demonstrate photo x
  position changes sides while dimensions, content, and half-Letter one-page fit
  remain equivalent. Extract PDF text and inspect rendered PNGs with a
  vision-capable validator. Campaign/operator approves the final chosen photos
  separately; synthetic or existing-photo proof is not final campaign approval.

## Ownership and simplification

Campaign owns seed-press.ts, photo assets, crop rects, and final deliverables.
Platform owns schema, renderer, tests, and placement evidence. Campaign will set
`epkBodyPhotoSide: "right"` after platform confirms schema readiness. No new
editor UI is requested. Reuse the existing JSON field/persistence boundary and
support row; avoid a generalized positioning framework.

## Execution

Inline implementation: cohesive schema/renderer change with known integration
points. Review weight: standard default, using the bounded inline
standalone-story lane. No dependencies; separate drafting crop-fidelity feature
remains blocked on the operator's aspect-policy answer. Target is the October 15
pitch window, subject to actual verification, not a promised completion date.

## Implementation and verification

- Added the optional enum to `packages/shared/src/press.ts`; existing draft,
  publish, JSON persistence, and artifact input paths already consume this
  schema. No database migration or editor UI change.
- Renderer constructs the body-image fragment once, places it before/after the
  credits column, and reports resolved `epkBodyPhotoSide` in effective parameters.
  Photo selection, gravity, resolution, CSS geometry, and escaping are unchanged.
- Added six shared-schema cases (omitted/left/right round-trip through draft
  and publication; invalid values reject) and four rendering cases (three
  ordering/default cases plus no-photo/right). Right-order/evidence regressions
  failed before implementation, then passed. No tests removed.
- Full shared suite passed; API unit suite: 135 files / 2117 tests passed.
  API integration gate: 18 files / 87 tests passed. Shared/API typechecks passed;
  API build command passed (tsx runtime, no compiled build step). Diff check clean.
- Real Chromium 148 PDF proof used existing stored It's a Scam content, with
  left and right overrides in memory only, plus This Hell with the field omitted.
  All rendered one 396×612pt page with fit:true and ready images. Body boxes:
  left `(24, 507.921875, 150, 237.078125)` CSS px; right
  `(354, 507.921875, 150, 237.078125)`; This Hell default matched left.
- Extracted PDF text has identical token multisets for the left/right pair.
  Reading order changes with column placement, so a raw text diff is not an
  equality test. Exact catalog number, date, both contact emails, and linktree
  destination checks passed.
- Vision-capable Luna validation read actual PDF rasterizations: correct sides,
  unchanged portrait orientation/proportions, no new clipping/overlap/content
  loss, unchanged Scam hero/title/footer. Existing small credits text is not a
  placement regression. This was visual validation, not independent code review.
- The internal reporting seam fails under Node+tsx with `__name is not defined`;
  parked separately as `idea-press-report-tsx-serialization`, not fixed here.
  Reporting proof ran under native Bun. Separately, the actual production
  `renderReleaseEpkPdf` path passed under Node+tsx; its right-hand PDF raster is
  pixel-identical to the Bun reporting render at the tested 1400px raster size.
  This distinguishes the reporting defect from production renderer behavior.
- Ephemeral PDFs/PNGs and the detailed observation receipt are under
  `/tmp/press-release-epk-body-photo-side/`; key outcomes are recorded above so
  closure does not depend on temporary files. Verification made no DB writes.
- Campaign was notified that the field is ready; campaign alone owns adding
  `epkBodyPhotoSide: "right"` and the new photo/crop content. Platform placement
  proof uses old photos and is NOT approval of the refreshed campaign sheet.
- Simplification: single reusable image fragment; no layout framework, duplicate
  crop processing, hidden slug condition, or global reversal. No design deviation.
- Execution/review: inline implementation, standard weight by default;
  standalone-story review remains bounded and inline.

## Review (2026-10-13)

**Verdict:** Approve.

**Blockers:** none. **Important:** reporting-only tsx serialization defect parked
separately; production Node rendering and placement proof pass. **Nits:** none.

Bounded inline standalone-story review inspected schema/persistence consumers,
renderer diff, tests, and PDF evidence. Optional enum preserves existing stored
releases; conditional sibling ordering respects content ownership and existing
escaping/asset checks. No auth, outbound request, migration, crop-policy, or
unrelated-product behavior changes. Evidence covers missing/right/left and
no-photo inputs plus actual PDF placement/fit and unchanged This Hell default.
No foundation assertion was found invalidated; no documentation expansion is
needed merely to enumerate an optional input. No independent code reviewer ran;
visual verification used a vision-capable worker as required. Final refreshed
photo taste approval remains with campaign/operator, not this story's close.

Standard single bounded pass; no unresolved placement findings.
