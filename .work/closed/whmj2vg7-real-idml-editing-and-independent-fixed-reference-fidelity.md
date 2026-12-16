---
id: "whmj2vg7-real-idml-editing-and-independent-fixed-reference-fidelity"
title: "Real IDML editing and independent fixed-reference fidelity"
created: "2026-12-01T01:06:33Z"
updated: "2026-12-16T16:24:01Z"
workflow: "dev"
surfaces: ["code","press"]
stage: "withdrawn"
parent: "ee9v6pzv-bounded-idml-interchange-and-scribus-fidelity-gate"
kind: "story"
domain: ["press"]
depends_on: ["xhfd704v-immutable-bounded-idml-carrier-and-source-owned-inspection"]
---
Design checkpoint 3 of [the feature](../closed/ee9v6pzv-bounded-idml-interchange-and-scribus-fidelity-gate.md).
One feature owner carries this with the preceding checkpoints. All paths/APIs
remain planned; no implementation or native verification is claimed by design.

## Work

Implement planned apps/api/src/services/idml-writer.ts and the exact
writeIdmlTemplate/IdmlWritePlan/IdmlWriteReceipt/IdmlFidelityEvidenceSchema
interfaces in idml-interchange.ts. The feature defines supported fields and
rejection/preservation semantics; checkpoint 1's earned matrix may narrow them,
not silently broaden them.

Consume the primitive owner's point dictionary by reference and the artifact
owner's TemplateAssetSnapshot/asset rights. writeIdmlTemplate accepts that port,
not AdmittedTemplatePackage; createTemplateAssetSnapshot(metadata, buffers) permits
real font-only resources without source/content/variants/fixtures, and a full
package can supply its assetSnapshot. Reuse producer quotas/digest/copy rules and
TemplateAsset/TemplateAssetProvenance schemas; rights remain caller claims checked
before consumption, not factory-issued legal approval. Receipt assetSnapshotDigest
means the verified asset set, not full package approval. Frame composition and XML
belong to this writer; no shared font/color/version/fixture-layout additions. Require
complete valid IDs/fonts and a matching source hash, change actual text/geometry,
retain source-owned styles/swatches and proven scaffold bytes, escape XML safely,
write deterministic bounded ZIP and re-inspect against the intended plan.
Seed plan.frames via projectIdmlInspectionToPlanFrames; each pageBox is relative
to the physical page top-left. Write local bounds/PathPoints at (0,0) and translate
by page origin + pageBox origin once, never retaining the old frame translation.
Return no partial artifact on failure. Unobserved arbitrary-output fidelity stays
not-observed in the write receipt; do not invent a render report or execution profile.

## Acceptance evidence

- [ ] Changed text and rectangle geometry produce valid non-no-op IDML, survive
  actual read/write/read, retain exact resource hashes and escape special text.
  Unsupported constructs, missing rights/font bindings, invalid plans and limits
  fail visibly with no output.
- [ ] The parent's nonzero-local/translated-frame/nonzero-page-origin example
  survives helper -> write -> reinspection/helper with identical pageBox and
  canonical zero-local output. Unsupported rotations/shear/scale/groups cannot
  convert to writable plan frames. Native baseline/edited-state proof includes
  the independent source's translated nonzero-local frame, not only generated XML.
- [ ] Real licensed font-only snapshot and reuse of full-package.assetSnapshot
  both write successfully; no phantom template is needed. A direct factory copy
  of the full inventory matches its admitted assetSnapshotDigest; the font-only
  subset has a separate digest. Rights/hash/inventory/quotas fail
  visibly, caller/readAsset mutation cannot affect captured resources, and the
  digest never stands in for legal or full-package execution approval.
- [ ] Original negative corpus remains unchanged and negative/unsupported.
- [ ] Baseline and independently referenced edited-state writer outputs pass
  the feature's native/reference metrics twice on the exact checkpoint-1 build;
  record source/reference/output/font hashes, export settings and residual limits.
  Opening alone and own-reader round-trip alone are insufficient.
- [ ] apps/api/tests/services/idml-interchange.test.ts and new integration/
  idml-interchange.test.ts exercise actual library/asset snapshot/PDF inspection.
  API typecheck, test:unit, test:integration and the explicit native feasibility
  command pass. Missing native tools or required reference inputs block proof,
  never create a green skip.
- [ ] Extend evidence/README and the domain docs only where their supported-subset
  assertions need reconciliation; preserve historical provenance and exclusions.

No native production preview, arbitrary imported source execution, SLA parser,
public endpoint or games/prepress work. Production-native execution would require
an explicit dependency on the Typst-owned verified containment foundation and a
newly proven Scribus profile/protocol/report alignment; local Scribus is not that
foundation. Feature closes only after all three checkpoints and integrated review;
an unresolved fidelity gate may stop full-epic autopilot.
