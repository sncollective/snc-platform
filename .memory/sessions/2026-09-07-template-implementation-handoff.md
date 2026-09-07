# Template integration — design-first GLM handoff (2026-09-07)

## Current entry

The operator approved designing the full remaining epic before switching main
orchestration to GLM-5.3. The canonical execution prompt, owner/interface map,
ordering, model routing and stop conditions are in
`.work/active/epics/press-kit-template-integration.md`, section
Implementation-autopilot handoff (ready). Do not implement from this session
summary instead of the feature bodies.

All four remaining feature designs are at implementing with 13 checkpoint
stories: contract4, primitives3, Typst3, IDML3. These stages mean designed and
ready for implementation ordering, not that their code or runtime proof exists.
No production implementation, project dependency installation, container/image
build, activation, main-model switch or push was performed in this pass.

## Approved boundaries and ordering

- Operator chose 1A + 2C: private directory/JSON admission + trusted source-bound
  CSS now; hard imported-source containment is owned by Typst execution inside
  this epic. Observe actual PDF pages/boxes/rotation now, but deep glyph/runtime
  resource-byte identity remains explicitly unavailable.
- Contract → actual PDF inspector → CSS report consumer → integrated proof.
  Primitive feature follows contract for inspector-test reuse; its shared numeric
  module remains independent. Typst and IDML consume the frozen producers, with
  no Typst dependence on IDML or the later programmatic service.
- Prefer contract → primitives → Typst → IDML gate. Keep overlap in shared
  barrels/package locks/press rendering serialized or explicitly isolated.
- Runtime accepts immutable local image IDs for local proof without a push, or
  separately verified repository digests. Complete final-image containment proof
  precedes imported execution; changed images invalidate that proof. No fallback
  to API-resident/local uncontained execution or automatic budget relaxation.
- IDML needs independently referenced positive baseline and edited-state text/
  geometry proof. Those inputs are not assumed available. Missing/failing proof
  blocks that branch, not the useful CSS/Typst path; reject-all/no-op cannot close it.

## Design review

One fresh integrated Astra review found three P2 clarifications, now resolved:
- common bounded raw-input → root model/defaulting → projection/hash semantics
  (prepareTemplateContent; schemaId names the input model);
- a verified asset-only snapshot port for fonts, separate from template approval
  and its full-package digest;
- explicit IDML local/raw versus page-relative coordinate spaces with a single
  translation/origin conversion and round-trip arithmetic.

Corrections: 4ba0506, 73d4b6c, 6abba5c. Host checked signature alignment, stale-name
sweep, coordinate arithmetic, dependency closure, stages, links and whitespace.
Standard policy means fix/verify, not another independent review. No implementation
verification is claimed by this design approval.

## Deferred work

Parked outside the arc: deep font/resource observability, commercial print
verification, general ZIP template-package carrier, cross-engine color/font
primitive projections, and Typst per-image placement observations. This does not
waive current package hashes/rights, missing-resource errors or required-capability
rejection. Numeric primitives are only existing page sizes and print spacing.

The table-games owner confirmed canonical NextUp import. Platform retired its
tracking copy in b343b0a as transferred/review-pending, not a delivery-completion
claim. Do not resume game-exporter work from this session.

## Main-model handoff

After the operator selects GLM-5.3 through Pi's `/model` picker (thinking high),
use the epic's prompt. GLM orchestrates; every worker dispatch explicitly uses
Codex Luna xhigh and standard fresh feature/epic/completion review uses Astra
xhigh. Do not inherit GLM for subagents. Domain docs and the epic remain the
operator-approved foundation equivalents; do not create placeholder VISION/SPEC
files. No unrelated backlog/sibling scope, production activation or push.
