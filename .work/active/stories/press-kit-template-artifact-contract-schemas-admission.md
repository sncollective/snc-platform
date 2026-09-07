---
id: press-kit-template-artifact-contract-schemas-admission
kind: story
stage: done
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
primitive types. API-only admission, template-asset-snapshot.ts,
template-content-binding.ts, press-template-input-models.ts and error modules
follow the exact parent signatures and limits.

Admission requires caller approval of the exact snapshot digest, bounds and
validates a private directory with template.json, rejects unsupported carriers
without parsing, and serves copied verified bytes without reopening mutable
paths. AdmittedTemplatePackage exposes assetSnapshot and delegates readAsset to
that same port. createTemplateAssetSnapshot(metadata, providedBuffers) also
supports font-only resources with no source/content/variants/fixtures: reuse the
parent's asset/provenance schemas, 128-asset/128-KiB-metadata/8-MiB-file/32-MiB-total
bounds, immutable copies and exact asset-set digest recipe. That digest binds
caller rights claims, not legal approval or the full package approval digest.

prepareTemplateContent(mapping, rawBytes, trustedModels) is the sole pipeline:
bounded raw UTF-8 JSON token/forbidden-key/depth/node checks before domain Zod
strips anything -> trusted root validation/defaulting -> bounded finite JSON ->
RFC6901 projection -> canonical mapped hash. Return frozen bindings plus exact
raw inputSha256 and post-default/projection mappedInputSha256. No eval/prototype
access or schema/resource fetching. Press models live in the common API helper;
card tests provide a trusted model callback. Admitted Typst bytes remain inert; only the existing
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
- Preparation tests cover valid escapes/root/arrays, missing required vs optional,
  reserved pointer tokens and malformed raw JSON. Forbidden/escaped keys and
  deep/oversized unknown subtrees (including overwritten duplicate values) reject
  before a stripping validator runs. Defaults precede projection; whitespace and
  omitted-vs-explicit defaults change raw hashes but not equal mapped hashes.
  Bound invalid/oversized callback results and projection amplification.
- Distinguish malformed descriptor/request (INVALID_PACKAGE/INPUT_INVALID),
  well-formed unregistered model (ADAPTER_UNAVAILABLE), and known unavailable
  observation (UNSUPPORTED_REQUIREMENT); no source/downstream I/O on rejection.
- Asset factory tests use real licensed font-only buffers and a full package's
  assetSnapshot, proving identical asset-set digests independent of manifest
  approval, rights-claim/hash changes, exact inventory/quotas and metadata/input/
  returned-byte mutation isolation. Identity validation never grants legal rights.
- At implementation, run `bun run --filter @snc/shared typecheck`,
  `bun run --filter @snc/shared test`, `bun run --filter @snc/api typecheck`,
  and targeted `bun run --filter @snc/api test:unit` verification.

## Ordering

No sibling prerequisite. CSS evidence consumes these exact producer contracts;
no Typst, IDML or primitive implementation is required. Feature owner records
verification here and closes directly to done only after actual green proof.

## Implementation notes

Implemented units 1–2 in the shared and API layers:

- Added strict shared artifact schemas, bounded finite JSON, report observations,
  descriptor reference refinements, and the public shared re-export.
- Added `TemplateArtifactError` with the fixed reason/status map.
- Added immutable verified asset snapshots with extension/signature checks,
  metadata/byte quotas, asset-set digests, and fresh read copies.
- Added private-directory admission with lstat/O_NOFOLLOW identity checks,
  bounded inventory capture, raw-manifest/full-package approval digest binding,
  and delegated snapshot reads.
- Added requirement capability checks and the one bounded UTF-8 JSON/default/
  RFC-6901 projection/canonical-hash preparation pipeline, plus trusted Press
  input model adapters.
- Added focused schema, admission, snapshot, and content-binding tests, including
  the existing licensed Liberation Sans fixture for font-only snapshot coverage.

## Verification

- `bun run --filter @snc/shared typecheck` — passed.
- `bun run --filter @snc/shared test` — passed (24 files, 727 tests).
- `bun run --filter @snc/api typecheck` — passed.
- `bun run --filter @snc/api test:unit` — passed (130 files, 2074 tests).
