---
id: press-kit-template-integration
kind: epic
stage: implementing
tags: [press, templates, media-pipeline]
parent: null
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-06
---

# Press-kit template integration (platform lane)

## Brief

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
- **The trusted core is separate from execution.** Admission is reviewed and
  operator-installed only. Bounded ZIP/XML traversal checks reject traversal,
  symlink, expansion, and XXE hazards; uncontrolled package-root filesystem
  or network access is forbidden; CPU/time/memory/concurrency/output bounds,
  isolation, and cancellation are explicit checks. WASM is not treated as
  automatic safety inside the API process.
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

Six features make the dependency graph explicit. The experiment is the first
learning deliverable; the registry remains an independent parallel
consolidation lane. No parent-level ordering is used as a substitute for a
producer dependency.

### Child features

- `press-kit-template-artifact-experiments` — executable harness and evidence
  for native Scripter/SLA, MCP increment, IDML fidelity, and Typst inputs —
  depends on: `[]`
- `press-kit-template-registry` — declarative inventory of four existing
  products, variant capabilities, template-owned planned targets, and
  unmeasured capacity-fixture declarations — depends on: `[]`
- `press-kit-template-primitives-compiler` — smallest proven portable
  primitives subset, emitted to CSS/Typst/IDML target forms without absorbing
  CSS-only layout behavior — depends on:
  `[press-kit-template-artifact-experiments]`
- `press-kit-template-artifact-contract` — provisional package descriptor,
  trusted reviewed admission, distinct render reports, and CSS-adapter
  contract tests — depends on:
  `[press-kit-template-artifact-experiments, press-kit-template-registry]`
- `press-kit-template-typst-track` — production Typst adapter using the actual
  artifact contract and primitives, with measured layout evidence — depends
  on: `[press-kit-template-primitives-compiler,
  press-kit-template-artifact-contract]`
- `press-kit-template-idml-interchange` — supported IDML subset, round-trip and
  Scribus bridge evidence, and exact print-finisher recipe evidence — depends
  on: `[press-kit-template-artifact-experiments,
  press-kit-template-primitives-compiler]`

### Sibling producer dependencies

- `press-kit-template-picker-and-image-specs` remains a top-level sibling and
  depends on `press-kit-template-artifact-contract`. That contract dependency
  transitively brings the registry; the picker consumes declared slot
  capabilities and the contract's capacity vocabulary rather than copying
  registry magic numbers.
- `press-kit-programmatic-surface` remains a top-level sibling and depends on
  `press-kit-template-artifact-contract`. Its render manifest projects the
  descriptor and per-render observations; it does not define a competing
  contract or independent fit authority.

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
