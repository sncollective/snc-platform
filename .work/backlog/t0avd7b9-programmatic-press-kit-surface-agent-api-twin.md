---
id: "t0avd7b9-programmatic-press-kit-surface-agent-api-twin"
title: "Programmatic press-kit surface (agent/API twin)"
created: "2026-12-01T01:06:38Z"
updated: "2026-12-01T01:06:38Z"
workflow: "dev"
surfaces: ["api","press"]
stage: "backlog"
kind: "feature"
domain: ["press"]
---
This top-level sibling is the structured-I/O twin for agents and other
programmatic consumers. It consumes the artifact contract as the producer
boundary; that dependency transitively brings the registry's product identity
and declared capabilities. It must not create a second package contract or
make imported declarations the authority for what a renderer actually did.

## Approved integration boundary (2026-09-07)

The operator selected 1A + 2C for the template-integration arc: contract/admission
first for trusted source-bound CSS, with hard imported-code containment owned
by the Typst execution feature inside that epic. This API/service consumes that
foundation; its dependency on the completed Typst execution feature makes
that producer explicit. It must not invent a second enforcement runtime or
infer hard containment from legacy CSS deadlines/concurrency.

The initial common report includes actual PDF page count/media/crop geometry
and rotation alongside DOM fit/geometry, selection/fallback and asset failures.
Deep glyph-font use and uncaptured runtime resource-byte identities remain not
observed (parked as idea-press-font-resource-observability); required unavailable
observations/guarantees fail closed. This does not defer package asset hashing
or verification already provided by the renderer. Commercial-print certification
and the generic archive carrier are outside the current arc.

## Tier 1 — accepted in full

- **Render output with metadata:** expose the per-render report's observed
  image specs, resolved placement boxes, luminance behind text zones, fit or
  overflow result, selected variant, and build provenance. The report is
  ground truth from execution; a package descriptor's capacity/previews remain
  declarations to verify.
- **Image ingestion with intelligence:** reuse existing dimension probing and
  aspect-derived geometry; add luminance maps and slot-ratio crop previews
  where required. A production luminance/reporting API is not established by
  the campaign's investigative scripts. Face detection and parameterized
  server-side grades remain later possibilities, not reasons to weaken the
  contract's provenance or fit evidence.
- **Content operations and dry-run fit:** add a patch endpoint respecting the
  existing draft/publish split and supporting programmatic content iteration.
  A dry-run may skip PDF
  serialization, but it must execute layout/typesetting and return observed
  fit/overflow findings. Capacity guidance comes from tested examples and
  conservative bounds, not an exact independent character-count calculation.

The existing browser service checks DOM fit and returns PDF bytes; it does
not already return this full report. The contract/CSS adapter supplies
geometry and fit instrumentation; this feature owns the additional luminance
and ingestion-intelligence surface. Missing measurements must be identified,
not synthesized from package declarations.

## Tier 2 — accepted with judgment

- **Layout knobs as variants:** title placement zones, spacing bias, window
  clamps, density, orientation, and content modes are selectable only as
  tested variant parameters with capacity evidence, not free-form render
  knobs.
- **Render diffing:** compare per-render geometry, fit, image-spec, and
  provenance deltas. A one-field change may skip a vision pass only when
  geometry and the relevant evidence show that it did not shift.

## Tier 3 — accepted

- **Decoupled render service:** keep service/queue orchestration stable across
  dev API restarts, reusing the execution foundation delivered by the Typst
  execution feature. Do not build a competing worker. Before exposing imported
  source execution, wire its concrete prerequisite and verify the selected
  profile's actual bounds, isolation, cancellation and cleanup. Legacy trusted
  CSS remains explicitly weaker; WASM is not automatically contained.
- **Schema discoverability:** expose discoverability for the PressContent
  adapter and package/variant vocabulary through a durable schema or typed
  client surface without duplicating the artifact contract.

## Contract and content boundaries

The portable package envelope remains domain-neutral and can bind a
PressContent-specific platform adapter. The same shape must be usable for a
card-deck model without PressContent assumptions. Current content-selection
and truncation policies remain explicit in the adapter and reports: member/
highlight and collection caps, mode-dependent EPK photo selection, and
bio/story truncation are not silently removed by the programmatic surface.

Registry entries declare product identity, orientation/mode capabilities, and
bounds; templates calculate actual geometry; per-render reports record the
resolved result. This surface consumes those roles rather than mirroring
magic numbers. Imported previews and capacity declarations are inputs for
verification, not evidence by themselves.

## Transport

Design the contracts before transport. The same reviewed descriptor,
content-adapter vocabulary, fit semantics, and per-render report should serve
REST and MCP-shaped callers. Transport choice must not alter admission,
resource, cancellation, provenance, or observed-fit guarantees, and no
consumer-specific API signature is designed in this planning item.

## Acceptance evidence

- Render metadata is a projection of the accepted artifact descriptor plus
  distinct per-render observations, including resolved geometry, fit/overflow,
  image specs, luminance where implemented, observation availability, actual
  PDF page geometry, and build provenance. Font readiness/declarations are not
  relabeled as actual glyph usage.
- Dry-run fit performs layout/typesetting even if it skips PDF serialization;
  normal, equal-length/differently-wrapping, and deliberate-overflow fixtures
  demonstrate honest guidance and loud failure.
- Draft/publish iteration preserves explicit selection/truncation policy and
  does not silently drop content while moving callers to structured I/O.
- Variant parameters are tied to tested capacity and determinism evidence;
  render diffs distinguish geometry changes from timestamp/build metadata.
- Service integration exercises the verified execution foundation's bounds,
  isolation, cancellation, interruption cleanup and concurrency on the selected
  path; unavailable profiles cannot be silently replaced by legacy execution.
- REST and MCP-shaped callers share the same contract semantics; neither path
  trusts imported previews/capacity nor treats WASM as automatic isolation.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — platform package boundary and
  renderer/authoring lanes
- `docs/scribus-bridge-and-finisher.md` — domain-neutral board-game constraint
- `apps/api/src/services/press-pdf.ts` — current renderer inputs, geometry,
  and selection/truncation behavior
- `apps/api/src/services/browser-pdf.ts` — current fit/preflight behavior
- `apps/api/src/routes/press.routes.ts` — current HTTP surface
- `packages/shared/src/press.ts` — current PressContent source model

## Context

The following legacy prerequisites were already complete at migration. They are retained as historical context rather than live NextUp dependencies:
- `press-kit-template-artifact-contract`
- `press-kit-template-typst-track`
