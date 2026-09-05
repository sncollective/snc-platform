---
id: press-kit-template-registry
kind: feature
stage: done
tags: [press, templates, media-pipeline]
parent: press-kit-template-integration
depends_on: []
release_binding: null
gate_origin: null
created: 2026-09-04
updated: 2026-09-05
---

# Declarative template registry

## Brief

Introduce a declarative registry for the existing CSS/Chromium products while
preserving their observable behavior. The inventory is exactly four products:

1. the band sheet, with vertical and horizontal forms represented as variants
   of one product;
2. the release sheet;
3. the release EPK companion; and
4. the existing live-page one-pager product, which is not described as
   universally single-page merely because of its name.

Each product/variant entry declares identity, web A/B identity, light/dark
modes, orientation default, solo/triptych mode where applicable, capabilities,
and conservative geometry/capacity bounds. The registry is not an external
package-ingestion surface; reviewed package admission belongs to the artifact
contract.

The template owns layout rules and geometry calculation. Actual geometry may
depend on uploaded dimensions and content. Registry entries reference declared
slot bounds and capabilities; observed geometry and fit remain renderer output
owned by the later artifact contract. There must be no independent registry
mirror of resolved layout with magic numbers that can drift from the template.

## Fit and capacity semantics

Fit means that the selected template actually lays out/typesets the input
within its declared output geometry. Existing Chromium rendering retains that
behavior. This feature declares the capacity evidence classes and conservative
guidance; a future dry-run may skip PDF serialization only if it still runs
layout/typesetting and returns an observed fit result through the artifact
contract. Capacity is not an independent character-count calculation and must
include equal-length content that wraps differently.

The refactor names and tests the current selection/truncation policies rather
than silently removing them: collection caps, word-truncated biography/story
text, and mode-dependent EPK photo selection. Inspect the owning templates
in `apps/api/src/services/press-pdf.ts` for their exact current values;
do not turn this brief into another independently maintained limit table.
Consolidation is not permission to alter selection or overflow behavior.
The live-page one-pager keeps its own pagination policy rather than being
forced through the curated templates' single-page assertion.

## Product and sibling coordination

- The registry remains an independent starting point (`depends_on: []`). It
  consolidates the product inventory and declared capabilities without waiting
  for portable primitives or package tooling.
- `press-kit-template-picker-and-image-specs` consumes this registry
  transitively through its artifact-contract dependency. Its image-spec and
  variant surfaces must use declared capabilities and renderer evidence, not a
  hand-written duplicate.
- `press-kit-programmatic-surface` consumes the contract's per-render report
  for its manifest; this registry remains the producer of product identity and
  declared capabilities, not observed render truth.

## Simplification opportunity

- Consolidate hand-wired registration in `apps/api/src/services/press-pdf.ts`
  and `apps/api/src/routes/press.routes.ts` into declarative product/variant
  entries.
- Keep route behavior, explicit content selection/truncation, and loud fit
  failures while deleting duplicated registration knowledge.
- Keep geometry calculation in templates and observed geometry in render
  reports; do not create a second layout engine or a magic-number mirror.

## Acceptance evidence

- The registry contains the four products above, with band orientation as
  variants rather than separate products, and records web identity/modes,
  orientation defaults, solo/triptych capabilities, and declared slot bounds.
- Existing public render routes and the live-page product resolve through the
  registry without changing their output, fit failures, or explicit
  selection/truncation policies.
- Each variant declares normal, equal-length/differently-wrapping, and
  deliberate-overflow evidence classes plus conservative guidance. Existing
  renderer/integration tests preserve current fit behavior; full observed
  fixture execution and dry-run/report semantics belong to the artifact
  contract, not this registry.
- Image-spec consumers receive logical slot references and template-owned
  geometry resolvers from this registry and later derive ratio/pixel guidance
  through the artifact contract, including uploaded-dimension/content effects,
  without copying independent layout constants.
- The registry does not parse, admit, or execute external Typst/IDML packages;
  those concerns belong to the artifact-contract and adapter features.

## Foundation references

- `docs/typesetting-toolchain-landscape.md` — template and design-primitives
  direction
- `docs/scribus-bridge-and-finisher.md` — domain-neutral package constraint
- `apps/api/src/services/press-pdf.ts` — four product render paths and current
  selection/truncation behavior
- `apps/api/src/services/browser-pdf.ts` — layout fit/preflight behavior
- `apps/api/src/routes/press.routes.ts` — public product route mapping
- `packages/shared/src/press.ts` — PressContent and current image-slot model

## Design decisions

- **Foundation grounding**: `docs/typesetting-toolchain-landscape.md`, `docs/scribus-bridge-and-finisher.md`, and the parent epic are the equivalent design foundations for this pass. The conventional VISION/SPEC/ARCHITECTURE files are absent; no boilerplate replacements are created.
- **Boundary**: keep this as an API-side typed registry and adapter seam over the existing CSS/Chromium renderers. The registry owns product identity, variant capability declarations, and references to template-owned slot calculators; it does not become a package-ingestion, universal-layout, or public picker API.
- **Renderer authority**: `apps/api/src/services/press-pdf.ts` remains the owner of markup, CSS, geometry, image target calculation, selection/truncation, and PDF options. Registry entries point at those calculations rather than copying their numeric constants.
- **Capacity/report boundary**: this feature records the three required fixture classes (`normal`, `equal-wrap`, and `overflow`) and conservative guidance as declarations. Full observed fit/dry-run reports, report schemas/API, and contract-level fixture execution belong to `press-kit-template-artifact-contract`; this registry does not invent them.
- **Web identity**: registry metadata records that the associated press web surface supports Template A and Template B and both light/dark export modes. The existing web selector in `apps/web/src/components/press/press-page.tsx` remains unchanged; no UI or whole-site primitive migration is introduced.
- **Compatibility**: route paths, query options, authentication, rate limits, response headers, PDF bytes, fit behavior, and existing error wording remain as-is. Existing direct renderer exports remain structurally source-compatible; wrappers only centralize route dispatch.
- **Stories**: no child stories. Registry types, four registrations, renderer references, route rewiring, and their equivalence tests form one tightly coupled seam with no useful independent checkpoint; layer-per-story decomposition would add ceremony without a durable boundary.
- **Discovery posture**: direct-read only after the scope probe. The source and tests identify all four renderer paths and their current policies; no exploratory fan-out or new artifact experiment is needed.

## Architectural options

### Option 1 — keep route-local dispatch and add metadata beside it

Add a metadata object while leaving each route importing and calling its current
renderer directly. This is the smallest code movement, but it leaves product
registration split between `press.routes.ts` and `press-pdf.ts`; future contract
consumers would have to rediscover the same four products and route behavior.

### Option 2 — typed product registrations with renderer/layout adapters

Add one API-only registry module with specialized registrations for the band
sheet, release sheet, release EPK, and live-page one-pager. Each registration
contains its own typed variants, identity/mode/pagination declarations, and
references to template-owned slot calculators, plus the existing renderer
function as its adapter. Routes dispatch through the product property while
retaining their current auth, validation, and error mapping. This centralizes
inventory without introducing a generic renderer or independent geometry table.

### Option 3 — generic catalog and capability lookup service

Represent every product as an untyped catalog row and expose generic lookup,
render, capacity, and geometry APIs. This could serve a future picker, but it
would force unrelated products into one input union, create a second layout
authority, and prematurely define the artifact-contract/report surface.

## Architectural choice

**Choose Option 2: typed product registrations with renderer/layout adapters.**
It gives the artifact-contract and later picker a single inventory while keeping
inputs, modes, and errors product-specific. Option 1 does not remove the current
registration duplication. Option 3 spends complexity on external ingestion,
observed reports, and a universal renderer that this independent feature is
explicitly not allowed to own.

The dependency direction is one-way: `press-template-registry.ts` imports the
existing renderer functions and template-owned geometry/resolution helpers from
`press-pdf.ts`; `press-pdf.ts` must not import the registry at runtime. Routes
import the registry and keep the existing `BrowserPdfSinglePageFitError` mapping.
If a renderer needs registry result types, use type-only imports or structural
local types so module initialization cannot form a runtime cycle.

## Implementation Units

### Unit 1: Typed registry vocabulary and four product registrations (trickiest unit)

**Files**:
- `apps/api/src/services/press-template-registry.ts` (new)
- `apps/api/src/services/press-pdf.ts` (extract named input/resolution types and helpers without changing renderer behavior)
- `apps/api/tests/services/press-template-registry.test.ts` (new)
- `apps/api/tests/services/press-pdf.test.ts`

The registry is an internal API service module, not a database-backed catalog.
The real-world object is a reviewed product/variant entry: a known way to
produce one press artifact from the current content model. A declaration says
what the product supports; layout functions and the selected renderer say what
an actual input did. The declaration never becomes a render report by being
looked up.

The module defines product-specific inputs from the existing renderer
signatures, rather than inventing a broad `unknown` request:

```ts
import type {
  PressContent,
  PressImageSlotName,
  ReleaseOneSheet,
} from "@snc/shared";
import {
  EXPORT_VOICES,
  ONE_SHEET_ORIENTATIONS,
  PDF_EXPORT_THEMES,
  renderCreatorOneSheetPdf,
  renderOnePagerPdf,
  renderReleaseEpkPdf,
  renderReleaseOneSheetPdf,
  resolveCreatorOneSheetOrientation,
  resolveReleaseEpkMode,
} from "./press-pdf.js";
import type { OneSheetOrientation } from "./press-pdf.js";

export { ONE_SHEET_ORIENTATIONS, PDF_EXPORT_THEMES };

export const PRESS_PRODUCT_IDS = [
  "band-sheet",
  "release-sheet",
  "release-epk",
  "live-page-one-pager",
] as const;
export type PressProductId = (typeof PRESS_PRODUCT_IDS)[number];
export type PressWebIdentity = "A" | "B";
export type PressContentMode = "standard" | "solo" | "triptych";
export type PressOrientation = "horizontal" | "vertical" | "portrait" | "web";
export type PressCapacityFixtureKind = "normal" | "equal-wrap" | "overflow";
export interface PressSlotGeometry<Slot extends PressImageSlotName = PressImageSlotName> {
  readonly slot: Slot;
  readonly widthPx: number;
  readonly heightPx: number;
  /** Actual requested raster aspect, not the nominal web-slot ratio. */
  readonly ratio: number;
  /** Why this resolved value may differ between otherwise similar inputs. */
  readonly variesWith: readonly ("content" | "uploaded-dimensions" | "variant")[];
}

export interface TemplateSlotReference<
  Input,
  Slot extends PressImageSlotName = PressImageSlotName,
> {
  readonly slot: Slot;
  readonly resolve: (input: Input) => Promise<readonly PressSlotGeometry<Slot>[]>;
}

export interface PressVariantDeclaration<Input> {
  readonly webIdentity: {
    readonly supported: readonly ["A", "B"];
    readonly selection: "content.template" | "associated-content";
  };
  readonly exportVoices: typeof EXPORT_VOICES;
  readonly themes: typeof PDF_EXPORT_THEMES;
  readonly orientation: {
    readonly default: PressOrientation;
    readonly supported: readonly PressOrientation[];
  };
  readonly contentMode: {
    readonly default: PressContentMode;
    readonly supported: readonly PressContentMode[];
  };
  readonly pagination: "single-page" | "web-pagination";
  readonly geometry: {
    readonly authority: "template-layout";
    readonly bounds: "resolved-by-template";
  };
  readonly slotReferences: readonly TemplateSlotReference<Input>[];
  readonly capacity: {
    readonly bounds: "guidance-only";
    readonly evidenceStatus: "not-measured-by-registry";
    readonly authority: "template-layout";
    readonly guidance: "conservative";
    readonly fixtureKinds: readonly [
      "normal",
      "equal-wrap",
      "overflow",
    ];
    /** Observed reports are owned by the later artifact contract. */
    readonly observations: "artifact-contract";
  };
}

export type BandSheetLayoutInput = {
  readonly creator: Parameters<typeof renderCreatorOneSheetPdf>[0]["creator"];
  readonly content: PressContent;
  readonly orientation: Exclude<OneSheetOrientation, "auto">;
};
export type ReleaseSheetLayoutInput = Pick<
  Parameters<typeof renderReleaseOneSheetPdf>[0],
  "release" | "creatorId"
>;
export type ReleaseEpkLayoutInput = Pick<
  Parameters<typeof renderReleaseEpkPdf>[0],
  "release" | "creatorId"
>;
export type LivePageLayoutInput = Pick<
  Parameters<typeof renderOnePagerPdf>[0],
  "pageUrl"
>;

export interface BandSheetVariantBase
  extends PressVariantDeclaration<BandSheetLayoutInput> {
  readonly contentMode: {
    readonly default: "standard";
    readonly supported: readonly ["standard"];
  };
}

export interface HorizontalBandSheetVariant extends BandSheetVariantBase {
  readonly id: "horizontal";
  readonly orientation: {
    readonly default: "horizontal";
    readonly supported: readonly ["horizontal"];
  };
}

export interface VerticalBandSheetVariant extends BandSheetVariantBase {
  readonly id: "vertical";
  readonly orientation: {
    readonly default: "vertical";
    readonly supported: readonly ["vertical"];
  };
}

export type BandSheetVariant =
  | HorizontalBandSheetVariant
  | VerticalBandSheetVariant;

export interface BandSheetRegistration {
  readonly productId: "band-sheet";
  readonly label: "Creator band sheet";
  readonly defaultOrientation: "auto";
  readonly variants: readonly [HorizontalBandSheetVariant, VerticalBandSheetVariant];
  readonly resolveVariant: (
    requested: OneSheetOrientation,
    content: Pick<PressContent, "banner" | "aboutPhoto">,
  ) => BandSheetVariant;
  readonly render: typeof renderCreatorOneSheetPdf;
}

export interface ReleaseSheetVariant
  extends PressVariantDeclaration<ReleaseSheetLayoutInput> {
  readonly id: "standard";
  readonly orientation: {
    readonly default: "portrait";
    readonly supported: readonly ["portrait"];
  };
  readonly contentMode: {
    readonly default: "standard";
    readonly supported: readonly ["standard"];
  };
}

export interface ReleaseSheetRegistration {
  readonly productId: "release-sheet";
  readonly label: "Release one-sheet";
  readonly variants: readonly [ReleaseSheetVariant];
  readonly render: typeof renderReleaseOneSheetPdf;
}

export interface ReleaseEpkVariantBase
  extends PressVariantDeclaration<ReleaseEpkLayoutInput> {
  readonly orientation: {
    readonly default: "portrait";
    readonly supported: readonly ["portrait"];
  };
}

export interface SoloReleaseEpkVariant extends ReleaseEpkVariantBase {
  readonly id: "solo";
  readonly contentMode: {
    readonly default: "solo";
    readonly supported: readonly ["solo"];
  };
}

export interface TriptychReleaseEpkVariant extends ReleaseEpkVariantBase {
  readonly id: "triptych";
  readonly contentMode: {
    readonly default: "triptych";
    readonly supported: readonly ["triptych"];
  };
}

export interface ReleaseEpkRegistration {
  readonly productId: "release-epk";
  readonly label: "Release EPK companion";
  readonly variants: readonly [SoloReleaseEpkVariant, TriptychReleaseEpkVariant];
  readonly resolveMode: (release: ReleaseOneSheet) => "solo" | "triptych";
  readonly render: typeof renderReleaseEpkPdf;
}

export interface LivePageOnePagerVariant
  extends PressVariantDeclaration<LivePageLayoutInput> {
  readonly id: "web";
  readonly orientation: {
    readonly default: "web";
    readonly supported: readonly ["web"];
  };
  readonly contentMode: {
    readonly default: "standard";
    readonly supported: readonly ["standard"];
  };
}

export interface LivePageOnePagerRegistration {
  readonly productId: "live-page-one-pager";
  readonly label: "Live-page one-pager";
  readonly variants: readonly [LivePageOnePagerVariant];
  readonly render: typeof renderOnePagerPdf;
}

export interface PressTemplateRegistry {
  readonly bandSheet: BandSheetRegistration;
  readonly releaseSheet: ReleaseSheetRegistration;
  readonly releaseEpk: ReleaseEpkRegistration;
  readonly livePageOnePager: LivePageOnePagerRegistration;
}

export const PRESS_TEMPLATE_REGISTRY: PressTemplateRegistry = {
  // Four entries are explicit and exhaustive; no dynamic package discovery.
  bandSheet: bandSheetRegistration,
  releaseSheet: releaseSheetRegistration,
  releaseEpk: releaseEpkRegistration,
  livePageOnePager: livePageOnePagerRegistration,
};
```

The signatures above describe the required boundary, not a mandate to repeat
all literal metadata in separate per-variant interfaces. Prefer `as const`
object inference and a small shared constraint over parallel type and data
tables. Keep product render signatures inferred from existing functions.
`ONE_SHEET_ORIENTATIONS` and
`PDF_EXPORT_THEMES`
remain the existing canonical tuples (the registry may re-export them for route
schemas, but must not create a second tuple). Every variant declares both A/B
association and light/dark/voice capability, while print-only variants mark
that their web identity is `associated-content`; the live-page variant marks
`content.template` selection.

The concrete declarations are intentionally small:

- **Band sheet**: exactly `horizontal` and `vertical` variants; default
  request orientation `auto` at product level, resolved by the
  existing policy: banner → horizontal, otherwise about photo → vertical,
  otherwise horizontal. Content mode is `standard`; pagination is
  `single-page`; slots reference the current banner/about/member/cover
  calculations. Members remain capped at the first four, highlights at the
  first three horizontal or first two vertical, and the pinned densities stay
  normal horizontal / compact vertical.
- **Release sheet**: one `standard` portrait variant, `single-page`, with the
  current cover-art slot calculation and release-row filtering. It does not
  acquire creator-band orientation or EPK modes.
- **Release EPK**: `solo` and `triptych` portrait variants, both
  `single-page`; `resolveMode` returns `triptych` exactly when
  `release.photos.length >= 3`, otherwise `solo`. The existing hero/body photo
  index policy stays in `releaseEpkSheet`: solo uses the first hero and second
  body photo; triptych uses photos 0–2 for the composed hero and photo 3 for the
  body; one-photo input remains bodyless. Lyric pulls remain capped at four and
  story text remains word-truncated at 700.
- **Live-page one-pager**: one `web` variant with `web-pagination`, not
  `single-page`; it keeps URL loading, script blocking, A/B page identity,
  voice scope, and light/dark theme attributes. Its slot references are empty
  because web image delivery belongs to the existing page payload path.

The `slotReferences` call named helpers extracted from the current templates:

```ts
export const resolveCreatorOneSheetSlotGeometry = async (
  input: BandSheetLayoutInput,
): Promise<readonly PressSlotGeometry[]>;

export const resolveReleaseSheetSlotGeometry = async (
  input: ReleaseSheetLayoutInput,
): Promise<readonly PressSlotGeometry[]>;

export const resolveReleaseEpkSlotGeometry = async (
  input: ReleaseEpkLayoutInput,
): Promise<readonly PressSlotGeometry[]>;
```

Name the helpers and their output as planned image/raster targets in the
implementation: width/height here mean requested raster pixels, not physical
page boxes or observed geometry. A nominal shared web-slot ratio can differ
from the actual print target's width/height ratio. The contract will own
post-layout boxes later. Declarations of required fixture classes are marked
unmeasured until evidence exists; labels such as `fixture-backed-conservative`
must not be presented as proof that the registry measured capacity.

These helpers remain in `apps/api/src/services/press-pdf.ts` beside the
functions they serve. They reuse the existing retained image specs and
`memberWindowHeight`/uploaded-dimension path; a member geometry may therefore
vary with uploaded dimensions and a variant. The registry stores function
references and logical slot names, not a copy of `2294`, `1163`, `188`, `225`,
`413`, `656`, or any other template magic number. The helpers and renderers
must consume the same extracted calculation so a later slot consumer cannot
drift from the PDF path. Geometry references are internal declarations, not a
full render report or a public endpoint.

**Acceptance Criteria**:
- [ ] `PRESS_TEMPLATE_REGISTRY` has exactly the four product properties above;
  band orientation is represented by two variants, not two products.
- [ ] Every variant declares product/web association, all four export voices,
  light/dark themes, orientation, content mode, pagination, template-owned
  geometry ownership, guidance with explicit unmeasured capacity status,
  and the three required fixture kinds.
- [ ] `resolveVariant("auto", ...)` preserves banner/about/empty precedence;
  explicit orientation is unchanged, and `resolveMode` preserves the
  `< 3`/`>= 3` EPK split.
- [ ] Slot references resolve through the current template-owned calculations;
  no registry-owned duplicate geometry constants or character-count oracle is
  introduced.
- [ ] Registry imports do not cause a runtime cycle with `press-pdf.ts`.

### Unit 2: Renderer adapter seam and selection-policy preservation

**Files**:
- `apps/api/src/services/press-pdf.ts`
- `apps/api/tests/services/press-pdf.test.ts`
- `apps/api/tests/services/browser-pdf.test.ts` (read-only regression; no edit unless an adapter option contract actually changes)

Extract named input types and the two policy resolvers without changing the
existing renderer function signatures or output. The renderer continues to
own all markup/CSS and calls the same `renderBrowserPdf` options:

```ts
export type RenderCreatorOneSheetInput = Parameters<typeof renderCreatorOneSheetPdf>[0];
export type RenderReleaseOneSheetInput = Parameters<typeof renderReleaseOneSheetPdf>[0];
export type RenderReleaseEpkInput = Parameters<typeof renderReleaseEpkPdf>[0];
export type RenderOnePagerInput = Parameters<typeof renderOnePagerPdf>[0];

export const resolveCreatorOneSheetOrientation: (
  requested: OneSheetOrientation,
  content: Pick<PressContent, "banner" | "aboutPhoto">,
) => Exclude<OneSheetOrientation, "auto">;

export const resolveReleaseEpkMode: (
  release: ReleaseOneSheet,
) => "solo" | "triptych";
```

`renderCreatorOneSheetPdf` keeps accepting `orientation: "auto"` for existing
callers and delegates to `resolveCreatorOneSheetOrientation`. The registry's
route adapter resolves the variant first and passes the canonical orientation;
this double-use is harmless and ensures direct callers and routes share one
policy. `renderReleaseEpkPdf` keeps deriving mode and selecting images in the
existing private `releaseEpkSheet`; the exported `resolveReleaseEpkMode` names
the same threshold for registry metadata without moving selection into a
second renderer.

Do not remove or alter the current policies: first four band members; horizontal
first three / vertical first two highlights; first paragraph and 440-character
bio treatment; member bio limits (60 vertical, 72 horizontal); seven fan
entries; five listening destinations; vertical one quote / horizontal two;
EPK first four lyric pulls, 700-character word-truncated story, and
mode-dependent photo indices. Preserve `ValidationError` for QR-length and
asset validation failures and pass `BrowserPdfSinglePageFitError` unchanged.
`renderOnePagerPdf` must continue omitting `singlePage`, while curated sheets
continue passing `singlePage: true`; EPK continues passing `refineCreditWraps`
and half-Letter `pageSize`.

**Acceptance Criteria**:
- [ ] Calling each existing renderer directly and through its registry adapter
  produces the same `renderBrowserPdf` input for the same fixture (including
  URL/body replacement, attributes, style, single-page flag, page size, and
  credit-wrap refinement).
- [ ] Normal, equal-length/differently-wrapping, and deliberate-overflow
  fixtures continue through real layout/fit behavior where existing integration
  coverage exercises it; the registry does not replace layout with arithmetic.
- [ ] Existing selection, truncation, image-dimension, QR, and fit-error tests
  remain meaningful and pass without changing their externally visible wording.
- [ ] No `BrowserPdfOptions` or web component contract changes are needed.

### Unit 3: Route dispatch through the registry (no public contract change)

**Files**:
- `apps/api/src/routes/press.routes.ts`
- `apps/api/tests/routes/press.test.ts`

Replace route-local imports of individual PDF renderers with the corresponding
specialized registry adapters. The route remains the HTTP composition root:
validation, optional auth, rate limiter, profile/config lookup, response
headers, and `BrowserPdfSinglePageFitError` → `ValidationError` mappings stay
in place. Query schemas continue to derive from the existing orientation/theme
tuple values and retain their defaults (`orientation: "auto"`, `theme: "light"`).
The custom QR `url` remains optional and HTTP(S)-validated by the same schema.

The dispatch shape is explicit rather than a generic product lookup:

```ts
const bandVariant = PRESS_TEMPLATE_REGISTRY.bandSheet.resolveVariant(
  query.orientation,
  content,
);
const buffer = await PRESS_TEMPLATE_REGISTRY.bandSheet.render({
  creator: { /* current profile projection */ },
  content,
  pressPageUrl: pressPageUrl(creatorPath),
  exportIdentity: { /* current Records + handle/color + query.theme */ },
  ...(query.url ? { destinationUrl: query.url } : {}),
  orientation: bandVariant.orientation.default,
});
```

Release one-sheet and EPK routes call their typed `.render` properties. The
live-page one-pager calls `.livePageOnePager.render` with only `pageUrl` and
`exportIdentity`, so it cannot accidentally inherit curated `singlePage` or
body replacement options. Keep the JSON release/content routes and the web
A/B selector outside this dispatch; they are not PDF template execution.

Keep all current error semantics exactly:

- creator one-sheet fit failures remain the existing actionable 400 text;
- EPK fit failures remain the existing half-Letter mapping and wording;
- route validation remains 400, missing/disabled creators/releases remain 404,
  auth/permission behavior remains 401/403, and renderer/storage failures
  continue through the existing global error handler.

**Acceptance Criteria**:
- [ ] All four PDF endpoints invoke only their matching typed registry adapter;
  no route-local product/variant table remains.
- [ ] Existing route tests still prove auth, 404, rate-limit, theme/orientation,
  custom URL, PDF headers, and both fit-error mappings.
- [ ] A route adapter test proves the auto band request resolves the same
  canonical orientation as the direct renderer and that EPK mode selection is
  not exposed as a free-form route knob.
- [ ] No public route path, query parameter, response schema, filename, status,
  or generated PDF behavior changes.

## Implementation Order

1. Extract named policy/layout references from `apps/api/src/services/press-pdf.ts`
   while retaining its current renderer signatures and output.
2. Add `apps/api/src/services/press-template-registry.ts` with exactly four
   typed registrations and focused inventory/resolver tests.
3. Rewire the four PDF route handlers through their specialized registry
   adapters, then update the existing route mocks/assertions and run the
   direct renderer seam equivalence tests.
4. Run existing API unit tests plus the bounded integration PDF/fit checks. Do
   not add a screenshot audit: direct renderer seam and existing Chromium
   integration evidence are the appropriate proof for this no-UI consolidation.

## Simplification

- Delete duplicated route knowledge about which renderer owns each product;
  keep the renderer functions and route handlers as the stable implementation
  and HTTP boundaries.
- Name auto-orientation and EPK-mode policy once so registry declarations and
  renderers cannot silently diverge.
- Keep `browser-pdf.ts`, `packages/shared/src/press.ts`, all web press
  components/CSS, and public payload schemas untouched unless implementation
  evidence finds a necessary type-only import adjustment.
- Do not add a dynamic catalog endpoint, package parser/admission, capacity
  arithmetic, report schema/API, universal layout engine, public picker, or
  generic render abstraction.
- Do not remove current arrays, truncation, pagination, theme, auth, or error
  behavior merely because a registry exists.

## Testing

- **Registry inventory/resolution unit test** — one focused test file asserts
  exact four-product inventory, two band variants, A/B association, themes,
  orientation defaults, solo/triptych declarations, pagination distinction,
  slot-reference ownership, and auto/mode resolver edges. It does not snapshot
  the whole object or test every repeated metadata field separately.
- **Direct renderer seam equivalence** — extend `press-pdf.test.ts` with the
  existing `renderBrowserPdf` mock and compare captured options for direct and
  registry adapter calls. This protects output-preserving wiring without
  requiring a public screenshot audit.
- **Route adapter regression** — retain `routes/press.test.ts` and mock the
  registry's specialized adapters. Assert exact current input projections and
  preserve the existing rate-limit, auth, 404, validation, PDF-header, and
  mixed fit-error mapping assertions. Do not rewrite error wording while
  changing dispatch.
- **Layout evidence** — keep the existing Chromium integration coverage in
  `apps/api/tests/integration/library.test.ts`, including one-page PDF output
  and deliberate overflow. If the implementation changes a shared geometry
  calculator, add the equal-length/differently-wrapping fixture there; do not
  create a new capacity API or duplicate fixture harness here.
- **No new web tests** — the A/B selector and light/dark CSS behavior are
  unchanged and remain covered by existing web tests. No UI is introduced.
- **No new browser adapter ceremony** — `browser-pdf.ts` options and fit
  algorithm are not changed, so its current unit tests are regression evidence,
  not a new registry test target.

## Risks

- **Registry/layout drift (highest risk).** A future consumer could treat static
  metadata as exact geometry, or a copied number could diverge from a template.
  Mitigation: slot declarations contain references to named calculators in
  `press-pdf.ts`; renderers and references share those calculators; registry
  tests assert the ownership marker and no independent capacity oracle exists.
- **Auto-orientation regression.** Moving the banner/about/empty precedence can
  change generated output for existing `orientation=auto` requests. Mitigation:
  test all three inputs and keep the direct renderer calling the same exported
  resolver before rendering.
- **EPK mode/photo regression.** A generic variant adapter could accidentally
  select photos by variant rather than the current length threshold and indexes.
  Mitigation: preserve `releaseEpkSheet` as the sole selection owner and test
  0/1/2/3/4-photo inputs through its existing renderer seam.
- **Live-page pagination regression.** A generic PDF adapter could add
  `singlePage` or body replacement to the live page. Mitigation: give it its
  own typed `renderOnePagerPdf` signature, `web-pagination` metadata, and a
  route test that inspects the existing options.
- **Error-contract regression.** Wrappers can catch or reword fit errors while
  moving route imports. Mitigation: do not catch in the registry; preserve the
  route's current `BrowserPdfSinglePageFitError` branches and exact messages.
- **Runtime import-cycle/mock fragility.** Registry imports renderer functions,
  while route tests mock module boundaries. Mitigation: renderer code never
  imports registry at runtime; registry tests use the existing dynamic-mock
  pattern where needed; route tests mock one registry object rather than four
  renderer modules.
- **Capacity scope creep.** The broad acceptance language could invite a
  second report schema or character-count table. Mitigation: declarations name
  fixture classes and conservative guidance only; observed fit, dry-run, and
  declaration-vs-observation semantics remain explicitly deferred to the
  artifact-contract feature.

## Pre-mortem

If this design failed in production, the most likely cause would be a registry
entry that looks authoritative while the current renderer still has a hidden
selection or geometry rule. The fallback is to remove that field from the
registry and leave it template-owned, not to add a second layout engine. The
implementation must be least confident around dynamic member image height,
EPK mode-dependent photo selection, and the live-page pagination distinction;
those are specifically fenced by named calculator references and direct option
comparisons. A public screenshot audit is intentionally not a prerequisite:
there is no UI change, and the existing Chromium integration plus direct seam
proof are the evidence that can be reproduced in this feature's boundary.

## Design handoff

- **Chosen narrow boundary**: one API registry module plus current renderer
  helpers and route adapters; no shared schema, web/UI, package, report, or
  experiment changes.
- **Stories**: none; implement the feature as one cohesive owner bundle.
- **Downstream note**: artifact-contract owns observed render reports and full
  capacity fixture execution. Picker/image-spec and programmatic consumers must
  consume the registry's declarations through that contract rather than adding
  a duplicate catalog or geometry table.

## Implementation notes
- Execution capability: Luna xhigh; one cohesive API service/route bundle with no child-story coordination.
- Review weight: standard (project/default); caller owns the single Astra review pass.
- Files changed: `apps/api/src/services/press-template-registry.ts`, `apps/api/src/services/press-pdf.ts`, `apps/api/src/routes/press.routes.ts`, `apps/api/tests/services/press-template-registry.test.ts`, `apps/api/tests/services/press-pdf.test.ts`, and `apps/api/tests/routes/press.test.ts`.
- Tests added/removed: registry inventory/capability/resolver/adapter-reference tests; direct planned-raster-target to actual imgproxy-input tests for creator and EPK templates; EPK 0/1/2/3/4-photo policy regression; route registry-dispatch, auto-orientation, and EPK fit-mapping tests. No tests removed.
- Simplification: consolidated four route renderer imports behind one explicit registry, reused template-owned image-target calculators for registry geometry, and named auto-orientation and EPK mode policies without adding a generic renderer or capacity oracle.
- Discrepancies from design: used shared `as const` metadata defaults and inferred registration/variant types instead of duplicating the design's per-variant interfaces; planned target geometry remains in `press-pdf.ts` and is re-exported structurally to keep the renderer independent of the registry. Slot references retain logical slot labels while their template resolver returns the complete planned-target set for that product, avoiding wrapper-only resolver functions.
- Adjacent issues parked: `idea-press-planner-boundary-hardening` captures the
  review's non-blocking selection-drift and pre-I/O ownership follow-ups.
- Evidence: `bun run --filter @snc/api build` passed (no-op API build); `bun run --filter @snc/api typecheck` passed; final `bun run --filter @snc/api test:unit` passed (127 files, 2063 tests) with output captured in `/tmp/press-registry-unit-final.log`; `bun run --filter @snc/api test:integration` passed (12 files, 56 tests) in `/tmp/press-registry-integration-after.log`, matching the supplied pre-change baseline in `/tmp/press-registry-integration-before.log`. Focused registry/PDF/route unit tests passed (3 files, 85 tests) after the final additions.

## Review (2026-09-05)

**Verdict:** Approve with comments.

**Review policy:** standard (default), one fresh-context Astra xhigh pass on
implementation ae9ac44 against 66eac9e. No material current-cycle blockers;
no repeat review is required. No child stories were created. Keep the full
feature active at done while its parent epic remains active.

**Verification:** the implementation owner passed API build, typecheck,
2,063 unit tests and 56 integration tests. The receiving orchestrator
independently reran typecheck and the focused 85-test registry/PDF/route
suite. Astra additionally compared actual pre/post renderer source across
313 fixtures with mocked infrastructure and real QR generation: markup,
CSS, browser options, image requests/downloads and errors matched across
all four products, voices/themes, orientation precedence, overages, EPK
photo counts and missing/foreign assets. This is differential renderer
seam evidence, not 313 real-browser visual certifications.

**Blockers:** none.

**Important:** accepted but non-blocking, parked together as
`idea-press-planner-boundary-hardening`:
- Planner and renderer repeat some selection caps/indices. Current outputs
  agree; share small selection helpers before future changes create drift.
- The creator planner's ownership precondition is implicit before dimension
  reads. The reported foreign legacy key read matches existing member-render
  behavior, and no new public planner endpoint was added. Harden the
  ownership/library-access boundary before exposing arbitrary caller input.

**Other correction:** the parent epic said this feature supplies tested
capacity examples. Its current description now says unmeasured fixture
requirements; actual observations remain the artifact contract's work.

**Accepted limits:** planned raster targets are not observed physical boxes
or guaranteed delivery. A broken triptych can fall back to a different solo
raster target; an unavailable/foreign asset can be planned but omitted.
Triptych size describes its SVG composition canvas, not three source-image
requests. These facts must remain explicit when downstream consumers use
the planners. Raw byte reproducibility, full capacity reporting, public
package ingestion and new visual certification remain out of scope.

**Rejected proposals:** none. Closure is the standard single-pass
adjudicate-and-finish path; only the registry is complete, not the epic.
