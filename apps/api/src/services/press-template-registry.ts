import type { PressContent, PressImageSlotName } from "@snc/shared";

import {
  EXPORT_VOICES,
  ONE_SHEET_ORIENTATIONS,
  PDF_EXPORT_THEMES,
  defaultDestinationUrl,
  prepareCreatorOneSheet,
  prepareLivePage,
  prepareReleaseEpk,
  prepareReleaseSheet,
  renderCreatorOneSheetPdf,
  renderOnePagerPdf,
  renderReleaseEpkPdf,
  renderReleaseOneSheetPdf,
  resolveCreatorOneSheetOrientation,
  resolveCreatorOneSheetSlotGeometry,
  resolveReleaseEpkMode,
  resolveReleaseEpkSlotGeometry,
  resolveReleaseSheetSlotGeometry,
} from "./press-pdf.js";
import type {
  CreatorOneSheetSlotGeometryInput,
  PlannedPressImageTarget,
  RenderCreatorOneSheetInput,
  RenderOnePagerInput,
  RenderReleaseEpkInput,
  RenderReleaseOneSheetInput,
} from "./press-pdf.js";

export { EXPORT_VOICES, ONE_SHEET_ORIENTATIONS, PDF_EXPORT_THEMES, defaultDestinationUrl };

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
export type PressSlotGeometry<Slot extends PressImageSlotName = PressImageSlotName> =
  PlannedPressImageTarget<Slot>;

export interface TemplateSlotReference<
  Input,
  Slot extends PressImageSlotName = PressImageSlotName,
> {
  readonly slot: Slot;
  /** Resolve every planned target for the template; callers select the named slot. */
  readonly resolve: (input: Input) => Promise<readonly PressSlotGeometry<Slot>[]>;
}

export interface PressVariantDeclaration<Input> {
  readonly webIdentity: {
    readonly supported: readonly [PressWebIdentity, PressWebIdentity];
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
    readonly observations: "artifact-contract";
  };
}

export type BandSheetLayoutInput = CreatorOneSheetSlotGeometryInput;
export type ReleaseSheetLayoutInput = Pick<
  RenderReleaseOneSheetInput,
  "release" | "creatorId"
>;
export type ReleaseEpkLayoutInput = Pick<RenderReleaseEpkInput, "release" | "creatorId">;
export type LivePageLayoutInput = Pick<RenderOnePagerInput, "pageUrl">;

const PRINT_VARIANT_DEFAULTS = {
  webIdentity: {
    supported: ["A", "B"],
    selection: "associated-content",
  },
  exportVoices: EXPORT_VOICES,
  themes: PDF_EXPORT_THEMES,
  pagination: "single-page",
  geometry: {
    authority: "template-layout",
    bounds: "resolved-by-template",
  },
  capacity: {
    bounds: "guidance-only",
    evidenceStatus: "not-measured-by-registry",
    authority: "template-layout",
    guidance: "conservative",
    fixtureKinds: ["normal", "equal-wrap", "overflow"],
    observations: "artifact-contract",
  },
} as const;

const WEB_VARIANT_DEFAULTS = {
  ...PRINT_VARIANT_DEFAULTS,
  webIdentity: {
    supported: ["A", "B"],
    selection: "content.template",
  },
  pagination: "web-pagination",
} as const;

const bandSlotReferences = [
  { slot: "banner", resolve: resolveCreatorOneSheetSlotGeometry },
  { slot: "about", resolve: resolveCreatorOneSheetSlotGeometry },
  { slot: "member", resolve: resolveCreatorOneSheetSlotGeometry },
  { slot: "cover", resolve: resolveCreatorOneSheetSlotGeometry },
] as const satisfies readonly TemplateSlotReference<BandSheetLayoutInput>[];

const releaseSlotReferences = [
  { slot: "cover", resolve: resolveReleaseSheetSlotGeometry },
] as const satisfies readonly TemplateSlotReference<ReleaseSheetLayoutInput>[];

const epkSlotReferences = [
  { slot: "banner", resolve: resolveReleaseEpkSlotGeometry },
  { slot: "gallery", resolve: resolveReleaseEpkSlotGeometry },
  { slot: "cover", resolve: resolveReleaseEpkSlotGeometry },
] as const satisfies readonly TemplateSlotReference<ReleaseEpkLayoutInput>[];

const horizontalBandSheetVariant = {
  ...PRINT_VARIANT_DEFAULTS,
  id: "horizontal",
  orientation: {
    default: "horizontal",
    supported: ["horizontal"],
  },
  contentMode: {
    default: "standard",
    supported: ["standard"],
  },
  slotReferences: bandSlotReferences,
} as const satisfies PressVariantDeclaration<BandSheetLayoutInput> & {
  readonly id: "horizontal";
};

const verticalBandSheetVariant = {
  ...PRINT_VARIANT_DEFAULTS,
  id: "vertical",
  orientation: {
    default: "vertical",
    supported: ["vertical"],
  },
  contentMode: {
    default: "standard",
    supported: ["standard"],
  },
  slotReferences: bandSlotReferences,
} as const satisfies PressVariantDeclaration<BandSheetLayoutInput> & {
  readonly id: "vertical";
};

const bandSheetVariants = [horizontalBandSheetVariant, verticalBandSheetVariant] as const;

const bandSheetRegistration = {
  productId: "band-sheet",
  label: "Creator band sheet",
  defaultOrientation: "auto",
  variants: bandSheetVariants,
  resolveVariant: (
    requested: (typeof ONE_SHEET_ORIENTATIONS)[number],
    content: Pick<PressContent, "banner" | "aboutPhoto">,
  ) => resolveCreatorOneSheetOrientation(requested, content) === "vertical"
    ? verticalBandSheetVariant
    : horizontalBandSheetVariant,
  prepare: prepareCreatorOneSheet,
  render: renderCreatorOneSheetPdf,
} as const satisfies {
  readonly productId: "band-sheet";
  readonly label: string;
  readonly defaultOrientation: "auto";
  readonly variants: typeof bandSheetVariants;
  readonly resolveVariant: (
    requested: (typeof ONE_SHEET_ORIENTATIONS)[number],
    content: Pick<PressContent, "banner" | "aboutPhoto">,
  ) => (typeof bandSheetVariants)[number];
  readonly prepare: typeof prepareCreatorOneSheet;
  readonly render: typeof renderCreatorOneSheetPdf;
};

const releaseSheetVariant = {
  ...PRINT_VARIANT_DEFAULTS,
  id: "standard",
  orientation: {
    default: "portrait",
    supported: ["portrait"],
  },
  contentMode: {
    default: "standard",
    supported: ["standard"],
  },
  slotReferences: releaseSlotReferences,
} as const satisfies PressVariantDeclaration<ReleaseSheetLayoutInput> & {
  readonly id: "standard";
};

const releaseSheetVariants = [releaseSheetVariant] as const;

const releaseSheetRegistration = {
  productId: "release-sheet",
  label: "Release one-sheet",
  variants: releaseSheetVariants,
  prepare: prepareReleaseSheet,
  render: renderReleaseOneSheetPdf,
} as const satisfies {
  readonly productId: "release-sheet";
  readonly label: string;
  readonly variants: typeof releaseSheetVariants;
  readonly prepare: typeof prepareReleaseSheet;
  readonly render: typeof renderReleaseOneSheetPdf;
};

const soloReleaseEpkVariant = {
  ...PRINT_VARIANT_DEFAULTS,
  id: "solo",
  orientation: {
    default: "portrait",
    supported: ["portrait"],
  },
  contentMode: {
    default: "solo",
    supported: ["solo"],
  },
  slotReferences: epkSlotReferences,
} as const satisfies PressVariantDeclaration<ReleaseEpkLayoutInput> & {
  readonly id: "solo";
};

const triptychReleaseEpkVariant = {
  ...PRINT_VARIANT_DEFAULTS,
  id: "triptych",
  orientation: {
    default: "portrait",
    supported: ["portrait"],
  },
  contentMode: {
    default: "triptych",
    supported: ["triptych"],
  },
  slotReferences: epkSlotReferences,
} as const satisfies PressVariantDeclaration<ReleaseEpkLayoutInput> & {
  readonly id: "triptych";
};

const releaseEpkVariants = [soloReleaseEpkVariant, triptychReleaseEpkVariant] as const;

const releaseEpkRegistration = {
  productId: "release-epk",
  label: "Release EPK companion",
  variants: releaseEpkVariants,
  resolveMode: resolveReleaseEpkMode,
  prepare: prepareReleaseEpk,
  render: renderReleaseEpkPdf,
} as const satisfies {
  readonly productId: "release-epk";
  readonly label: string;
  readonly variants: typeof releaseEpkVariants;
  readonly resolveMode: typeof resolveReleaseEpkMode;
  readonly prepare: typeof prepareReleaseEpk;
  readonly render: typeof renderReleaseEpkPdf;
};

const livePageOnePagerVariant = {
  ...WEB_VARIANT_DEFAULTS,
  id: "web",
  orientation: {
    default: "web",
    supported: ["web"],
  },
  contentMode: {
    default: "standard",
    supported: ["standard"],
  },
  slotReferences: [],
} as const satisfies PressVariantDeclaration<LivePageLayoutInput> & {
  readonly id: "web";
};

const livePageOnePagerVariants = [livePageOnePagerVariant] as const;

const livePageOnePagerRegistration = {
  productId: "live-page-one-pager",
  label: "Live-page one-pager",
  variants: livePageOnePagerVariants,
  prepare: prepareLivePage,
  render: renderOnePagerPdf,
} as const satisfies {
  readonly productId: "live-page-one-pager";
  readonly label: string;
  readonly variants: typeof livePageOnePagerVariants;
  readonly prepare: typeof prepareLivePage;
  readonly render: typeof renderOnePagerPdf;
};

export type BandSheetRegistration = typeof bandSheetRegistration;
export type ReleaseSheetRegistration = typeof releaseSheetRegistration;
export type ReleaseEpkRegistration = typeof releaseEpkRegistration;
export type LivePageOnePagerRegistration = typeof livePageOnePagerRegistration;
export type BandSheetVariant = (typeof bandSheetVariants)[number];
export type ReleaseSheetVariant = (typeof releaseSheetVariants)[number];
export type ReleaseEpkVariant = (typeof releaseEpkVariants)[number];
export type LivePageOnePagerVariant = (typeof livePageOnePagerVariants)[number];

export interface PressTemplateRegistry {
  readonly bandSheet: typeof bandSheetRegistration;
  readonly releaseSheet: typeof releaseSheetRegistration;
  readonly releaseEpk: typeof releaseEpkRegistration;
  readonly livePageOnePager: typeof livePageOnePagerRegistration;
}

export const PRESS_TEMPLATE_REGISTRY = {
  bandSheet: bandSheetRegistration,
  releaseSheet: releaseSheetRegistration,
  releaseEpk: releaseEpkRegistration,
  livePageOnePager: livePageOnePagerRegistration,
} satisfies PressTemplateRegistry;
