---
id: press-release-epk-body-photo-side
kind: story
stage: implementing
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
