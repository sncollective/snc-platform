import { describe, expect, it, vi } from "vitest";

const { mockRenderBrowserPdf, mockDbSelect, mockStorageDownload, mockBuildPressImageUrl } = vi.hoisted(() => ({
  mockRenderBrowserPdf: vi.fn(),
  mockDbSelect: vi.fn(),
  mockStorageDownload: vi.fn(),
  mockBuildPressImageUrl: vi.fn(),
}));

vi.mock("../../src/services/browser-pdf.js", () => ({
  renderBrowserPdf: mockRenderBrowserPdf,
  BrowserPdfSinglePageFitError: class BrowserPdfSinglePageFitError extends Error {},
}));
vi.mock("../../src/db/connection.js", () => ({
  db: { select: mockDbSelect },
}));
vi.mock("../../src/storage/index.js", () => ({
  storage: { download: mockStorageDownload },
}));
vi.mock("../../src/lib/imgproxy.js", () => ({
  buildPressImageUrl: mockBuildPressImageUrl,
}));

import {
  EXPORT_VOICES,
  ONE_SHEET_ORIENTATIONS,
  PDF_EXPORT_THEMES,
  PRESS_PRODUCT_IDS,
  PRESS_TEMPLATE_REGISTRY,
} from "../../src/services/press-template-registry.js";
import {
  prepareCreatorOneSheet,
  prepareLivePage,
  prepareReleaseEpk,
  prepareReleaseSheet,
  renderCreatorOneSheetPdf,
  renderOnePagerPdf,
  renderReleaseEpkPdf,
  renderReleaseOneSheetPdf,
} from "../../src/services/press-pdf.js";

const release = {
  slug: "release",
  title: "Release",
  fcc: null,
  personnel: [],
  lyricPulls: [],
  photos: [],
};

const image = { key: "creators/creator/press/image.jpg", alt: "Image" };

const assertCommonVariantMetadata = (variant: {
  readonly webIdentity: {
    readonly supported: readonly string[];
    readonly selection: string;
  };
  readonly exportVoices: readonly string[];
  readonly themes: readonly string[];
  readonly geometry: {
    readonly authority: string;
    readonly bounds: string;
  };
  readonly capacity: {
    readonly bounds: string;
    readonly evidenceStatus: string;
    readonly authority: string;
    readonly guidance: string;
    readonly fixtureKinds: readonly string[];
    readonly observations: string;
  };
}) => {
  expect(variant.webIdentity).toEqual({
    supported: ["A", "B"],
    selection: "associated-content",
  });
  expect(variant.exportVoices).toBe(EXPORT_VOICES);
  expect(variant.themes).toBe(PDF_EXPORT_THEMES);
  expect(variant.geometry).toEqual({
    authority: "template-layout",
    bounds: "resolved-by-template",
  });
  expect(variant.capacity).toMatchObject({
    bounds: "guidance-only",
    evidenceStatus: "not-measured-by-registry",
    authority: "template-layout",
    guidance: "conservative",
    fixtureKinds: ["normal", "equal-wrap", "overflow"],
    observations: "artifact-contract",
  });
};

describe("press template registry", () => {
  it("declares exactly the four current products and their variants", () => {
    expect(PRESS_PRODUCT_IDS).toEqual([
      "band-sheet",
      "release-sheet",
      "release-epk",
      "live-page-one-pager",
    ]);
    expect(Object.keys(PRESS_TEMPLATE_REGISTRY)).toEqual([
      "bandSheet",
      "releaseSheet",
      "releaseEpk",
      "livePageOnePager",
    ]);
    expect(PRESS_TEMPLATE_REGISTRY.bandSheet.variants.map(({ id }) => id)).toEqual([
      "horizontal",
      "vertical",
    ]);
    expect(PRESS_TEMPLATE_REGISTRY.releaseSheet.variants.map(({ id }) => id)).toEqual(["standard"]);
    expect(PRESS_TEMPLATE_REGISTRY.releaseEpk.variants.map(({ id }) => id)).toEqual([
      "solo",
      "triptych",
    ]);
    expect(PRESS_TEMPLATE_REGISTRY.livePageOnePager.variants.map(({ id }) => id)).toEqual(["web"]);
  });

  it("records capabilities, pagination boundaries, and unmeasured capacity declarations", () => {
    const bandVariants = PRESS_TEMPLATE_REGISTRY.bandSheet.variants;
    assertCommonVariantMetadata(bandVariants[0]!);
    assertCommonVariantMetadata(bandVariants[1]!);
    expect(bandVariants[0]?.orientation).toEqual({ default: "horizontal", supported: ["horizontal"] });
    expect(bandVariants[1]?.orientation).toEqual({ default: "vertical", supported: ["vertical"] });
    expect(bandVariants[0]?.slotReferences.map(({ slot }) => slot)).toEqual([
      "banner",
      "about",
      "member",
      "cover",
    ]);
    expect(bandVariants[1]?.slotReferences.map(({ slot }) => slot)).toEqual([
      "banner",
      "about",
      "member",
      "cover",
    ]);
    expect(PRESS_TEMPLATE_REGISTRY.bandSheet.defaultOrientation).toBe("auto");
    expect(bandVariants.every(({ contentMode, pagination }) =>
      contentMode.default === "standard"
      && contentMode.supported[0] === "standard"
      && pagination === "single-page")).toBe(true);

    const releaseVariant = PRESS_TEMPLATE_REGISTRY.releaseSheet.variants[0]!;
    assertCommonVariantMetadata(releaseVariant);
    expect(releaseVariant.orientation).toEqual({ default: "portrait", supported: ["portrait"] });
    expect(releaseVariant.slotReferences.map(({ slot }) => slot)).toEqual(["cover"]);

    const [solo, triptych] = PRESS_TEMPLATE_REGISTRY.releaseEpk.variants;
    assertCommonVariantMetadata(solo);
    assertCommonVariantMetadata(triptych);
    expect(solo.contentMode).toEqual({ default: "solo", supported: ["solo"] });
    expect(triptych.contentMode).toEqual({ default: "triptych", supported: ["triptych"] });
    expect(solo.slotReferences.map(({ slot }) => slot)).toEqual(["banner", "gallery", "cover"]);
    expect(triptych.slotReferences.map(({ slot }) => slot)).toEqual(["banner", "gallery", "cover"]);

    const live = PRESS_TEMPLATE_REGISTRY.livePageOnePager.variants[0]!;
    expect(live.webIdentity).toEqual({ supported: ["A", "B"], selection: "content.template" });
    expect(live.pagination).toBe("web-pagination");
    expect(live.slotReferences).toEqual([]);
    expect(live.orientation).toEqual({ default: "web", supported: ["web"] });
  });

  it("keeps auto orientation and EPK mode at the renderer policy boundary", () => {
    expect(PRESS_TEMPLATE_REGISTRY.bandSheet.resolveVariant("auto", {
      banner: image,
      aboutPhoto: image,
    }).id).toBe("horizontal");
    expect(PRESS_TEMPLATE_REGISTRY.bandSheet.resolveVariant("auto", {
      banner: null,
      aboutPhoto: image,
    }).id).toBe("vertical");
    expect(PRESS_TEMPLATE_REGISTRY.bandSheet.resolveVariant("auto", {
      banner: null,
      aboutPhoto: null,
    }).id).toBe("horizontal");
    expect(PRESS_TEMPLATE_REGISTRY.bandSheet.resolveVariant("vertical", {
      banner: image,
      aboutPhoto: null,
    }).id).toBe("vertical");

    expect(PRESS_TEMPLATE_REGISTRY.releaseEpk.resolveMode({ ...release, photos: [] })).toBe("solo");
    expect(PRESS_TEMPLATE_REGISTRY.releaseEpk.resolveMode({ ...release, photos: [image, image] })).toBe("solo");
    expect(PRESS_TEMPLATE_REGISTRY.releaseEpk.resolveMode({ ...release, photos: [image, image, image] })).toBe("triptych");
  });

  it("binds source preparation beside the unchanged public renderer", () => {
    expect(PRESS_TEMPLATE_REGISTRY.bandSheet.prepare).toBe(prepareCreatorOneSheet);
    expect(PRESS_TEMPLATE_REGISTRY.releaseSheet.prepare).toBe(prepareReleaseSheet);
    expect(PRESS_TEMPLATE_REGISTRY.releaseEpk.prepare).toBe(prepareReleaseEpk);
    expect(PRESS_TEMPLATE_REGISTRY.livePageOnePager.prepare).toBe(prepareLivePage);
  });

  it("keeps each product adapter bound to its existing renderer", () => {
    expect(PRESS_TEMPLATE_REGISTRY.bandSheet.render).toBe(renderCreatorOneSheetPdf);
    expect(PRESS_TEMPLATE_REGISTRY.releaseSheet.render).toBe(renderReleaseOneSheetPdf);
    expect(PRESS_TEMPLATE_REGISTRY.releaseEpk.render).toBe(renderReleaseEpkPdf);
    expect(PRESS_TEMPLATE_REGISTRY.livePageOnePager.render).toBe(renderOnePagerPdf);
  });

  it("exposes the canonical tuples rather than registry-local route values", () => {
    expect(ONE_SHEET_ORIENTATIONS).toEqual(["auto", "horizontal", "vertical"]);
    expect(PDF_EXPORT_THEMES).toEqual(["light", "dark"]);
    expect(EXPORT_VOICES).toEqual(["parent", "studio", "tv", "records"]);
  });
});
