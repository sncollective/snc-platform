---
id: press-kit-template-primitives-compiler-typst
kind: story
stage: implementing
tags: [press, templates, media-pipeline]
parent: press-kit-template-primitives-compiler
depends_on: [press-kit-template-primitives-compiler-source-and-css]
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Deterministic Typst numeric projection

Implement `projectPressPrimitivesToTypst` against the frozen numeric source. Its
exact return is `{ target: "typst"; text: string }`; `text` contains stable,
ordered point definitions for the Letter/half-letter page dimensions and the
nine `snc_print_*` spacing values named by the parent. It contains no version
label, color/font data, content width, article/image geometry, frame geometry,
layout IR, or metadata/timestamps.

The producer/consumer boundary is small: the shared projector produces Typst
source text; a Typst fixture imports that generated text and uses the
`snc_page_*` and `snc_print_*` names. Font files and provenance stay with the
artifact contract and execution/containment stays with the Typst feature.

Add a new temporary CLI/probe fixture that imports the generated definitions
and actually compiles a minimal page. Do not rewrite the frozen experiment's
source fixture or historical evidence hash. Assert diagnostics and page
geometry, alongside byte-identical repeated projection tests. A string snapshot
alone is not sufficient. Do not emit a PDF from the shared module and do not
claim production WASM/CLI equivalence.

Acceptance evidence:
- [ ] Repeated calls are byte-identical and contain only earned numeric
  definitions.
- [ ] The existing CLI/probe harness compiles an imported generated definition.
- [ ] Template-specific content/article/image values remain fixture-owned.
- [ ] No artifact-contract schemas, font substitution, or execution ownership
  enters shared code.
