---
id: press-kit-template-artifact-contract-css-evidence
kind: story
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-artifact-contract
depends_on: [press-kit-template-artifact-contract-pdf-inspection]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Source-bound CSS preparation and actual per-call evidence

## Design checkpoint

Implement parent unit 3 in new `apps/api/src/services/press-template-render.ts`
and existing press-pdf.ts/browser-pdf.ts/press-template-registry.ts. Use the
parent's exact planned request/context, preparation and capture signatures.
This is not a new HTTP endpoint or worker; all production interfaces are planned.

The reporting request carries inputJson:Uint8Array containing the raw model root.
After requirements/context preflight, use prepareTemplateContent with the common
PRESS_CONTENT_INPUT_MODEL or PRESS_RELEASE_INPUT_MODEL. Its bounded raw checks
precede root validation/defaults, bounded finite JSON, projection and mapped hash;
never pre-parse or revalidate/default binding values in this adapter. Band/live
requires exactly content at pointer "", required:true, schemaId press-content;
release requires release at pointer "", required:true, schemaId press-release.
The reporting service validates actor/content and all image authorization before
metadata/storage preparation. Registry-bound trusted preparation provides actual
selection/truncation/fallback evidence and options. Instrument the real branches
and existing fit calculations, with per-call capture rather than duplicated
planner logic or a global sink. Retained-head platform HTTP resources are not
package files or package-authorized network destinations.

## Acceptance evidence

- All CSS descriptors/fixtures use the exact required empty-root mapping and raw
  model-root bytes, not content/release input envelopes. Assert both displayed
  descriptor forms; reject non-root/optional/additional bindings. Shared defaults
  and raw/mapped hashes survive unchanged; unregistered schemaId is
  ADAPTER_UNAVAILABLE, malformed mapping/input is INVALID_PACKAGE/INPUT_INVALID,
  and known unavailable observations are UNSUPPORTED_REQUIREMENT.
- Existing public PDF exports, route auth/errors and registry render identities
  remain; live-page one-pager retains web-pagination rather than forced one-page.
- Regression cases preserve caps, word truncation, pinned density, EPK mode/body
  selection and actual triptych-to-solo/image fallback. Report raster targets
  describe the branch that rendered, not a separately computed plan.
- New boundary rejects foreign member/release-photo keys and denied library use
  before dimension/download calls; manifest/input URLs cannot navigate the browser.
- Browser tests prove print-media readiness precedes measurements, layout-only
  still typesets, overflow/asset failures return evidence without output, and
  concurrent reports/cleanup do not leak across requests.
- Profile records existing 30s browser deadline and two shared pages honestly;
  no claimed hard CPU/memory/process-tree or network isolation guarantee.
- Required observations fail closed; actual glyph use/resource bytes stay
  not-observed. Actual print-DOM identity is distinct from requested/mapped input.

## Ordering

Depends on the implemented pdf-inspection producer (and transitively the
schemas/admission checkpoint). Unit fault injection may mock it, but the module
must exist and pass its real tests before this consumer closes. Integrated
real-Chromium proof belongs to the next checkpoint.

## Implementation notes — css-evidence (2026-09-07)

Implemented the source-bound CSS preparation/reporting seam without changing
route or public PDF renderer behavior. Registry entries now carry preparation
functions beside the unchanged render identities. Preparation records actual
selection, truncation, EPK mode/fallback, and image outcomes from the rendering
branches, uses per-call member-dimension memo state, and bounds triptych source
reads with the existing image reader.

The reporting browser path is per-call and structured: it captures browser
version, print-DOM identity, print-media layout/fit, marked image geometry,
and sorted request/resource failures while intentionally identifying blocked
scripts. It performs a second asset settle after print-media activation and
skips only PDF serialization in layout mode. The reporting service validates
exact press mappings, context/origin, descriptor/caller requirements, all
image references before metadata/storage preparation, and assembles complete
reports with the fixed `trusted-css-existing` profile. Glyph use and resource
bytes remain explicitly not-observed; PDF geometry is supplied by the
implemented inspector.

## Verification

- `bun run --filter @snc/api typecheck` — passed
- `bun run --filter @snc/shared typecheck` — passed
- `bun run --filter @snc/api test:unit` — passed (132 files, 2,089 tests)
