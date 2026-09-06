# Scribus — native automation, interchange and print finishing

## Scope and evidence status

The operator reports a working board-game workflow: spreadsheet of cards
→ scribus-generator merge into a native Scribus template → Python Scripter
outputs print-and-play PDFs and Tabletop Simulator PNG deck sheets. That
is evidence for evaluating native automation, not proof that platform
already supports it. Board-game production remains outside platform.

This document separates observations from the 2026-09-04 source-reading
pass, the 2026-09-05 local inspection, and capabilities still needing
hands-on proof. Release/wiki evidence is a dated snapshot, not a current
compatibility guarantee. The integration direction is in
[the toolchain landscape](typesetting-toolchain-landscape.md).

## Four capabilities, four different commitments

| Capability | Direction | Evidence needed |
|---|---|---|
| Bespoke SLA parser/writer | Do not build one now | Revisit only if native Scripter cannot meet a concrete required operation |
| Native SLA + Scripter | Evaluate the operator's existing path directly | Working template, recipe and exact tool/dependency versions, on disposable copies |
| MCP interface to Scribus | Evaluate incremental value over Scripter | Local setup, supported operations, failure handling and repeat-layout results |
| IDML interchange / print finishing | Candidate supported subset and tested recipe | Authored reference output, representative files/assets, fidelity and printer checks |

An SLA file can remain opaque to platform code while Scribus opens and
renders it through Scripter. Avoiding an internal-format parser does not
exclude native documents, require an IDML detour, or establish a permanent
ban on a Scribus adapter.

## Version-sensitive evidence ledger

These observations preserve what the source-reading pass found. Recheck
upstream release and source data when installing; pin the actual build
used by the experiment, not a floating minimum version.

| Source | Observation recorded on 2026-09-04 | Limit on the conclusion |
|---|---|---|
| [Project ChangeLog](https://github.com/scribusproject/scribus/blob/master/ChangeLog) | 1.6.6 and 1.7.3 dated 2026-04-13; 1.6.7/1.7.4 headings had placeholder dates | Latest in that read, not proof that no later release exists; shared release dates do not establish a guaranteed lockstep policy |
| Same ChangeLog | PDF/X-4 and IDML fixes appear in 1.5.x; a 1.6.4 entry addresses PDFs unreadable by Acrobat/Edge | Features predate 1.6; the fix entry does not establish first introduction dates or prove all builds ≥1.6.4 conform to a printer requirement |
| [Wiki format specification](https://wiki.scribus.net/canvas/File_Format_Specification_for_Scribus_1.4) | Incomplete specification for 1.3.5–1.4; no newer specification linked on that page | No current comprehensive spec located in this pass, not proof none exists |
| [Issue #207](https://github.com/scribusproject/scribus/issues/207) and ChangeLog | User reports 1.7.1 XML renames including `ITEXT`→`Content`; ChangeLog names a 1.7.1+ loader | Evidence of format evolution, not proof every change is undocumented or that native Scripter is unsuitable |
| [PyScribus releases](https://pypi.org/project/pyscribus/) and [tags](https://framagit.org/etnadji/pyscribus/-/tags) | Latest release/tag located was 0.3, Aug 2023 | Release inactivity alone establishes neither repository dormancy nor incompatibility; inspect commits and exercise the required dialect before concluding either |
| [ReadTheDocs manual](https://scribus-manual.readthedocs.io/) | Title says “Scribus 1.8 Manual”, marked WIP | Its own stable/development tracking policy was not established; do not infer that policy from the title |

A [2012 forum discussion](https://forums.scribus.net/index.php/topic,718.0.html)
contains a participant's statement that Scripter is preferred to parsing
SLA. It is historical context, not a current official support policy.
Version-specific loader code can help investigate a file; it is not a
substitute for testing the toolchain actually used by the operator.

## Native automation and MCP

The [scribus-mcp README](https://github.com/caewa/scribus-mcp) examined in
the source pass reports tests on Scribus 1.7.3/Windows and 1.6.3/Debian,
a broad Scripter surface, interactive bridging, and a headless mode using
`scribus -g -py`. It describes xvfb requirements on display-less Linux
and startup-dialog workarounds. These are project-reported capabilities,
not local validation or a vetted dependency adoption.

Local Scribus 1.6.6 is installed and its headless Scripter/Python3.12.3
surface has been exercised. Native source preparation and the game-exporter
continuation are distinct from Platform's renderer integration. The
[Platform IDML probe](../scripts/experiments/press-templates/idml/EVIDENCE.md)
uses an isolated HOME/font set and bounded process; it demonstrates a
missing-font modal even with -g, and a completed but unfaithful import once
fonts are supplied. MCP remains unvalidated. The separate
[Typst probe](../scripts/experiments/press-templates/typst/EVIDENCE.md)
records the actual CLI/Bun-WASM behavior and version difference.

Use native Scripter as the baseline and test what MCP adds: discovery,
editing/inspection, invoking the existing recipe, and useful error/output
reporting. Record versions and startup/runtime requirements. Process
startup and GUI dependencies imply operational costs; they do not by
themselves demonstrate nondeterministic layout. Test repeatability and
cancellation separately. Do not expose arbitrary script execution or an
interactive bridge as a public platform upload service.

## IDML: opening is not fidelity

Scribus has an [IDML import implementation](https://github.com/scribusproject/scribus/blob/master/scribus/plugins/import/idml/importidml.cpp).
The [2026 forum report](https://forums.scribus.net/index.php/topic,7015.0.html)
concerns variable fonts, incorrect font sizes and missing images; the
thread attributes a limitation to variable-font support but leaves the
image issue unresolved. Avoiding variable fonts addresses at most one
failure class. It does not prove generated IDML is reliable. Recheck font
support on the tested version; do not project a thread's claim indefinitely.

Compare a representative IDML import with its designer-authored reference
PDF. Exercise linked images, exact fonts, text frames, styles, crops,
overflow and page geometry. Include missing-asset/font cases and record
unsupported constructs instead of silently approximating them. Inspect
the rendered output, not only whether the file opens. Test export/import
directions separately; a one-way open test is not a round-trip test.

The installed 1.6.6 probe supplies concrete negative evidence for one
geometry/label corpus: preserved page count, wrong page canvas and clipped
placement. The author reference embeds Minion Pro where the generated IDML
declares Open Sans; that provenance difference forbids a typography-equality
claim. Do not generalize this into universal import failure or compensate by
rewriting input to make the comparison look green. Establish a tested supported
subset before offering a faithful bridge. IDML production support remains
independent of the first useful Typst package and native Scribus recipe.

## Physical-print finishing

Scribus's documented color-management and PDF/X capabilities motivate an
evaluation. They do not guarantee that an imported document or any chosen
version produces a conforming print job. Test a real printer specification
with exact tool build, fonts/assets, output intent/ICC profiles,
trim/bleed, transparency handling and effective image resolution. Preserve
explicit color-space meaning in shared primitives; RGB swatch generation
alone is not CMYK conversion or prepress validation.

A reported 1.6.4 PDF/X-4 interoperability fix is relevant version-history
evidence, not a universal compatibility floor. Retain a reproducible
recipe and inspect its output before calling it a supported finisher.
Typst's print capabilities also need direct evaluation rather than the
survey's unqualified “CMYK maturing” characterization.

## Bounded experiment and reuse

Collect a disposable copy of a working native SLA template and its
Scripter/generator recipe, a representative IDML plus reference PDF, and
a small Typst template. Record artifact provenance and permission to
retain files/fonts/assets. Missing real-world examples remain explicit
gaps; synthetic fixtures can test mechanics but not prove workflow fidelity.

Exercise normal content, equal-length differently wrapping text, and
deliberate overflow. Observe selection/truncation, fit, fonts, geometry,
repeat-layout stability and output-specific constraints. Then use that
evidence to identify the smallest shared primitive subset. Keep package
declarations separate from observed reports for each render.

A portable package envelope may describe card-shaped content without
requiring a universal renderer, shared board-game application core, or
removing `PressContent` from platform-specific adapters. The operator's
workflow is a reuse probe, not a platform shipping requirement.

## Alternatives and revisit conditions

The exploratory survey surfaced Laidout and several other DTP candidates;
it did not establish exhaustive market coverage or comparable production
maturity. No replacement for the operator's working Scribus flow is
justified by that survey alone. Investigate alternatives when a measured
required operation is unavailable or the supported toolchain is untenable.

Revisit a bespoke SLA parser only after documenting a concrete unmet
Scripter need and testing the relevant format dialect. Adopt or reject
MCP on local evidence; define IDML and print support from tested subsets
and recipes, not broad format or release claims.
