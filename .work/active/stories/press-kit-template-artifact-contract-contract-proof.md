---
id: press-kit-template-artifact-contract-contract-proof
kind: story
stage: implementing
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
