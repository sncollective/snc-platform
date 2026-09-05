# Session note — press template registry shipped locally (2026-09-05)

## Run boundary

The operator asked to pick up ready work under press-kit-template-integration.
They explicitly approved the domain toolchain/Scribus docs and epic as design
anchors in place of the queue driver's absent VISION/SPEC files. No global
workflow config was changed. All commits are local; no push or deployment.

## Completed

`press-kit-template-registry` is done, retained under its active parent.
Design: 873136b. Implementation: ae9ac44. Review: d336244.

- API registry: `apps/api/src/services/press-template-registry.ts`.
- Four products preserved: band sheet (two orientations), release sheet,
  release EPK, and live-page one-pager with its separate pagination policy.
- Existing routes dispatch through typed renderer references. Templates still
  own layout and planned image-target calculations; no new public catalog,
  capacity/report API, package ingestion, web UI or token migration.
- Planned target ratios describe requested raster dimensions, not nominal
  web-slot ratios or measured physical page boxes. Capacity remains explicitly
  unmeasured registry guidance/declarations.

Verification: API build/typecheck; 2,063 API unit tests; 56 integration tests
(the pre-change baseline also passed 56). Host repeated typecheck and the
85 focused tests. One standard fresh Astra review found no material blocker
and independently compared pre/post renderer behavior across 313 fixtures
with mocked infrastructure and real QR generation. That is renderer seam
equivalence, not 313 real-browser screenshot certifications.

## Review follow-ups

Parked `idea-press-planner-boundary-hardening` (54dbc4d): selection caps and
EPK body-photo indices remain duplicated between planner and renderer, and
planner ownership/validated-input preconditions must be explicit before new
callers can trigger dimension I/O. Current public rendering is unchanged;
these findings did not block the registry. The review record also preserves
fallback semantics: plans may include omitted assets, and a broken triptych
may render a different solo target. The future report must observe execution.

## Remaining blocker and next entry

The artifact-experiments feature remains drafting with a durable blocker
(6c56a18). A bounded SNC checkout and recipe-source search found no native
SLA, IDML, Typst examples or working generator/Scripter recipe. This is not
a claim about the operator's other files or machine.

Need access to a permitted disposable copy of the working native SLA,
spreadsheet/sample input, generator/Scripter recipe, fonts/images and actual
Scribus version. A representative licensed IDML plus authored reference PDF
is also required and may be operator-supplied or separately sourced. A small
Typst example can be authored during implementation. Do not substitute a toy
and claim it validates the working native flow.

Start feature-design on `press-kit-template-artifact-experiments` when the
inputs are available. Registry completion alone does not unlock the contract
or primitives: both still depend on the experiment evidence. The epic stays
implementing; all other children are drafting. Final aggregate completion
review is not applicable while that blocker remains.
