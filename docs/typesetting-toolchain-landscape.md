# Typesetting toolchain landscape — template authoring side

Working direction for platform template integration, informed by the
2026-09-03 survey and the operator's existing Scribus workflow. Tooling
capabilities and interchange fidelity remain experiment inputs, not proven
integration guarantees. No universal layout language is intended.

## Existing execution surface

CSS + headless Chromium renders the press products. Curated band sheets,
release sheets, and release EPKs use pinned layouts with runtime DOM fit
checks. The live-page one-pager is a separate web-print product and does
not share their mandatory single-page policy. Web A/B layouts, themes,
band orientations, and EPK photo modes must survive registry extraction.

Some geometry depends on content and uploaded image dimensions. Templates
own those calculations; a registry may describe capabilities and bounds
but must not duplicate layout numbers as an independent source of truth.
Campaign image/luminance investigations are verification techniques, not
evidence that the production renderer already exposes a measurement API.

## Execution and authoring tracks

### CSS/Chromium — retain

Keep the existing renderer and its product behavior. A thin registry can
consolidate product dispatch without changing layout, pagination, defaults,
or existing content selection/truncation policies. Paged.js/Vivliostyle
remain pagination candidates if a concrete multi-page requirement arises;
no installation is required for this integration step.

### Typst — additional engine, separate authoring ownership

The operator's Typst authoring harness is a separate project. Platform
consumes template packages and binds platform content to a Typst adapter;
Typst compiles its own output, not HTML for Chromium to print.

Local inspection on 2026-09-05 found Typst CLI `0.15.0 (3ae52774)`. This
provides an experiment baseline, not proof of Bun/WASM integration.
The [bounded Typst probe](../scripts/experiments/press-templates/typst/EVIDENCE.md)
now executes a synthetic press sheet through CLI0.15.0 and the stable 0.7.0
JS package's embedded engine0.14.2. It verifies measured layout, loud overflow,
resource diagnostics and repeat behavior with local fonts/assets. Keep engine
versions distinct; this is not matched-version production certification.
The real WASM stress case self-limits before its external deadline; no safe
in-process cancellation guarantee follows. A bounded isolated process remains
the experiment boundary, not an automatically adopted production architecture.

### IDML — designer interchange, with an explicit supported subset

When a designer supplies the authoritative design, their artifact and
reference output govern visual conformance; CSS/Typst implementations
must demonstrate fidelity to it. IDML documents carry that intent, but
reading or writing their XML does not automatically implement an executable
CSS/Typst template or guarantee round-trip fidelity. Candidate tooling such
as idmlkit must be verified
against real files before adoption. Compare imports/exports against an
authored reference PDF, including images, typography, crops and overflow;
record unsupported constructs. The
[paired geometry probe](../scripts/experiments/press-templates/idml/EVIDENCE.md)
shows why: Scribus 1.6.6 opens all20 pages but produces Letter instead of the
reference's A4 and displaces/clips the first-page shape. The IDML/reference
fonts also differ, limiting typography conclusions. No generic faithful
IDML→Scribus bridge is established; a production supported subset needs its
own passing evidence. IDML production support need not gate the first useful
Typst package.

### Scribus — evaluate native documents and Scripter directly

The operator already runs spreadsheet → scribus-generator → Python
Scripter → print-and-play PDFs and Tabletop Simulator PNGs. Evaluate that
native SLA path on disposable copies, then assess MCP as an incremental
agent interface. Avoid a bespoke SLA parser for now; this is not a ban
on retaining native SLA documents or driving Scribus itself.

IDML → Scribus is a separate interoperability experiment, not a required
detour for native workflows. See
[Scribus evidence and evaluation boundaries](scribus-bridge-and-finisher.md).

### Other authoring tools

Figma remains optional visual exploration input, not the chosen print
renderer. LaTeX and speedata are not planned implementation tracks; there
is no concrete requirement here justifying additional engines. These are
scope choices, not claims that those tools cannot produce suitable output.

## Evidence before production abstractions

Begin with one working native Scribus template and recipe, one licensed
representative IDML with reference PDF and linked assets, and a small
Typst template. Use normal content, equal-length text with different
wrapping behavior, and deliberate overflow. Record exact dependencies,
font/asset identities, layout stability, fit signals, missing-font behavior,
image geometry, startup costs, and interruption/resource behavior.

A missing operator artifact is an explicit evidence gap. Do not substitute
a generated toy and label it proof of the operator's real workflow. Native
Scribus evidence is retained separately from table-games product development;
the Platform probes use explicitly synthetic Typst content and an author-
provided generated IDML/InDesign reference pair with recorded licensing and
pairing limits. Their findings precede production primitive extraction. The
existing CSS product registry is complete and remains independent.

## Shared primitives, not shared layout

The initial implementation scope is numeric: Letter/half-letter page sizes
and the existing print-spacing values, represented in points. CSS emits the
existing print-variable names from one generated owner, Typst emits numeric
definitions, and the IDML writer consumes a point dictionary. Template-specific
article/image/frame dimensions remain composition, not shared constants.
Do not add unused color/font/version fields merely for possible future needs.

The existing CSS token tree is a source to inspect, not a wholesale migration
target. Selectors, cascade, responsive expressions, route aliases, color-mode
policy and font loading remain with their current owners. Preserve computed
behavior; the color-leaks test alone is not equivalence proof. Keep generated
source/projection hashes rather than a hand-maintained primitive version label.

Color/font projections can follow evidence and real consumers outside this
initial arc. Exact font files, weights/axes, fallback choices, hashes and
redistribution/embedding permissions still belong to package assets/callers;
those requirements are not deferred. No implicit CMYK conversion or commercial
print guarantee follows from primitive data.

## Package declarations and render observations

A portable **package descriptor** declares template identity, source,
content-field binding, variants, asset dependencies and capabilities.
Previews and tested capacity examples accompany it as fixture evidence.
Platform adapters may remain `PressContent`-specific; card-shaped data is
a portability probe for the envelope, not a second platform product.
`schemaId` identifies the input model consistently across engines: bounded raw
JSON checks precede model validation/defaulting, then projection and hashing.
CSS and Typst must not give the same model ID different root/binding semantics.

A verified asset-only snapshot carries identities, rights declarations, copied
bytes and an asset-set digest independently of a full template descriptor.
IDML font resources therefore need no fictitious executable source, variants or
fixture records. Asset verification does not itself approve code execution or
prove legal permission; consumers retain their required rights checks.

A **render report** records evidence for one actual invocation. The approved
initial CSS slice measures print-DOM geometry/fit, selection/truncation/fallback,
image readiness and resource failures, plus actual PDF page count, media/crop
boxes and rotation when PDF is produced. Requested page settings, CSS-pixel
measurements and emitted PDF-point geometry are distinct. Layout-only output
cannot provide PDF evidence that was never generated.

Glyph-font usage and uncaptured runtime resource-byte identities remain
explicitly not observed; package-provided asset hashes are not actual-use
capture. The first Typst adapter also leaves per-image placement unobserved
while preserving real missing-resource diagnostics. A caller requiring an
unavailable observation or execution guarantee fails closed. No empty success
list may stand in for unsupported instrumentation.

Descriptors and reports share vocabulary/provenance, not authority. Imported
previews and capacity claims are declarations to validate, not measurements of
future content. Source-bound CSS code and approved Typst modules retain explicit
trust/measurement scopes; a measured flow box is not generic painted-ink or
no-content-loss certification.

Capacity guidance distinguishes explicit selection/truncation policy,
tested examples or conservative limits, and authoritative layout of the
actual input. A dry-run fit check may omit PDF serialization; it cannot
promise to omit layout. Repeat-layout stability and byte reproducibility
are separate checks: account for timestamps/metadata rather than rejecting
an engine solely on raw PDF byte differences.

## Admission and print boundaries

Start with private operator-installed directories and a strict JSON manifest,
not public arbitrary uploads. Approval comes from the trusted operator/caller
and exact digest; a manifest cannot approve itself or grant network access.
Capture bounded verified bytes with safe paths/no symlinks rather than reopen
mutable source paths during execution. Outer ZIP/XML carriers are rejected;
IDML's specialized bounded ZIP/XML reader is a separate owner.

Initial execution binds only existing trusted source-bound CSS adapters with
their honestly weaker shared-browser profile. Package files are distinct from
trusted platform HTTP CSS/fonts/images; do not claim package-root/no-network or
hard aggregate memory/CPU protection for that existing path.

The Typst execution feature owns the contained per-job foundation inside this
epic. No imported executable source runs until actual CPU-rate, aggregate memory,
process-tree, filesystem/network and independent wall-supervisor controls are
proven on the exact worker image. A local immutable image ID supports development
without a registry push; deployment repository digests are separately verified.
No runtime pull, API-resident fallback or policy declaration counts as proof.
The later programmatic service reuses this foundation rather than creating a
competing worker. The fixed module ABI returns content; its measured normal-flow
scope and independently inspected PDF are not a universal fidelity guarantee.

IDML delivery begins with a bounded positive-reference feasibility gate. Missing
or failing independently referenced geometry/text evidence stops that branch;
it does not block the working CSS/Typst path or justify an automatic new renderer.
No production native-preview runtime is implied by the inert reader/writer.
IDML inspection retains explicitly local boxes and raw parent transforms;
write plans use page-relative boxes. A bounded conversion applies translation
and page origin once, rather than copying inspected coordinates and applying
the transform again. Unsupported transforms remain unsupported, not normalized
away to make a fidelity test pass.

Commercial-print verification is outside this initial arc. When required, validate
an actual printer recipe, ICC/output intent, trim/bleed, fonts, transparency and
effective resolution on an exact build. Basic PDF structure, a Scribus version
floor or generated swatches do not prove PDF/X or print conformance.
