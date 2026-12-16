---
id: "xhfd704v-immutable-bounded-idml-carrier-and-source-owned-inspection"
title: "Immutable bounded IDML carrier and source-owned inspection"
created: "2026-12-01T01:06:33Z"
updated: "2026-12-16T16:24:14Z"
workflow: "dev"
surfaces: ["code","press"]
stage: "withdrawn"
parent: "ee9v6pzv-bounded-idml-interchange-and-scribus-fidelity-gate"
kind: "story"
domain: ["press"]
depends_on: ["paz7gav4-earn-a-useful-bounded-idml-scribus-subset-before-building-the-library"]
---
Design checkpoint 2 of [the feature](../closed/ee9v6pzv-bounded-idml-interchange-and-scribus-fidelity-gate.md).
**Do not start until checkpoint 1 earns a positive supported subset.** A completed
negative experiment, parser rejection or opening a file does not satisfy that gate.

## Work

Implement the feature's exact inspectIdmlArchive/IdmlSnapshot/IdmlInspection/
IdmlInterchangeError boundary in planned apps/api/src/services/idml-interchange.ts,
idml-carrier.ts and idml-subset.ts. Import artifact asset/provenance schemas by
reference; this snapshot is not AdmittedTemplatePackage and never enters directory
admission as an archive exception. No public endpoint or executable/native adapter.

After the gate, declare the verified exact yauzl/yazl/saxes/crc-32 versions and
TypeScript packages in apps/api/package.json and bun.lock; never rely on transitive
CRC exports. Use streaming ZIP reads, independent CRC, local/central consistency,
strict paths and mode/duplicate checks. Implement all concrete compressed/expanded/
entry/count/ratio/UTF-8/XML depth/node/text quotas in the feature, with early abort,
no filesystem extraction and no network/font/image resolution. Structural limits
are not hard CPU/memory/process containment.

Inventory localBox and rawTransform separately for pages/frames, raw spread
transforms, group/page ownership, stories/styles/swatches/fonts and inert Links.
Use the parent's exact pt/x-right/y-down, GeometricBounds and affine composition
convention; never label transformed/local bounds as page-relative interchangeably.
Implement projectIdmlInspectionToPlanFrames(snapshot) in idml-subset.ts: earned
single-page subset, identity page/spread and ungrouped translation-only frames;
subtract page origin once to return plan pageBox values. Unsupported transform/
group cases return UNSUPPORTED_SUBSET; ambiguous pageId stays null plus an issue.
Only the earned explicit construct/scaffold matrix is writable; unknown semantics
are reported and prohibit writing rather than being silently dropped/preserved.
Freeze inspection/private captured bytes and return copied entries. Preserve
source identity and inherited archive provenance without fabricated asset rights.

## Verification

Add apps/api/tests/services/idml-interchange.test.ts using actual ZIP/XML libraries.
Cover real expansion/header lies/CRC/aliases/symlinks/overlaps/traversal/unsupported
carrier features, XML DOCTYPE/entities/UTF-8/namespaces/quotas, reference integrity,
unknown constructs, snapshot mutation and cancellation cleanup. Include the real
negative corpus as inspectable declarations with unsupported issues, not writable
proof. The positive fixture is actually writable; reject-all does not pass.
Exercise nonzero frame-local origin plus translation and nonzero page origin
against the parent's numerical example; reject scale/rotation/shear/group and
ambiguous-page conversion rather than returning plausible false page coordinates.

API typecheck and test:unit must pass; run shared typecheck/test for imported
contract validation. No parser mocks or success inferred from string snapshots.
Record implemented APIs, actual dependency identities and evidence before advancing
this child directly to done. The feature remains the integrated review bundle.
