---
id: press-kit-template-artifact-contract-contract-proof
kind: story
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-artifact-contract
depends_on: [press-kit-template-artifact-contract-css-evidence]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Actual PDF inspector and integrated CSS contract proof

## Design checkpoint

Verify admission -> prepareTemplateContent (bounded raw-byte checks, trusted
model-root validation/defaults, bounded finite result, RFC6901 projection and
mapped hash) -> trusted CSS preparation -> print layout -> actual PDF inspection
-> report. The earlier pdf-inspection
checkpoint already owns the real helper/dependency; this checkpoint consumes
it rather than completing a previously mocked production import. No dependency is installed and no implementation test is claimed by
this design checkpoint.

Use PDFDocument.load/getPageCount/getPages and page.getMediaBox/getCropBox/
getRotation().angle, verified against published package declarations during
design. Check byte bound before copying/parsing; reject invalid/encrypted,
over-page-limit or invalid geometry. No regex PDF parser. Bounds do not claim
hard containment of Chromium or in-process parsing.

## Acceptance evidence

- Retain the earlier inspector's actual multi-page/media/crop/rotation/rejection
  tests; exercise that same implementation in the integrated boundary.
- Real Chrome + real inspector integration covers normal fit, equal-character
  differently wrapping text, deliberate overflow, print-only resource/image
  failure, layout-only, requested-page/CSS-px/PDF-pt distinctions and live-page
  web pagination. Letter is 612x792pt; EPK is 396x612pt.
- At least one retained-head integration uses actual app web assets and existing
  library/press fixture setup, not only a synthetic head.
- Replace current integration/library.test.ts page/MediaBox regex checks with
  real inspection, retaining unrelated useful assertions.
- Existing routes/press.test.ts public policy/auth/error regressions remain.
  Final bundle gates: `bun run --filter @snc/shared typecheck`,
  `bun run --filter @snc/shared test`, `bun run --filter @snc/api typecheck`,
  `bun run --filter @snc/api test:unit` and
  `bun run --filter @snc/api test:integration` (no shared build script).
- Fixtures supply raw PressContent/ReleaseOneSheet-root UTF-8 bytes and required
  content/release bindings at pointer "", never wrapper input envelopes. Shared
  preparation supplies exact raw inputSha256 and post-default/projection
  mappedInputSha256; equal semantic inputs with different raw spelling/default
  presence prove the distinction through the real CSS path.
- Reports carry engine/build/input provenance and explicit unavailable glyph/font
  and resource-byte observations. Repeat checks compare layout, not raw PDF bytes.

## Ordering and boundary

Depends on css-evidence. This is the integrated acceptance checkpoint, not a
separate feature review. Real tooling absence fails verification rather than
passing via a skip. Typst's future contained adapter must inspect inside its
protected boundary; this checkpoint claims no production hard-limit proof.

## Implementation notes

Added `apps/api/tests/integration/template-artifact.test.ts` as a real
Chromium/real `inspectTemplatePdf` contract proof. Each synthetic render admits
an operator-approved private `mkdtemp` package with the exact empty-root press
binding, then exercises raw PressContent or ReleaseOneSheet bytes through
preparation, trusted CSS, print layout, PDF serialization, inspection, and
schema validation. A controlled ephemeral `node:http` head serves CSS, the
licensed Liberation Sans experiment fixture, and image responses; it also
provides deliberate broken-image, print-only failure, and live multi-page
cases. The suite covers normal Letter output, equal-character narrow/wide
measured body heights, overflow rejection with no output, layout-only
measurement, half-Letter EPK geometry, web-pagination, raw-vs-mapped hash
identity, repeat-run geometry/decision determinism, and a retained real-app
page check.

`library.test.ts` now uses `inspectTemplatePdf` for its retained-head page
count and MediaBox/CropBox assertions while retaining image-content checks.

## Implementation discovery

The first integrated equal-wrap assertion exposed that the prepared one-sheet
HTML marked only the fixed sheet root, so the report had no independently
measurable body region. The minimal seam fix adds the stable `story` region
marker to the horizontal and vertical one-sheet About sections; it changes no
render policy or output markup semantics and lets the real browser report
capture actual text-wrap height. Live-page requests deliberately omit `fit`
from required observations because web pagination correctly reports
`fit: not-applicable`; all supported requested observations still fail closed
if unavailable. No production hard-containment claim was added.

## Verification

| Command | Result |
|---|---|
| `bun run --filter @snc/shared typecheck` | PASS |
| `bun run --filter @snc/shared test` | PASS — 24 files, 727 tests |
| `bun run --filter @snc/api typecheck` | PASS |
| `bun run --filter @snc/api test:unit` | PASS — 132 files, 2,089 tests |
| `bun run --filter @snc/api test:integration` | PASS — 13 files, 66 tests |

The integration run used the available real Chromium (reported in each
contract report) and actual PDF inspection; no browser or inspector mocks were
introduced.
