---
id: "paz7gav4-earn-a-useful-bounded-idml-scribus-subset-before-building-the-library"
title: "Earn a useful bounded IDML/Scribus subset before building the library"
created: "2026-12-01T01:06:23Z"
updated: "2026-12-01T02:31:31Z"
workflow: "dev"
surfaces: ["code","press"]
stage: "implementing"
parent: "ee9v6pzv-bounded-idml-interchange-and-scribus-fidelity-gate"
kind: "story"
domain: ["press"]
hold: "Blocked pending positive licensed InDesign/IDML + reference PDF corpus pairs (see OPERATOR-GUIDE.md)"
---
## Intent

Design checkpoint 1 of [the feature](./ee9v6pzv-bounded-idml-interchange-and-scribus-fidelity-gate.md),
not a separate worker assignment. The evidence machinery is implemented; positive
fidelity evidence and any earned subset remain planned.

## Boundaries

- Use the parent's acquisition, build, repeat, time, output, and raster budgets; no broad parser investment or automatic provisioning.
- Require independently authored licensed baseline and edited-state IDML/PDF pairs. Never self-render a reference, repair inputs to conceal failure, or convert negative evidence into a pass.
- Leave checkpoints 2 and 3 unopened while positive evidence is absent or failed; the independent CSS/Typst path remains usable.

## Completed prerequisites

`press-kit-template-artifact-experiments`, `press-kit-template-artifact-contract`, and `press-kit-template-primitives-compiler` are complete historical prerequisites, not live migration dependencies.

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

## Acceptance

- **A1** Original negative input/reference/font hashes remain unchanged; reproduction
  report distinguishes import completion from failed fidelity.
- **A2** Independent positive source and prototype output pass page/frame/text/
  clipping/fill/repeat metrics and paired visual inspection twice on one exact
  build; reference input hash and permissions are recorded.
- **A3** Supported construct/build matrix and provenance manifest name what is
  excluded; no photo/crop, arbitrary transform, glyph-use or print claim.
- **A4** Native receipts are checked against actual PDF totals; logs/versions/settings
  and all source/reference/output hashes make the result replayable.

**If any required positive evidence is unavailable or fails within the bounded
attempts, stop blocked with measurements in this item.** Leave stage implementing,
leave checkpoints 2/3 unstarted, and halt full-epic autopilot for operator direction
if necessary. Do not close this checkpoint merely for discovering a failure.
A new source/build or broader budget requires an explicit revised gate. The
independent Typst/CSS path remains usable. The feasibility machinery now runs;
its current receipt is blocked because required positive evidence is absent.

## Implementation notes — checkpoint 1

Implemented the evidence-only gate machinery under
`scripts/experiments/press-templates/idml/`: `run.py` now records source/
reference/output hashes, Scribus executable identity, bounded export settings,
font inventory, Poppler/Pillow/platform versions, 150 dpi raster metadata and
bounded native logs. `import_probe.py` records the Scripter probe identity,
font preflight and settings exposed by the installed PDF exporter. The existing
four receipt regressions remain green.

Added `feasibility.py`, `feasibility.json`, `SUPPORTED.md`,
`fixtures/supported/manifest.json`, and `requirements.txt` pinned to
`Pillow==11.1.0`. The metric harness calls the artifact owner's
`inspectTemplatePdf`, Poppler bbox/text/raster tools and Pillow; paired-PNG
vision review is explicitly recorded as not established. The unchanged
negative corpus was run twice on the exact Scribus 1.6.6 build: both imports
completed 20 pages but failed fidelity, with A4→Letter deltas of +16.724 pt ×
−49.890 pt and first-page native frame displacement up to 396 pt (text frame
`+306,+396 pt`). No derived subset was needed; the writer prototype was not run because it
requires a positive source import. API unit tests passed (2103 tests).

## Blocker

This checkpoint remains `stage: implementing` and blocked. The operator must
provide both an independently authored, licensed, single-page baseline pair
and separately authored edited-state pair, each placed under
`scripts/experiments/press-templates/idml/fixtures/supported/` and registered
in `fixtures/supported/manifest.json`. Each pair must include the IDML hash
recorded at reference export, one-page PDF and hash, all asset/font byte hashes,
author/tool/export metadata, explicit license/redistribution permission,
independent-authorship confirmation, Letter or half-letter page declaration,
visible rectangle + editable text declaration, translated nonzero-local frame
evidence, and a disposable `prototype` plan naming the source story/
rectangle IDs, replacement plain text and canonical pageBox. An explicitly
selected operator-provisioned Scribus 1.7.3
binary/digest may be added to the gate, but is optional and is never downloaded
by this machinery.

Once both pair slots and metadata are complete, one bounded gate run can
preflight the carrier subset, import the baseline, perform the disposable
canonical XML prototype and compare baseline/edited source and references
within the recorded two-repeat budgets. Missing positive input is not a pass;
checkpoints 2 and 3 remain unopened.

### Path chosen (2026-09-08)

Operator will self-author both pairs via an InDesign trial at their station
(not an Adobe user otherwise; fetched/public pairs ruled out — no genuine
IDML+author-exported-PDF pairs exist publicly, the OFL static-font content
profile is bespoke, and the edited-state pair cannot be fetched by
construction). Exact authoring instructions committed at
`scripts/experiments/press-templates/idml/fixtures/supported/OPERATOR-GUIDE.md`
(Liberation Sans static TTFs pinned by hash; export-before-save-as pairing
order; Letter baseline + two-change edited state). Blocker unchanged until
the four files land.
