---
id: press-kit-template-artifact-contract-pdf-inspection
kind: story
stage: implementing
tags: [press, templates, media-pipeline]
parent: press-kit-template-artifact-contract
depends_on: [press-kit-template-artifact-contract-schemas-admission]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Implement the actual PDF inspection producer

Implement parent unit 4's `apps/api/src/services/template-pdf-inspection.ts`
using the exact planned pdf-lib@1.17.1 dependency and shared geometry/error
contracts. This producer lands before the CSS reporting path imports it;
do not close that consumer against a mocked nonexistent module.

Check the byte bound before copying/parsing. Read actual page count, media box,
effective crop box and rotation with the verified PDFDocument/PDFPage APIs.
Reject malformed/encrypted/oversized/over-page-limit/nonfinite output and keep
requested page, CSS geometry and emitted PDF points distinct. This helper is
for bounded generated PDFs, not a hostile arbitrary-PDF renderer or hard
resource-containment proof.

Acceptance evidence:
- Actual pdf-lib-generated fixtures cover page count, media/crop origins,
  quarter-turn rotation and required rejection paths; no regex parser.
- API typecheck/unit tests pass with a real exported inspector implementation.
- The CSS consumer can import this producer without a stub; full real-Chromium
  integration remains the contract-proof checkpoint.

Design only. One feature owner carries this checkpoint and its consumers;
verified implementation advances it directly to done, never independent review.
