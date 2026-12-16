---
id: "jqa4j280-press-kit-template-integration-platform-lane"
title: "Press-kit template integration (platform lane)"
created: "2026-12-01T01:06:22Z"
updated: "2026-12-16T16:11:29Z"
workflow: "dev"
surfaces: ["api","ui","press"]
stage: "done"
kind: "epic"
domain: ["press","content"]
---
## Intent

This epic plans the machinery beneath the press-kit products: a declarative
registry for the existing CSS/Chromium lane; a bounded native-artifact
experiment; a smallest-proven design-primitives subset; a trusted template
package admission core; a Typst execution adapter; and a separate IDML
interchange/fidelity lane. The existing CSS/Chromium renderer remains the
production lane while the native experiment establishes what is actually
portable. There is no site migration before that evidence exists.

The package boundary between this platform lane and the separate Typst
authoring project is a provisional, domain-neutral descriptor plus observed
render evidence. A reviewed, operator-installed package may declare source,
content mapping, assets, capabilities, fixture evidence, and previews. An
execution adapter must produce a distinct per-render report describing what
actually happened. The admission core is trusted first; engine-specific
execution is integrated by the Typst adapter only after the contract is
usable against the existing CSS adapter. The contract does not require Typst
production or IDML support to be accepted.

## Boundaries

- Keep the existing CSS/Chromium renderer as the production lane; native portability claims require independent evidence.
- Keep picker and programmatic-surface work as top-level siblings rather than manufacturing parent ordering.
- Trusted package admission remains separate from engine execution; imported declarations never become render evidence by themselves.
- Do not add a bespoke SLA parser/writer, universal layout IR, card engine, public IDML endpoint, production native preview, or commercial-print certification to this epic.
- Table-games production and the deferred font/color/archive/commercial-print arcs remain outside this implementation scope.

## Acceptance

- **A1 — Registry (complete):** `press-kit-template-registry` declaratively inventories the four products, variants, capabilities, planned targets, and unmeasured capacity declarations while preserving output and selection/truncation policy.
- **A2 — Experiments (complete):** `press-kit-template-artifact-experiments` supplies bounded native Scripter/SLA, MCP-increment, IDML-fidelity, and Typst evidence without upgrading negative evidence into support claims.
- **A3 — Artifact contract (complete):** `press-kit-template-artifact-contract` delivers the provisional descriptor, reviewed/trusted admission, input pipeline, resource snapshots, distinct render reports, and CSS-adapter contract proof.
- **A4 — Primitives (complete):** `press-kit-template-primitives-compiler` emits the small proven numeric CSS/Typst/IDML subset without introducing a universal layout model.
- **A5 — Typst (complete):** `press-kit-template-typst-track` supplies the contained, measured Typst adapter using the frozen contract and primitives.
- **A6 — IDML (withdrawn per operator direction):** `ee9v6pzv` and its three child items (`paz7gav4`, `xhfd704v`, `whmj2vg7`) were withdrawn with an explicit pickup trigger: house CSS/Typst stays for default kits and PoCs while bespoke band identity moves to band color palettes, custom print PDF overrides, and designer-friendly asset kits. Reopen only if a real creator/operator workflow requires programmatic InDesign/Scribus round-trip editing AND independently authored licensed IDML + reference PDF corpus pairs are supplied.
- **A7 — Aggregate closure (complete):** A1–A5 shipped and passed their closing gates; A6 was deliberately withdrawn by the operator, leaving all epic descendants closed.

## Strategic decisions

- **Sibling, not parent**, of `press-kit-template-picker-and-image-specs`
  and `press-kit-programmatic-surface`. They remain top-level work with their
  own briefs; real producer dependencies point those consumers at the artifact
  contract rather than faking ordering through this epic.
- **Experiments precede portability claims.** The first evidence deliverable
  uses an operator-supplied working native SLA plus
  scribus-generator/Scripter recipe (with disposable copies), representative
  licensed IDML and authored reference PDF/assets, and a small Typst source.
  The native Scripter baseline runs first, MCP is evaluated only for its
  incremental value, and IDML fidelity is measured separately.
- **Avoid a bespoke SLA parser/writer for now.** Revisit only for a concrete
  required operation that Scripter cannot support. The native `.sla` remains an
  opaque input to the Scripter/MCP experiment; the platform does not claim an
  SLA interchange surface. The operator's board-game production stays outside
  the platform and supplies design constraints, not platform code.
- **The trusted core is separate from execution (approved 1A).** Admission is
  private directory+JSON, reviewed/operator-installed only, with bounded
  paths/files/bytes, no symlinks and verified identities. Outer ZIP/XML carriers
  are rejected rather than parsed; specialized IDML handling belongs to its
  own feature. Only source-bound trusted CSS adapters execute initially with
  their honestly described existing profile. Hard CPU/memory/process-tree
  containment belongs to the Typst execution feature inside this epic and must
  be verified before imported executable source can run. No package can grant
  its own approval, network access or stronger enforcement capability.
- **Report scope is approved 2C.** Measure DOM fit/geometry, selection/fallback
  and asset-readiness/failures, plus actual PDF page count/media/crop geometry
  and rotation. Requested settings and emitted PDF geometry stay distinct.
  Glyph-font use and uncaptured runtime resource-byte identities remain not
  observed; callers requiring unavailable verification fail closed. Package
  asset hashes remain mandatory. No commercial-print certification is implied.
- **Descriptors do not become truth by being imported.** Package declarations,
  capacity examples, and previews are untrusted claims to verify. The shared
  vocabulary and provenance are useful across engines, but the per-render
  report is the observation of the selected engine, not the package descriptor
  repeated under another name.
- **Fit means typesetting/layout fit.** A dry-run may skip PDF serialization,
  but it must still perform layout and typesetting. Capacity evidence is a set
  of tested examples and conservative guidance, not an exact independent
  character-count oracle. Existing selection and truncation policies remain
  explicit and observable; registry consolidation must not silently remove
  them.
- **Print evidence is recipe-specific.** PDF/X claims require the exact tested
  printer recipe, ICC profile, output intent, trim/bleed, font files, and
  effective-resolution conditions. A version floor such as `>=1.6.4` is not a
  guarantee by itself.
- **Primitives stay small.** Extract only the cross-engine subset proven by the
  experiment and needed by current outputs. CSS selectors, cascade, responsive
  expressions, and route-resolved aliases remain CSS-specific. Do not invent a
  universal layout IR or a card engine.
- **Determinism has two layers.** Layout and geometry stability are evaluated
  separately from timestamp/build metadata. Raw byte-identical PDFs are not a
  go/no-go requirement when metadata explains the difference.

## Decomposition

Six features make the dependency graph explicit. Registry and experiments
are complete. Contract implementation precedes the primitive feature's reuse
of its real PDF inspector; the shared primitive module itself remains
independent of contract types. Typst execution and IDML consume the frozen
producers, with no Typst dependency on IDML. No parent-level ordering replaces
an actual producer dependency.

### Child features

- `press-kit-template-artifact-experiments` — executable harness and evidence
  for native Scripter/SLA, MCP increment, IDML fidelity, and Typst inputs —
  depends on: `[]`
- `press-kit-template-registry` — declarative inventory of four existing
  products, variant capabilities, template-owned planned targets, and
  unmeasured capacity-fixture declarations — depends on: `[]`
- `press-kit-template-primitives-compiler` — numeric page/print-spacing values,
  emitted as CSS/Typst definitions and an IDML point dictionary; templates keep
  composition and color/font projections stay deferred — depends on:
  `[press-kit-template-artifact-experiments, press-kit-template-artifact-contract]`
- `press-kit-template-artifact-contract` — provisional package descriptor,
  trusted reviewed admission, distinct render reports, and CSS-adapter
  contract tests — depends on:
  `[press-kit-template-artifact-experiments, press-kit-template-registry]`
- `press-kit-template-typst-track` — production Typst adapter using the actual
  artifact contract and primitives, with measured layout evidence — depends
  on: `[press-kit-template-primitives-compiler,
  press-kit-template-artifact-contract]`
- `press-kit-template-idml-interchange` — positive-reference feasibility gate,
  bounded inert carrier and supported writer proof; no production native preview
  or commercial-print guarantee — depends on:
  `[press-kit-template-artifact-experiments, press-kit-template-primitives-compiler,
  press-kit-template-artifact-contract]`

### Sibling producer dependencies

- `press-kit-template-picker-and-image-specs` remains a top-level sibling and
  depends on `press-kit-template-artifact-contract`. That contract dependency
  transitively brings the registry; the picker consumes declared slot
  capabilities and the contract's capacity vocabulary rather than copying
  registry magic numbers.
- `press-kit-programmatic-surface` remains a top-level sibling and depends on
  `press-kit-template-artifact-contract` and `press-kit-template-typst-track`.
  It consumes the report contract and completed contained execution foundation,
  not a competing worker or independent fit authority. No dependency points
  back from this epic to that service.

## Simplification arcs

- `press-kit-template-registry` removes hand-wired product registration from
  `apps/api/src/services/press-pdf.ts` and
  `apps/api/src/routes/press.routes.ts` while preserving current output and
  selection/truncation policy.
- `press-kit-template-primitives-compiler` extracts only proven shared values
  and removes cross-engine hand-sync for that subset; it does not move the
  site's CSS-specific layout language into a universal model.
- `press-kit-template-artifact-contract` keeps package admission, provenance,
  and observed render evidence in one boundary rather than conflating a
  package declaration with a render manifest.

## Design decisions

- **Four product entries, not five.** The inventory is (1) the band sheet,
  whose vertical and horizontal forms are variants; (2) the release sheet;
  (3) the release EPK; and (4) the existing live-page one-pager. The last is
  the live-page product and is not described as universally single-page.
- **Geometry ownership is explicit.** A registry references declared bounds and
  capabilities. The template owns geometry calculation, including effects of
  uploaded dimensions and content; the renderer reports resolved geometry.
  No second registry table mirrors resolved layout with independent magic
  numbers.
- **Capacity is evidence, not independent character limits.** Contract and
  variant capacity uses normal, equal-length/differently-wrapping, and deliberate
  overflow fixtures. It records fit behavior, tested examples, and guidance;
  it does not pretend that character counts independently determine layout.
- **Current policies remain policies.** The existing implementation slices
  members and highlights, limits fans/links/quotes, chooses mode-dependent EPK
  photos, and truncates bio/story text. The registry work makes those choices
  named and testable; it does not erase them while refactoring registration.
- **No extra decomposition reference is generated.** The corrected work-item
  bodies and existing foundation references are the planning surface; the
  decomposition does not create another document merely to hold planning
  prose.
- **Astra advisory disposition (2026-09-05):** one standard fresh-context
  Astra advisory completed; the operator approved its material findings.
  Corrections cover experiment ordering, descriptor/report separation, actual
  fit/geometry ownership, native Scribus evaluation, qualified source claims,
  the missing live-page product, bounded primitive extraction and trusted
  admission. No implementation verification is claimed here.
- **Correction checks:** six drafting children with existing identity/lifecycle
  fields preserved; all dependency targets resolve and the relevant graph is
  acyclic. `work-view` reports experiments and registry ready. The targeted
  document-link check and `git diff --check` pass. No production tests were
  run because this revision changes planning and handoff prose only.

## Ready-work run (2026-09-05)

- Scope: this epic's descendants only; top-level sibling features and backlog
  are not implementation targets for this run.
- The operator explicitly approved the existing toolchain landscape, Scribus
  evaluation, and epic brief as equivalent design anchors for this run despite
  absent conventional VISION/SPEC files. No placeholder foundations or global
  workflow changes are required.
- Execution capability: Luna at xhigh for the bounded registry design and
  implementation, preserving current public output and route behavior.
  Standard review weight (default): one fresh Astra implementation review,
  then adjudicate/fix/verify; no automatic repeat review and no push.
- Initial queue: artifact experiments and registry. Experiments require real
  operator artifacts not found by the bounded SNC file/recipe search; their
  missing-input blocker is recorded in that item. Registry remains independent.
- Registry implementation landed in ae9ac44. One standard fresh Astra review
  found no material blocker; the independent pre/post-source comparison
  matched 313 fixtures. API unit tests (2,063), integration tests (56), and
  typecheck passed. The registry feature's review record owns the final
  disposition. This epic remains implementing: the experiment and downstream
  features are unfinished, so no aggregate completion is claimed.
- Input update (2026-09-06): the operator identified the Sublimate native
  SLA/CSV/generator example. Its inventory and hashes are recorded in the
  artifact-experiments feature. Native-source acquisition no longer blocks
  that feature's design; runtime/font, full export-recipe and separate IDML
  fidelity evidence remain explicit gaps. No experiment results are claimed
  by that input-inventory update.
- Platform continuation (2026-09-06): artifact-experiments is now done after
  one fresh Astra feature review and four verified harness corrections
  (closure 0e671c5). Typst CLI/Bun-WASM supports the bounded synthetic fixture;
  the acquired IDML/native comparison yields negative fidelity evidence.
  Nine Typst tests/24 engine results and four IDML receipt/PDF tests pass.
  Registry and experiments are complete; primitives-compiler and artifact-
  contract are ready for design. This does not approve production adapters or
  the game exporter, and the epic remains implementing.

## Full design handoff to GLM (operator, 2026-09-07)

Design all four remaining features before implementation handoff: artifact
contract, minimal primitives, Typst execution, IDML interchange. Freeze the
producer interfaces first, then design consumers against them. Existing
implementation dependencies remain gates for execution, not reasons to claim
planned code already exists. No code implementation or main-model switch is
part of this design pass.

Hard execution containment has an owner inside this epic (Typst execution),
not an external programmatic-service dependency. The service later reuses that
foundation. The IDML feasibility/fidelity gate must stop on unsupported results,
not declare a failed bridge done; it must not block the working CSS/Typst path.

Deferred outside this arc: idea-press-font-resource-observability,
idea-press-commercial-print-verification, idea-template-archive-carrier, and
idea-cross-engine-color-font-primitives, and idea-typst-image-observations.
Table-games continuation is independently owned and is not an implementation
gate here. GLM will orchestrate Codex workers and standard fresh Astra review
with explicit model routing, item-local evidence and no push.

## Integrated design review (2026-09-07)

One standard fresh Astra design review covered all four remaining features and
13 checkpoints. Overall ownership/order, 1A + 2C boundaries and containment/gate
scope were accepted. Three P2 clarifications must be fixed before handoff:
- Make schemaId the input-model identity with one bounded raw JSON → model
  validation/defaulting → projection → mapped-hash pipeline across engines.
- Give IDML fonts a verified asset-snapshot port, not a fake full template package.
- Define IDML local/spread/page-relative boxes and transform composition so a
  translated inspected frame cannot be translated again during writing.

No new operator question. All three clarifications are now resolved in
4ba0506 (common input pipeline/asset snapshot), 73d4b6c (Typst consumer) and
6abba5c (IDML coordinates/resource consumer). Host verification checked the
producer/consumer signatures, stale-name sweep, coordinate arithmetic,
dependency closure, story stages, document links and diff hygiene. No second
independent pass is required by standard weight.

**Design verdict: ready for implementation, with the recorded provisioning and
IDML positive-evidence gates.** This is design approval, not proof that any new
runtime, parser, renderer or enforcement code exists. Implementation has not
begun; no main-model switch or push occurred.

## Implementation-autopilot handoff (ready)

The operator approved a full design-first handoff. The four remaining feature
bodies and their checkpoint stories are the implementation specification, not
this chat. No production implementation or main-model switch has occurred.

### Frozen owner/interface map

- Contract owns shared template-artifact schemas, directory admission/approval,
  copied asset snapshots, content binding, required-capability checks, source-bound
  CSS observations and actual PDF inspection. cpuQuota is aggregate CPU rate;
  cpuMs is a separate cumulative ceiling or null. No primitive types enter it.
  prepareTemplateContent owns raw bounded bytes → input-root validation/defaults
  → projection → mapped hash across both engines. schemaId names the input model.
  TemplateAssetSnapshot also serves font-only resources without a fake template
  descriptor; asset-set digest is not full-package approval.
- Primitives own numeric point page/spacing data and CSS/Typst/IDML-value
  projections. No unused color/font/version fields or template frame composition.
  Its feature depends on contract's PDF inspection for integration verification;
  the shared primitive module itself stays independent.
- Typst owns the contained per-job runtime, immutable local/config or repository
  image references, fixed render(data)->content ABI, exact engine0.14.2 check,
  explicit requested canvas, bounded flow measurement and protected PDF inspection.
  The complete final worker image must be proven; changed images invalidate proof.
- IDML owns a specialized bounded inert carrier/writer, not a runtime or admission
  exception. Its first checkpoint requires independently referenced positive
  geometry/text evidence; none is assumed available from the negative corpus.
  No reject-all/no-op implementation or input manipulation can close that feature.
  Inspection keeps localBox/rawTransform; write plans use pageBox relative to
  the page top-left. The explicit conversion applies translation/page origin
  once; unsupported transforms cannot masquerade as page-relative geometry.

### Execution scope and order

Scope only this epic and its active descendants. Do not pick unrelated work,
parked ideas, the transferred game exporter, or the top-level picker/programmatic
features. Prefer contract → primitives → Typst execution → IDML gate so useful
CSS/Typst work can land before the uncertain branch. Follow declared dependencies;
IDML does not depend on Typst. Serialize source changes that overlap shared
barrels, API package/lockfiles or press rendering, or isolate worktrees explicitly.
One implementation owner per feature, checkpoint stories as ordering/acceptance
records. Do not dispatch one agent per story by default.

### Stop conditions and publication

- Missing immutable image/provisioning, unreadable staging, failed real containment
  or lifecycle proof: keep the affected Typst checkpoint active and report the
  operator action. No local/API-process fallback, privileged/socket mount, silent
  budget relaxation or global Docker/sandbox change.
- Missing/failed independently paired positive IDML input/output proof within its
  bounded gate: keep that branch active/blocked, continue other ready scoped work,
  and never turn a completed negative probe into feature completion.
- Material producer-interface, ABI, trust or promised-observation change: record
  the design discrepancy before proceeding; no unilateral broader architecture.
  Routine implementation corrections within the frozen contract are allowed.
- Real tooling absence is not a green skip. Tests cannot be weakened to match
  output. No package activation, deployment, external issue filing or push without
  an explicit operator request. Build/test-local artifacts are not production
  approval. Do not modify table-games or other projects.

### Verification and review

Use actual package commands: shared typecheck/test; API typecheck, test:unit and
test:integration; web tests/build for changed CSS consumers; the planned real
Chromium/PDF and contained-runtime checks. The shared package has no build script.
Preserve source inputs and recorded baseline evidence. No raw PDF-byte equality
as a universal layout gate, no font readiness relabeled as glyph use, and no
runtime policy fields relabeled as enforcement evidence.

Main orchestration: GLM-5.3 high after the operator selects it. Workers:
openai-codex/gpt-5.6-luna xhigh; fresh feature/epic/completion review:
openai-codex/gpt-6-astra xhigh. Pass model explicitly on every dispatch; never
inherit GLM for workers. Review weight standard: one independent pass at each
required boundary, adjudicate/fix/verify without automatic re-review. Child
stories close on verification, not independent review. Follow real stage and
commit boundaries; do not advance this epic ahead of unfinished features.

### Prompt for the switched session

> Use agile-workflow autopilot to implement press-kit-template-integration from
> its frozen feature designs and this handoff. Scope only this epic's descendants;
> prefer contract, primitives, Typst, then the IDML gate, honoring dependencies.
> GLM orchestrates; use explicit Codex Luna xhigh workers and Astra xhigh reviews,
> standard review weight. Domain docs and this epic are the approved foundation
> equivalents. Continue until scoped work is done or genuinely blocked, honoring
> the recorded safety/fidelity stop conditions. No design expansion, no games-side
> work, no production activation, and no push.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — toolchain landscape, platform
  boundary, design-authority regime, and primitives direction
- `docs/scribus-bridge-and-finisher.md` — native Scripter boundary, IDML bridge,
  finisher constraints, and board-game design input
- `apps/api/src/services/press-pdf.ts` — current product render paths and
  observable selection/truncation behavior
- `apps/api/src/services/browser-pdf.ts` — current layout fit/preflight behavior
- `apps/api/src/routes/press.routes.ts` — current public product routes and
  error mapping
- `packages/shared/src/press.ts` — current PressContent and image-slot model

## Implementation-autopilot run state (2026-09-08, pre-reboot checkpoint)

Executed by GLM-5.3 orchestrator per the frozen handoff (Luna xhigh workers,
Astra xhigh standard reviews). Five of six child features are terminal-done;
the run is BLOCKED on the IDML operator input, not complete.

- artifact-contract: done — 4 checkpoints (28a700d, 19ec963, 01b77eb, 89418b9/a24f6a6),
  one Astra pass Request-changes → 8/8 findings fixed (057ef78), closed 0ccb3a3.
- primitives-compiler: done — 3 checkpoints (d937596, dd536a4, 4264066, a938eda),
  Astra Approve-with-comments, 1 finding fixed in-closure, closed 8c80d88.
- typst-track: done — 3 checkpoints (d2a9933, 8274198, 478a090e/c7a21fe), Astra
  Request-changes → 8/8 fixed (c5810898) incl. in-worker protected PDF inspection
  and production-boundary proof 22/22 on image sha256:c197801f…, closed a79b5c1c.
- idml-interchange: implementing, BLOCKED on operator input since 4021103 —
  feasibility machinery + negative reproduction complete; feasibility.py exits 2
  awaiting the designer-authored baseline + edited-state IDML/PDF pairs under
  scripts/experiments/press-templates/idml/fixtures/supported/ (manifest schema
  committed there). Checkpoints 2/3 unopened; no reject-all/no-op closure permitted.
- Parked outside the arc: idea-color-leaks-triptych-pigments (pre-epic web-suite
  red, verified at 1bda4ff baseline; 4a09116).

Remaining to finish this epic after the IDML pair arrives: run the bounded
native gate (feasibility.py), then bounded-carrier → writer-proof checkpoints,
then typst-free IDML closure, epic aggregate review, and the autopilot final
completion review. Verification baseline at this boundary: shared 746 tests;
API unit 2,113; API integration 87; both typechecks green.

## Completed slice context

Five of six child features are complete: `press-kit-template-registry`, `press-kit-template-artifact-experiments`, `press-kit-template-artifact-contract`, `press-kit-template-primitives-compiler`, and `press-kit-template-typst-track`. The remaining `press-kit-template-idml-interchange` feature is implementing but blocked on independently authored positive IDML/reference-PDF corpus pairs. The original architectural decisions, run state, commits, review dispositions, and test totals are retained verbatim in this item.

## Evidence

The implementation-autopilot run state below records the per-slice commits and review outcomes: artifact-contract closed at `0ccb3a3`; primitives-compiler at `8c80d88`; Typst at `a79b5c1c`; registry landed at `ae9ac44`; artifact experiments closed at `0e671c5`. The boundary verification baseline was 746 shared tests, 2,113 API unit tests, 87 API integration tests, and both typechecks green.
