---
id: "22g7b95m-release-epk-preserve-editorial-crops-at-placement-derived-resolution"
title: "Release EPK: preserve editorial crops at placement-derived resolution"
created: "2026-12-01T01:06:34Z"
updated: "2026-12-01T02:31:31Z"
workflow: "dev"
surfaces: ["api","ui","press"]
stage: "backlog"
kind: "feature"
domain: ["press","content"]
hold: "Operator hold (2026-10-13): parked pending explicit operator resumption"
---
## Operator hold (2026-10-13)

This workstream is explicitly parked at `drafting`. Retain the confirmed
slot-ratio policy and consumable-margin input below, but do not dispatch
feature-design or implementation without operator resumption. The operator
prioritizes print-native framing over forcing the full repair into this
campaign's send window. A separately requested bounded, filter-off 3:2 hero
fit assessment is not permission to resume this feature.

## Brief

Correct the baseline solo release-EPK photo path so each usage has one
operator-approved editorial crop. Delivery may resample that selection but must
not silently reframe it. Derive raster requirements from the actual print
placement and declared print-resolution policy, rather than introducing a
mismatched intermediate aspect or an undersized delivery cap.

Campaign requested this focused scope after the operator retained the baseline
and declined GRID, ART, POSTER, LETTER, and dark-companion explorations. This is
not variant productionization or a redesign. Full-frame originals stay intact;
crop metadata remains content-owned. Final photo selection, credits, taste
approval, and sending remain campaign/operator responsibilities.

## Strategic decisions

- **Settled intent:** one authoritative editorial crop per usage; no silent
  subsequent composition decision by imgproxy fill or CSS cover. Proportionate
  resampling is allowed; neither preserving originals nor crop ownership means
  embedding unbounded full-resolution originals in every PDF.
- **Scope:** baseline solo EPK hero and body photo, with regression protection
  for other consumers of shared image helpers. No general template-picker UI,
  triptych redesign, or global press-image migration in this delivery.
- **Operator-confirmed policy (October 13):** option (a), slot-ratio-constrained
  cropping for edge-to-edge placement. This is an explicit answer, not inference
  from this campaign's accepted crops. General contain/padding is not the chosen
  alternative.
- **Operator design extension — consumable margins:** slots get bounded geometry
  give to absorb near-native aspect ratios without cropping, using available
  layout margin. The motivating example is this cycle's approximately 5.5%
  body-width mismatch. Beyond the allowed band, editorial crop selection applies.
  Feature-design must define the numerical tolerance, deterministic geometry and
  fit budget, how the resolved ratio reaches preview/crop selection, and what
  happens when slack is exhausted. The example is not an approved universal
  threshold. Slot adaptation must not reintroduce a silent downstream reframe
  after an editorial crop has been approved.
- **Per-release controls (operator, October 13):** choices that vary between
  releases should be explicit pipeline inputs rather than manual renderer edits.
  Body-photo side already has such an input; future design should address hero
  filter and ratio treatment at the same ownership boundary. This is design
  guidance, not authorization to implement those controls while the feature is
  parked. Interim declared render overrides must not be advertised as persisted
  release settings.
- **Nonbreaking emphasis (operator, October 13):** emphasized/accented phrases
  wrap as units, never across line boundaries. Template design must preserve
  this grouping (the motivating regression was red “Survived By” splitting
  across two lines). Fit verification must cover reflow from nonbreaking spans;
  do not silently shrink text, split the phrase, or drop copy to force a fit.
  An overlong phrase requires a surfaced fit/content decision. This joins the
  future template guidance; recording it does not resume the parked feature.
- **Body geometry is unresolved:** current body height follows support/credits
  content. A slot-constrained policy must address that variability explicitly;
  0.63:1 is provisional preview guidance, not a stable ratio contract. Do not
  silently fix its height, add padding, or let credits changes invalidate an
  approved composition.
- **Compatibility:** design must explicitly disposition absent crops and existing
  incompatible crop ratios. Do not silently rewrite published crop metadata or
  alter unrelated press products to make this release fit.

## Grounding

Current `apps/api/src/services/press-pdf.ts` solo hero requests 2294×1163,
then CSS places it in 528×288 CSS pixels (396×216pt, 11:6). The body requests
413×656, then cover-fills a 150px-wide, content-height-dependent bordered box.
The recorded baseline body box is 150×237.078125 CSS pixels. The body delivery
width alone is below 300ppi at that placement; higher-resolution uploads cannot
remove the renderer's delivery cap.

`apps/api/src/lib/imgproxy.ts` applies the persisted normalized source crop,
then a fixed-ratio `rs:fill` with the requested gravity. CSS cover may crop
again. An explicit crop therefore fixes an initial window, not the final visible
window. Matching a crop to the hero's intermediate ratio cannot eliminate the
later mismatch; matching the final frame ratio cannot eliminate the earlier
mismatch. Schema values are rounded to six decimals, so proof needs a justified
pixel-rounding tolerance rather than impossible exact floating-point identity.

The campaign's cycle-2 contract says to deliver full-frame originals, with crops
set content-side and cut by imgproxy. It establishes editorial ownership, not a
historical universal final-crop guarantee; the current operator clarification
supplies the stronger intent. Platform precedent is
`press-member-print-spec-aspect` (completed in Git history):
that completed correction removed a portrait → square → portrait intermediate
for member photos, but did not repair the EPK slots.

## Acceptance boundaries

- An approved explicit crop is preserved through image delivery and final PDF
  placement, within documented rounding tolerance, without distortion or a
  second unapproved crop. Aspect mismatch follows the selected policy visibly,
  rather than defaulting to another fill operation.
- Image delivery requirements derive from actual slot geometry and the declared
  print target (current intended guidance: 300ppi). Verify effective resolution
  from retained source pixels, delivered raster, and final placement; requesting
  a larger raster or upsampling is not proof of native detail. Insufficient
  source resolution receives an actionable, honest outcome.
- Resolve border/content-box dimensions and content-dependent body height. Do
  not replace today's detached magic numbers with another independent ratio
  table or let loading order choose body geometry.
- Preserve the baseline half-Letter page, content, theme, and single-page fit.
  Any necessary visible geometry change is surfaced for approval, not hidden
  under an image-pipeline fix.
- Prove crop fidelity with identifiable edge-marker images through the real
  image-processing and PDF path. Exercise off-center crops, differing original
  aspects, edge/full-axis selections, mismatch handling, and low-resolution
  inputs where they expose distinct failure modes. URL-string assertions alone
  do not establish final visible framing.
- Final evidence includes the 396×612pt PDF page, actual image placement and
  clipping, preserved marker boundaries, effective resolution, and one-page
  fit. Include representative credits-height variation and a representative
  campaign render. Use a vision-capable reviewer for visual claims; geometry
  checks alone do not establish a good composition.
- Shared-helper regression checks cover unaffected press consumers. Do not claim
  a universal final-crop guarantee for triptych or other products not qualified
  by this item.

## Simplification opportunity

Remove redundant crop stages and detached raster-size constants on this path.
Keep one template-owned geometry source used by rendering and evidence instead
of layering a new crop framework over the existing one. Reuse normalized crop
metadata and the image service where sufficient; no derived uploads, speculative
schema versions, or general template-system rewrite.

## Ownership, dependencies, and timing

Top-level feature; no implementation dependency on the drafting template-picker
feature. The existing image/renderer/evidence services are already available.
[Press-kit template picker and image specs](press-kit-template-picker-and-image-specs.md)
is a related future consumer, not a prerequisite or a substitute for this repair.
No dependency edges were added; the scope-time blocking query returned none.

Campaign's latest operator relay on **2026-10-13** parks this full repair and
requests a separate feasibility check for a bounded filter-off, full-frame 3:2
hero treatment with a shorter story and the accepted right-hand body crop.
No refreshed sheet is approved merely because a candidate rendered. If the
bounded treatment does not fit or cannot be qualified by October 15, pitches
proceed with linktree and the presser is deferred. There is no compressed
schedule commitment for this parked feature.

The confirmed aspect policy and consumable-margin requirement remain design
inputs for operator-authorized resumption. Shipping any bounded interim
variant neither closes this item nor establishes the general crop contract.

A separate time-sensitive request moves the baseline body photo from left to
right of the credits. The operator selected an explicit per-release input,
with omitted values preserving left-hand placement for existing releases.
Implementation is tracked by press-release-epk-body-photo-side; it does not wait
for this repair or settle the crop-policy choice. Campaign owns photo selection
and the release's placement value.

## Implementation touchpoints and next step

Direct-read grounding was sufficient; no exploratory fan-out or implementation
was performed during scope. Expected touchpoints:

- `apps/api/src/services/press-pdf.ts`
- `apps/api/src/lib/imgproxy.ts`
- Existing browser-PDF/reporting seams and tests as required by final-placement proof
- `apps/api/tests/services/press-pdf.test.ts`
- `apps/api/tests/lib/imgproxy.test.ts`
- `apps/api/tests/services/press-template-render.test.ts`

Next: await explicit operator resumption; then run feature-design in this item
with the confirmed slot-ratio policy and bounded consumable-margin requirement. No production code, campaign seed, stored
images, or deliverables changed by this scoping operation. Foundation
roll-forward is not needed for this bounded scope; update any affected standing
assertions with implementation.
