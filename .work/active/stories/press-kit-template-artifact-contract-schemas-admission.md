---
id: press-kit-template-artifact-contract-schemas-admission
kind: story
stage: implementing
tags: [press, templates, media-pipeline]
parent: press-kit-template-artifact-contract
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-07
updated: 2026-09-07
---

# Package schemas, reviewed snapshot and safe binding

## Design checkpoint

Implement units 1–2 of parent feature press-kit-template-artifact-contract.
This is a design checkpoint for the cohesive feature owner, not an independent
worker assignment. No code exists from this design pass.

Planned shared owner: `packages/shared/src/template-artifact.ts` with named
Zod schemas/inferred types for descriptor, assets/provenance, mapping,
requirements/profile and observations/report. Shared must not import Node or
primitive types. API-only admission, content binding and error modules follow
the exact parent signatures and limits.

Admission requires caller approval of the exact snapshot digest, bounds and
validates a private directory with template.json, rejects unsupported carriers
without parsing, and serves copied verified bytes without reopening mutable
paths. RFC6901 mapping operates on bounded JSON, never eval/prototype access or
schema/resource fetching. Admitted Typst bytes remain inert; only the existing
source-bound CSS adapter is initially executable. Source revision is an author
label; Typst requires an exact engineVersion (measured WASM 0.14.2, not JS 0.7.0).
The Typst owner defines its fixed ABI/hook and rejects unsupported engines before
execution. Built-ins report the current server build, not author-revision equality.

## Acceptance evidence

- Schema tests reject declaration-as-observation and unsupported observed glyph
  use/resource bytes; card-shaped declarations/binding work without a renderer.
- Temporary-directory tests cover approval/hash/path/symlink/hardlink/special-file,
  missing/extra/mutation and byte/count boundaries, with no unvalidated reopen.
  Use private 0700 mkdtemp children of root-owned sticky /tmp; accepted owners
  are service UID/root. Ordinary ancestry cannot be group/world writable; test
  0775 ancestry rejection and the narrow sticky-parent exception explicitly.
- Requirement checks union caller+descriptor requirements and reject unavailable
  guarantees/observations, including PDF-required with layout-only mode. Earlier
  admission directory/hash reads are allowed; invalid render requirements must
  prevent downstream content authorization/metadata/storage and browser I/O.
- Mapping tests cover valid escapes/root/arrays, missing required vs optional,
  reserved prototype tokens, invalid pointers and bounded malformed JSON.
- At implementation, run `bun run --filter @snc/shared typecheck`,
  `bun run --filter @snc/shared test`, `bun run --filter @snc/api typecheck`,
  and targeted `bun run --filter @snc/api test:unit` verification.

## Ordering

No sibling prerequisite. CSS evidence consumes these exact producer contracts;
no Typst, IDML or primitive implementation is required. Feature owner records
verification here and closes directly to done only after actual green proof.
