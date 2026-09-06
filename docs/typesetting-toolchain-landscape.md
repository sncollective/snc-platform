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

Extract only colors, font identities, physical units, spacing and geometry
primitives demonstrated useful across working consumers. The existing
CSS token tree is a source to inspect, not a wholesale migration target.
Selectors, cascade, responsive expressions and route-resolved aliases
remain CSS-specific. Preserve observable behavior, not stylesheet bytes;
the color-leaks test is only one check, not equivalence proof.

CSS custom properties, Typst definitions and the supported IDML
swatches/styles are projections of this small shared subset. Expand it
when real consumers require more. Templates retain composition and
identity; no generic layout engine or board-game product core is required.
Font dependencies include exact files, weights/axes, fallback policy,
hashes and redistribution/embedding permissions. Colors retain explicit
color-space meaning; printer profiles are target-specific policy, not
implicit transformations of web RGB tokens.

## Package declarations and render observations

A portable **package descriptor** declares template identity, source,
content-field binding, variants, asset dependencies and capabilities.
Previews and tested capacity examples accompany it as fixture evidence.
Platform adapters may remain `PressContent`-specific; card-shaped data is
a portability probe for the envelope, not a second platform product.

A **render report** records observed fit, resolved geometry, output and
font/asset/engine provenance for one actual input. Descriptors and reports
share vocabulary and provenance links, not object identity or authority.
Imported previews and capacity claims must be validated, not treated as
measurements of future content.

Capacity guidance distinguishes explicit selection/truncation policy,
tested examples or conservative limits, and authoritative layout of the
actual input. A dry-run fit check may omit PDF serialization; it cannot
promise to omit layout. Repeat-layout stability and byte reproducibility
are separate checks: account for timestamps/metadata rather than rejecting
an engine solely on raw PDF byte differences.

## Admission and print boundaries

Start with reviewed, operator-installed packages, not public arbitrary
uploads. Admission must bound archive/XML processing and reject traversal,
symlink escapes, oversized expansion and external entity/resource
resolution. Rendering needs package-root file access, no uncontrolled
network/dependency downloads, and bounded time, memory, concurrency and
output size. Verify failure containment rather than assuming WASM or the
existing browser request filter is a sandbox.

For physical printing, validate a particular printer recipe: output
intent/ICC profiles, trim/bleed, font embedding, transparency and effective
image resolution. Record an exact tested tool build and output inspection.
Neither a Scribus version floor nor generated swatches prove PDF/X or
print conformance.
