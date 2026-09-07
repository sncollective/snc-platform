---
id: press-kit-template-idml-interchange-feasibility
kind: story
stage: implementing
tags: [press, templates, media-pipeline]
parent: press-kit-template-idml-interchange
depends_on: [press-kit-template-artifact-experiments, press-kit-template-artifact-contract, press-kit-template-primitives-compiler]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Earn a useful bounded IDML/Scribus subset before building the library

Design checkpoint 1 of [the feature](../features/press-kit-template-idml-interchange.md),
not a separate worker assignment. All implementation remains planned.

## Work and evidence

Follow the feature's checkpoint-1 acquisition/build/attempt budgets and exact
fidelity metrics. Reproduce the unchanged hash-pinned 20-page negative case on
Scribus 1.6.6 with all four static Open Sans faces; preserve its A4/Letter and
clipped-geometry failure and font/provenance limitations. Existing run.py exiting
zero does not mean a pass.

Acquire at most one independently authored licensed positive single-page
Letter/half-letter text+rectangle pair, with exact export-time IDML hash,
reference PDF, matched static font assets and author/export provenance. It must
include a translated frame with nonzero local bounds; compare native/reference
page-relative geometry using the parent's localBox/rawTransform -> pageBox
convention, not raw local coordinates. Request
an independently referenced edited state for checkpoint 3 at the same time.
No self-rendered reference, input repair or typography claim from the existing
Minion/Open Sans mismatch. Derived corpus diagnostics retain source content and
original reference pages unchanged and record their derivation explicitly.

Only after positive import, try one disposable narrow canonical-XML writer
prototype. At most two builds (1.6.6 and deliberately selected, separately
operator-provisioned 1.7.3), two repeats per fixed case/build, 20-minute active
budget; obey per-process/output/raster caps in the feature. No automatic
provisioning, broad parser library, alternate engine or SLA parser.

Planned files under scripts/experiments/press-templates/idml: extend run.py and
import_probe.py; add feasibility.py, feasibility.json, SUPPORTED.md and
fixtures/supported/manifest.json. Freeze supported fields/scaffold hashes and
passing build only from successful positive source AND prototype comparisons.
Reuse the artifact owner's inspectTemplatePdf for actual PDF geometry. Prototype
scripts remain fixture evidence, not production native execution or containment.
Prototype canonical output uses local (0,0) frame bounds and page-origin-adjusted
translation; source and output must match the same independent reference without
double translation. Preserve the source/reference pair rather than manufacturing
matched coordinates or weakening the gate.

## Acceptance and hard stop

- [ ] Original negative input/reference/font hashes remain unchanged; reproduction
  report distinguishes import completion from failed fidelity.
- [ ] Independent positive source and prototype output pass page/frame/text/
  clipping/fill/repeat metrics and paired visual inspection twice on one exact
  build; reference input hash and permissions are recorded.
- [ ] Supported construct/build matrix and provenance manifest name what is
  excluded; no photo/crop, arbitrary transform, glyph-use or print claim.
- [ ] Native receipts are checked against actual PDF totals; logs/versions/settings
  and all source/reference/output hashes make the result replayable.

**If any required positive evidence is unavailable or fails within the bounded
attempts, stop blocked with measurements in this item.** Leave stage implementing,
leave checkpoints 2/3 unstarted, and halt full-epic autopilot for operator direction
if necessary. Do not close this checkpoint merely for discovering a failure.
A new source/build or broader budget requires an explicit revised gate. The
independent Typst/CSS path remains usable. No feasibility verification has run
as part of this design pass.
