---
id: press-template-idml-probe
kind: story
stage: implementing
tags: [press, templates, media-pipeline]
parent: press-kit-template-artifact-experiments
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-06
updated: 2026-09-06
---

# Representative IDML/reference-PDF fidelity evidence

## Checkpoint

Acquire one modest real IDML document explicitly paired with its author's
reference PDF and required assets. Preserve the source URL/ref, file hashes,
license/permissions and any font redistribution exceptions in an experiment
fixture manifest. Do not build or adopt a general importer before inspecting
this material. Use the installed native import surface to measure supported
geometry, typography/images and failures against that reference, not a PDF
we generated ourselves and then declared authoritative.

## Blocker (2026-09-06)

No suitable explicitly paired and licensed source was located in a bounded
public lookup. SimpleIDML at f72114d42c0def3cbe0e52b2733f9e18cdda44fd contains
IDML fixtures and module1.pdf, but no explicit corresponding module1.idml;
pairing and Adobe font/media redistribution rights are not established.
This near-match is not an accepted fixture. Need operator-provided material
with permission or a public source whose pairing and rights can be verified.
The independent Typst checkpoint may proceed while this remains blocked.

## Acceptance

- Record actual source pairing/provenance and the permission to retain each
  necessary input; represent unavailable fonts/assets honestly.
- Run a bounded native import/output comparison with exact build/settings and
  an authored reference PDF. Opening a file alone is not a fidelity result.
- Record geometry/text/image/crop and missing-resource findings, unsupported
  constructs, and the supported subset warranted by the example.
- Do not copy games-specific exporter code, claim full IDML round-trip support,
  or treat missing input as a successful negative experiment.

## Lifecycle

This child remains implementing but blocked until the source prerequisite is
satisfied. Verified checkpoint completion goes directly to done; parent feature
review handles the integrated evidence. No separate child-story review.
