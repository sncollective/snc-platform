import { beforeEach, describe, expect, it, vi } from "vitest";

import { ok } from "@snc/shared";
import type { CreatorBrandColor, PressContent, PressImage, ReleaseOneSheet } from "@snc/shared";

const {
  mockBuildPressImageUrl,
  mockCanUseAsset,
  mockDbSelect,
  mockRenderBrowserPdf,
  mockStorageDownload,
  MockFitError,
} = vi.hoisted(() => {
  class MockFitError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "BrowserPdfSinglePageFitError";
    }
  }
  return {
    mockBuildPressImageUrl: vi.fn(),
    mockCanUseAsset: vi.fn(),
    mockDbSelect: vi.fn(),
    mockRenderBrowserPdf: vi.fn(),
    mockStorageDownload: vi.fn(),
    MockFitError,
  };
});

vi.mock("../../src/services/browser-pdf.js", () => ({
  renderBrowserPdf: mockRenderBrowserPdf,
  BrowserPdfSinglePageFitError: MockFitError,
}));
vi.mock("../../src/db/connection.js", () => ({
  db: { select: mockDbSelect },
}));
vi.mock("../../src/services/library.js", () => ({
  canUseAsset: mockCanUseAsset,
}));
vi.mock("../../src/storage/index.js", () => ({
  storage: { download: mockStorageDownload },
}));
vi.mock("../../src/lib/imgproxy.js", () => ({
  buildPressImageUrl: mockBuildPressImageUrl,
}));

import {
  EXPORT_VOICES,
  prepareCreatorOneSheet,
  prepareReleaseEpk,
  renderCreatorOneSheetPdf,
  renderOnePagerPdf,
  renderReleaseEpkPdf,
  renderReleaseOneSheetPdf,
  resolveCreatorOneSheetSlotGeometry,
  resolveReleaseEpkSlotGeometry,
  resolvePdfExportIdentity,
} from "../../src/services/press-pdf.js";
import { PRESS_TEMPLATE_REGISTRY } from "../../src/services/press-template-registry.js";
import { BrowserPdfSinglePageFitError } from "../../src/services/browser-pdf.js";

const pdf = Buffer.from("%PDF fixture");const releaseFixture: ReleaseOneSheet = {
  slug: "the-illusionist",
  title: "The Illusionist",
  catalogNumber: "SNCR-001",
  releaseDate: "2026-08-06",
  format: "Single",
  genre: "Alternative pop",
  isrc: "US-SNC-26-00001",
  upc: "012345678901",
  duration: "3:42",
  personnel: ["Ada Example — vocals", "Jules Example — drums"],
  writtenBy: "Animal Future",
  producedBy: "Animal Future",
  mixedMasteredBy: "Sam Example",
  copyrightLine: "℗ 2026 S/NC Records",
  publisherLine: "© 2026 Signal to Noise Collective",
  label: "S/NC Records",
  fcc: "clean",
  artKey: null,
  lyricPulls: [],
  photos: [],
};

const contentFixture: PressContent = {
  enabled: true,
  template: "A",
  tagline: "Socially conscious punk / alt-rock",
  shortBio: "Punk-leaning rock that hits where it hurts.",
  longBio: "First full biography paragraph.\n\nSecond full biography paragraph.",
  forFansOf: ["IDLES", "Radiohead"],
  banner: { key: "creators/creator_animalfuture/press/banner.png", alt: "Band live", credit: "Photo · Test" },
  aboutPhoto: null,
  members: [{ name: "LeAnna Warren", role: "Vocals", bio: "Hush-to-roar frontwoman.", photo: null }],
  highlights: [{ eyebrow: "Standout track", title: "Get to You", metric: "14.5k streams", coverArt: null }],
  gallery: [],
  streamingLinks: [{ service: "bandcamp", label: "Bandcamp", url: "https://example.com/listen" }],
  liveDatesUrl: "https://www.bandsintown.com/a/animal-future",
  standoutTrack: null,
  pressContactEmail: "press@s-nc.org",
  pressQuotes: [],
  location: "Fort Collins, Colorado",
  photos: [],
  releases: [releaseFixture],
};

const creator = {
  id: "creator_animalfuture",
  displayName: "Animal Future",
  handle: "animalfuture",
  socialLinks: [] as const,
};

const recordsIdentity = {
  producingUnit: "records",
  federationHandle: creator.handle,
  creatorBrandColor: "#f28482" as CreatorBrandColor,
};
const libraryKey = `library/aa/${"a".repeat(64)}.png`;
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

const downloadResult = () => ok({
  stream: new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(png);
      controller.close();
    },
  }),
  size: png.length,
});

describe("press PDF rendering", () => {
  beforeEach(() => {
    mockCanUseAsset.mockReset().mockResolvedValue(true);
    mockDbSelect.mockReset().mockReturnValue({
      from: () => ({
        where: () => ({ limit: () => Promise.resolve([]) }),
      }),
    });
    mockRenderBrowserPdf.mockReset().mockResolvedValue(pdf);
    mockStorageDownload.mockReset().mockImplementation(() => Promise.resolve(downloadResult()));
    mockBuildPressImageUrl.mockReset().mockImplementation((image, slot, width, height) => ({
      src: `https://img.test/${slot}/${width}x${height}/${image.key}`,
      srcSet: "",
      sizes: "",
    }));
  });

  it.each([
    ["Records", "records"],
    ["STUDIO", "studio"],
    ["tv", "tv"],
    ["parent", "parent"],
    [null, "records"],
    ["unknown", "records"],
  ] as const)("resolves producing unit %s without consulting a route", (producingUnit, voice) => {
    expect(resolvePdfExportIdentity({
      producingUnit,
      federationHandle: null,
      creatorBrandColor: null,
    })).toEqual({ voice, creatorDecoration: null });
  });

  it.each([
    ["artist", "#f28482", "#f28482"],
    ["artist", null, null],
    [null, "#f28482", null],
    [null, null, null],
  ] as const)("requires both federation handle %s and curated color %s for decoration", (
    federationHandle,
    creatorBrandColor,
    creatorDecoration,
  ) => {
    expect(resolvePdfExportIdentity({
      producingUnit: "records",
      federationHandle,
      creatorBrandColor,
    })).toEqual({ voice: "records", creatorDecoration });
  });

  it("prints the live template under an explicit light Studio scope that beats route aliases", async () => {
    await expect(renderOnePagerPdf({
      pageUrl: "http://web.test/creators/artist/press",
      exportIdentity: {
        producingUnit: "studio",
        federationHandle: null,
        creatorBrandColor: null,
      },
    })).resolves.toEqual(pdf);

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as {
      url: string;
      documentAttributes: Record<string, string>;
      style: string;
    };
    expect(call.url).toBe("http://web.test/creators/artist/press");
    expect(call.documentAttributes).toEqual({
      "data-theme": "light",
      "data-export-voice": "studio",
    });
    expect(call.style).toContain(':root[data-theme="light"][data-export-voice="studio"]');
    expect(call.style).toContain(":is([data-press-template], [data-pdf-sheet])");
    const voiceRoleSuffixes = [
      ["--color-accent", "accent"],
      ["--color-accent-hover", "accent-hover"],
      ["--color-accent-bg", "accent-bg"],
      ["--color-accent-subtle", "accent-subtle"],
      ["--color-on-accent", "on-accent"],
      ["--color-accent2", "accent2"],
      ["--color-link", "accent"],
      ["--color-link-hover", "accent-hover"],
      ["--radius", "radius"],
      ["--radius-sm", "radius-sm"],
      ["--radius-md", "radius-md"],
      ["--radius-lg", "radius-lg"],
      ["--radius-xl", "radius-xl"],
    ] as const;
    for (const voice of EXPORT_VOICES) {
      expect(call.style).toContain(`:root[data-theme="light"][data-export-voice="${voice}"]`);
      for (const [alias, suffix] of voiceRoleSuffixes) {
        expect(call.style).toContain(`${alias}: var(--voice-${voice}-${suffix});`);
      }
      expect(call.style).toContain(`--font-body: var(--font-body-${voice});`);
      expect(call.style).toContain(`--font-display: var(--font-display-${voice});`);
    }
    expect(call.style).not.toContain("[data-route=");
  });

  it.each([
    ["artist", "#f28482", "#f28482"],
    ["artist", null, "var(--voice-records-accent)"],
    [null, "#f28482", "var(--voice-records-accent)"],
    [null, null, "var(--voice-records-accent)"],
  ] as const)("scopes creator decoration for handle %s and color %s", async (
    federationHandle,
    creatorBrandColor,
    expectedDecoration,
  ) => {
    await renderOnePagerPdf({
      pageUrl: "http://web.test/creators/artist/press",
      exportIdentity: {
        producingUnit: "records",
        federationHandle,
        creatorBrandColor,
      },
    });
    const style = (mockRenderBrowserPdf.mock.calls.at(-1)?.[0] as { style: string }).style;
    expect(style).toContain(`--export-accent-decoration: ${expectedDecoration}`);
  });

  it("shares planned raster targets with the renderer's imgproxy inputs", async () => {
    const targets = await resolveCreatorOneSheetSlotGeometry({
      creator,
      content: contentFixture,
      orientation: "horizontal",
    });
    const bannerTarget = targets.find((target) => target.slot === "banner");
    expect(bannerTarget).toEqual({
      slot: "banner",
      widthPx: 2294,
      heightPx: 1163,
      ratio: 2294 / 1163,
      variesWith: ["content", "variant"],
    });

    await PRESS_TEMPLATE_REGISTRY.bandSheet.render({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    });

    expect(mockBuildPressImageUrl).toHaveBeenCalledWith(
      contentFixture.banner,
      "banner",
      bannerTarget?.widthPx,
      bannerTarget?.heightPx,
      "no",
    );
  });

  it("caps members and highlights at the same planner and renderer boundaries", async () => {
    const boundedContent: PressContent = {
      ...contentFixture,
      banner: null,
      aboutPhoto: null,
      gallery: [],
      members: Array.from({ length: 5 }, (_, index) => ({
        name: `Member ${index}`,
        bio: "Member biography",
        photo: {
          key: `creators/${creator.id}/press/member-${index}.jpg`,
          alt: `Member ${index}`,
        },
      })),
      highlights: Array.from({ length: 4 }, (_, index) => ({
        eyebrow: "Selected highlight",
        title: `Highlight ${index}`,
        coverArt: {
          key: `creators/${creator.id}/press/highlight-${index}.jpg`,
          alt: `Highlight ${index}`,
        },
      })),
    };

    for (const orientation of ["horizontal", "vertical"] as const) {
      mockBuildPressImageUrl.mockClear();
      const targets = await resolveCreatorOneSheetSlotGeometry({
        creator,
        content: boundedContent,
        orientation,
      });
      const highlightCap = orientation === "vertical" ? 2 : 3;
      expect(targets.filter((target) => target.slot === "member")).toHaveLength(4);
      expect(targets.filter((target) => target.slot === "cover")).toHaveLength(highlightCap);

      await renderCreatorOneSheetPdf({
        creator,
        content: boundedContent,
        pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
        exportIdentity: recordsIdentity,
        orientation,
      });

      const renderedMembers = mockBuildPressImageUrl.mock.calls.filter((call) => call[1] === "member");
      const renderedHighlights = mockBuildPressImageUrl.mock.calls.filter((call) => call[1] === "cover");
      expect(renderedMembers.map((call) => call[0].key)).toEqual(
        Array.from({ length: 4 }, (_, index) => `creators/${creator.id}/press/member-${index}.jpg`),
      );
      expect(renderedHighlights.map((call) => call[0].key)).toEqual(
        Array.from({ length: highlightCap }, (_, index) => `creators/${creator.id}/press/highlight-${index}.jpg`),
      );
    }
  });

  it("prepares policy evidence from the same branch that builds the one-sheet", async () => {
    const prepared = await prepareCreatorOneSheet({
      creator,
      content: {
        ...contentFixture,
        forFansOf: ["A", "B", "C", "D", "E", "F", "G", "H"],
        members: Array.from({ length: 5 }, (_, index) => ({ name: `Member ${index}`, bio: "A bio" })),
      },
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    });
    expect(prepared.variantId).toBe("horizontal");
    expect(prepared.options.singlePage).toBe(true);
    expect(prepared.decisions.find((decision) => decision.binding === "members")).toMatchObject({ beforeCount: 5, afterCount: 4 });
    expect(prepared.decisions.find((decision) => decision.binding === "forFansOf")).toMatchObject({ beforeCount: 8, afterCount: 7 });
  });

  it("orders concurrent member evidence by input pointer rather than completion timing", async () => {
    const members = [
      { name: "Member A", bio: "A member biography that records a decision.", photo: { key: "creators/creator_animalfuture/press/member-a.jpg", alt: "A" } },
      { name: "Member B", bio: "Another member biography that records a decision.", photo: { key: "creators/creator_animalfuture/press/member-b.jpg", alt: "B" } },
    ];
    const prepareWithDelays = async (aDelay: number, bDelay: number) => {
      mockStorageDownload.mockImplementation(async (key: string) => {
        const delay = key.endsWith("member-a.jpg") ? aDelay : key.endsWith("member-b.jpg") ? bDelay : 0;
        if (delay > 0) await new Promise<void>((resolve) => setTimeout(resolve, delay));
        return downloadResult();
      });
      return prepareCreatorOneSheet({
        creator,
        content: { ...contentFixture, banner: null, members },
        pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
        exportIdentity: recordsIdentity,
        orientation: "horizontal",
      });
    };

    const first = await prepareWithDelays(30, 0);
    const second = await prepareWithDelays(0, 30);
    expect(first.decisions).toEqual(second.decisions);
    expect(first.decisions.filter((decision) => decision.binding === "members" && decision.kind === "truncation").map((decision) => decision.pointers[0])).toEqual([
      "/members/0/bio",
      "/members/1/bio",
    ]);
  });

  it.each([undefined, "left", "right"] as const)("places the EPK body photo on %s (omission keeps left)", async (epkBodyPhotoSide) => {
    const prepared = await prepareReleaseEpk({
      release: {
        ...releaseFixture,
        ...(epkBodyPhotoSide ? { epkBodyPhotoSide } : {}),
        photos: [
          { key: `creators/${creator.id}/press/hero.jpg`, alt: "Hero" },
          { key: `creators/${creator.id}/press/body.jpg`, alt: "Body" },
        ],
      },
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });
    const html = prepared.options.replaceBodyHtml!;
    const photo = html.indexOf('data-template-image="body"');
    const credits = html.indexOf('class="col"');
    expect(photo).toBeGreaterThan(-1);
    expect(credits).toBeGreaterThan(-1);
    expect(photo < credits).toBe(epkBodyPhotoSide !== "right");
    expect(prepared.effectiveParameters.epkBodyPhotoSide).toBe(epkBodyPhotoSide ?? "left");
    expect(prepared.images.find((image) => image.ref === "body")?.targetPixels).toEqual({ width: 413, height: 656 });
  });

  it("keeps credits without an empty body image when right-side placement has no body photo", async () => {
    const prepared = await prepareReleaseEpk({
      release: { ...releaseFixture, epkBodyPhotoSide: "right" },
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });
    expect(prepared.options.replaceBodyHtml).not.toContain('data-template-image="body"');
    expect(prepared.options.replaceBodyHtml).toContain('class="col"');
    expect(prepared.options.replaceBodyHtml).toContain("Ada Example — vocals");
  });

  it("preserves EPK story paragraphs with escaping and quoted accents", async () => {
    const prepared = await prepareReleaseEpk({
      release: {
        ...releaseFixture,
        story: "First “quoted” paragraph.\r\n\r\nSecond <paragraph> & closer.",
      },
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });

    expect(prepared.options.replaceBodyHtml).toContain(
      '<p class="story">First <span class="t-accent">quoted</span> paragraph.</p><p class="story">Second &lt;paragraph&gt; &amp; closer.</p>',
    );
    expect(prepared.options.replaceBodyHtml?.match(/<p class="story">/g)).toHaveLength(2);
  });

  it("truncates an EPK story at a word without flattening its paragraphs", async () => {
    const firstParagraph = `First ${"alpha ".repeat(40)}end`;
    const secondParagraph = `Second ${"beta ".repeat(100)}end`;
    const prepared = await prepareReleaseEpk({
      release: {
        ...releaseFixture,
        story: `${firstParagraph}\n\n${secondParagraph}`,
      },
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });

    const paragraphs = prepared.options.replaceBodyHtml?.match(/<p class="story">.*?<\/p>/g) ?? [];
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toBe(`<p class="story">${firstParagraph}</p>`);
    expect(paragraphs[1]).toContain('<p class="story">Second beta ');
    expect(paragraphs[1]?.endsWith("…</p>")).toBe(true);
    const renderedLength = paragraphs
      .map((paragraph) => paragraph.slice('<p class="story">'.length, -"</p>".length))
      .join("\n\n")
      .length;
    expect(renderedLength).toBeLessThanOrEqual(700);
  });

  it("prepares EPK mode evidence without a second image planner pass", async () => {
    const prepared = await prepareReleaseEpk({
      release: { ...releaseFixture, photos: [
        { key: "creators/creator_animalfuture/press/0.jpg", alt: "0" },
        { key: "creators/creator_animalfuture/press/1.jpg", alt: "1" },
        { key: "creators/creator_animalfuture/press/2.jpg", alt: "2" },
      ] },
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });
    expect(prepared.variantId).toBe("triptych");
    expect(prepared.decisions.find((decision) => decision.binding === "contentMode")).toMatchObject({ effective: "triptych" });
    expect(mockStorageDownload).toHaveBeenCalledTimes(3);
  });

  it("renders the locked horizontal one-sheet with retained-head body markup and print floors", async () => {
    await renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    });

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as {
      url: string;
      replaceBodyHtml: string;
      documentAttributes: Record<string, string>;
      style: string;
      singlePage: boolean;
    };
    expect(call).toMatchObject({
      url: "https://s-nc.org/creators/animalfuture/press",
      singlePage: true,
      documentAttributes: {
        "data-theme": "light",
        "data-export-voice": "records",
      },
    });
    expect(call.replaceBodyHtml).toContain('data-pdf-sheet class="sheet horizontal"');
    expect(call.replaceBodyHtml).not.toContain("<!doctype html>");
    expect(call.replaceBodyHtml).toContain("Photo · Test");
    expect(call.replaceBodyHtml).toContain("linktr.ee/animalfutureofficial");
    expect(call.replaceBodyHtml).toContain("Live dates");
    expect(call.replaceBodyHtml).toContain("bandsintown.com/a/animal-future");
    expect(call.replaceBodyHtml).toContain('class="metric">14.5k streams');
    expect(call.style).toContain("font-family:var(--font-body)");
    expect(call.style).toContain("border-top:2px solid var(--export-accent-decoration)");
    expect(call.style).toContain("width:80px;height:80px");
    expect(call.style).not.toContain("color-secondary");
    expect(mockStorageDownload).toHaveBeenCalledWith(contentFixture.banner?.key);
    expect(mockBuildPressImageUrl).toHaveBeenCalledWith(
      contentFixture.banner,
      "banner",
      2294,
      1163,
      "no",
    );
  });

  it("uses stored dimensions for a library image without downloading its bytes", async () => {
    mockDbSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve([{ width: 3000, height: 1000 }]),
        }),
      }),
    });
    const banner = { key: libraryKey, alt: "Library hero" };

    await renderCreatorOneSheetPdf({
      creator,
      content: { ...contentFixture, banner },
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    });

    expect(mockDbSelect).toHaveBeenCalledOnce();
    expect(mockStorageDownload).not.toHaveBeenCalled();
    expect(mockBuildPressImageUrl).toHaveBeenCalledWith(banner, "banner", 2294, 1163, "no");
  });

  it("renders the locked vertical one-sheet with one-paragraph bio and creator URL", async () => {
    await renderCreatorOneSheetPdf({
      creator: {
        ...creator,
        socialLinks: [{ platform: "website", url: "https://linktr.ee/custom-artist" }],
      },
      content: {
        ...contentFixture,
        banner: null,
        aboutPhoto: { key: "creators/creator_animalfuture/press/vertical.png", alt: "Portrait" },
      },
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "auto",
    });

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as {
      replaceBodyHtml: string;
      style: string;
    };
    expect(call.replaceBodyHtml).toContain("sheet vertical");
    expect(call.replaceBodyHtml).toContain("linktr.ee/custom-artist");
    expect(call.replaceBodyHtml).toContain("First full biography paragraph.");
    expect(call.replaceBodyHtml.match(/Punk-leaning rock that hits where it hurts\./g)).toHaveLength(1);
    expect(call.replaceBodyHtml).not.toContain("Second full biography paragraph");
    expect(call.style).toContain("--color-accent: var(--voice-records-accent)");
    expect(mockBuildPressImageUrl).toHaveBeenCalledWith(
      expect.objectContaining({ key: "creators/creator_animalfuture/press/vertical.png" }),
      "about",
      725,
      3000,
    );
  });

  it("renders the pinned deterministic template per orientation with no retries", async () => {
    const result = await renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    });

    expect(result).toBe(pdf);
    expect(mockRenderBrowserPdf).toHaveBeenCalledTimes(1);
    expect((mockRenderBrowserPdf.mock.calls[0]?.[0] as { replaceBodyHtml: string }).replaceBodyHtml)
      .toContain('data-pdf-sheet class="sheet horizontal"');
  });

  it("pins the vertical template at compact density", async () => {
    await renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "vertical",
    });

    expect(mockRenderBrowserPdf).toHaveBeenCalledTimes(1);
    expect((mockRenderBrowserPdf.mock.calls[0]?.[0] as { replaceBodyHtml: string }).replaceBodyHtml)
      .toContain('data-pdf-sheet class="sheet vertical density-compact"');
  });

  it("fails a fit immediately at the pinned density instead of re-tiering", async () => {
    mockRenderBrowserPdf.mockRejectedValueOnce(
      new BrowserPdfSinglePageFitError("Press one-sheet does not fit one page: vertical content overflow"),
    );

    await expect(renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "vertical",
    })).rejects.toBeInstanceOf(BrowserPdfSinglePageFitError);

    expect(mockRenderBrowserPdf).toHaveBeenCalledTimes(1);
  });

  it("propagates non-fit render failures without density retries", async () => {
    mockRenderBrowserPdf.mockRejectedValueOnce(new Error("asset load failed"));

    await expect(renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    })).rejects.toThrow("asset load failed");

    expect(mockRenderBrowserPdf).toHaveBeenCalledTimes(1);
  });

  it("threads a dark export theme through document attributes and the voice scope", async () => {
    await renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: { ...recordsIdentity, theme: "dark" },
      orientation: "horizontal",
    });

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as {
      documentAttributes: Record<string, string>;
      style: string;
    };
    expect(call.documentAttributes["data-theme"]).toBe("dark");
    expect(call.style).toContain('[data-theme="dark"][data-export-voice="records"]');
    expect(call.style).not.toContain('[data-theme="light"][data-export-voice=');
  });

  it("defaults the export theme to light paper", async () => {
    await renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    });

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as {
      documentAttributes: Record<string, string>;
    };
    expect(call.documentAttributes["data-theme"]).toBe("light");
  });

  it("links the listen URL and renders the booking contact when configured", async () => {
    await renderCreatorOneSheetPdf({
      creator,
      content: { ...contentFixture, bookingContactEmail: "booking@s-nc.org" },
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "vertical",
    });

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as { replaceBodyHtml: string };
    expect(call.replaceBodyHtml).toContain(
      '<a class="url" href="https://linktr.ee/animalfutureofficial">linktr.ee/animalfutureofficial</a>',
    );
    expect(call.replaceBodyHtml).toContain('<span>Booking</span><strong>booking@s-nc.org</strong>');
    expect(call.replaceBodyHtml).toContain('<span>Press</span><strong>press@s-nc.org</strong>');
    expect(mockRenderBrowserPdf).toHaveBeenCalledTimes(1);
  });

  it("requests vertical member portraits at the rendered box aspect, not a square middleman", async () => {
    await renderCreatorOneSheetPdf({
      creator,
      content: {
        ...contentFixture,
        members: [{ name: "LeAnna Warren", role: "Vocals", bio: "Hush-to-roar frontwoman.", photo: { key: "creators/creator_animalfuture/press/member-leanna-v01.jpg", alt: "LeAnna Warren portrait" } }],
      },
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "vertical",
    });

    expect(mockBuildPressImageUrl).toHaveBeenCalledWith(
      expect.objectContaining({ key: "creators/creator_animalfuture/press/member-leanna-v01.jpg" }),
      "member",
      188,
      188,
    );

    await renderCreatorOneSheetPdf({
      creator,
      content: {
        ...contentFixture,
        members: [{ name: "LeAnna Warren", role: "Vocals", photo: { key: "creators/creator_animalfuture/press/member-leanna-v01.jpg", alt: "LeAnna Warren portrait" } }],
      },
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    });

    expect(mockBuildPressImageUrl).toHaveBeenLastCalledWith(
      expect.objectContaining({ key: "creators/creator_animalfuture/press/member-leanna-v01.jpg" }),
      "member",
      225,
      225,
    );
  });

  it("renders press quotes as attributed pull-quotes with per-orientation caps", async () => {
    const quotes = [
      { text: "Electric stage energy.", source: "Fort Collins Music Association", url: "https://focoma.org/artist/65/animal-future" },
      { text: "Second opinion.", source: "Other Outlet" },
    ];

    await renderCreatorOneSheetPdf({
      creator,
      content: { ...contentFixture, pressQuotes: quotes },
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "vertical",
    });
    let call = mockRenderBrowserPdf.mock.calls[0]?.[0] as { replaceBodyHtml: string };
    expect(call.replaceBodyHtml).toContain('<aside class="pull-quote"><p>\u201CElectric stage energy.\u201D</p><cite>\u2014 Fort Collins Music Association</cite></aside>');
    expect(call.replaceBodyHtml).not.toContain("Second opinion.");

    await renderCreatorOneSheetPdf({
      creator,
      content: { ...contentFixture, pressQuotes: quotes },
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    });
    call = mockRenderBrowserPdf.mock.calls.at(-1)?.[0] as { replaceBodyHtml: string };
    expect(call.replaceBodyHtml).toContain("Electric stage energy.");
    expect(call.replaceBodyHtml).toContain("Second opinion.");

    await renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "vertical",
    });
    call = mockRenderBrowserPdf.mock.calls.at(-1)?.[0] as { replaceBodyHtml: string };
    expect(call.replaceBodyHtml).not.toContain("pull-quote");
  });

  it("renders the photography credits as small print in the sheet footer", async () => {
    await renderCreatorOneSheetPdf({
      creator,
      content: { ...contentFixture, photographyCredits: "Daniel Melchior" },
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "vertical",
    });
    let call = mockRenderBrowserPdf.mock.calls[0]?.[0] as { replaceBodyHtml: string; style: string };
    expect(call.replaceBodyHtml).toContain('<p class="photo-credits">Photography: Daniel Melchior</p>');
    expect(call.replaceBodyHtml).toContain('@signaltonoise.co');
    expect(call.style).toContain(".photo-credits{position:absolute");

    await renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    });
    call = mockRenderBrowserPdf.mock.calls.at(-1)?.[0] as { replaceBodyHtml: string; style: string };
    expect(call.replaceBodyHtml).not.toContain("Photography:");
  });

  it("shares EPK planned targets with its rendered imgproxy inputs", async () => {
    const release = {
      ...releaseFixture,
      artKey: `creators/${creator.id}/press/epk-cover.jpg`,
    };
    const targets = await resolveReleaseEpkSlotGeometry({
      release,
      creatorId: creator.id,
    });
    expect(targets).toEqual([
      {
        slot: "banner",
        widthPx: 2294,
        heightPx: 1163,
        ratio: 2294 / 1163,
        variesWith: ["content", "variant"],
      },
      {
        slot: "cover",
        widthPx: 200,
        heightPx: 200,
        ratio: 1,
        variesWith: ["content"],
      },
    ]);

    await renderReleaseEpkPdf({
      release,
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });

    expect(mockBuildPressImageUrl).toHaveBeenCalledWith(
      expect.objectContaining({ key: release.artKey }),
      "banner",
      2294,
      1163,
      "no",
    );
    expect(mockBuildPressImageUrl).toHaveBeenCalledWith(
      expect.objectContaining({ key: release.artKey }),
      "cover",
      200,
      200,
    );
    expect(mockRenderBrowserPdf).toHaveBeenCalledWith(expect.objectContaining({
      singlePage: true,
      refineCreditWraps: true,
      pageSize: { widthIn: 5.5, heightIn: 8.5 },
    }));
  });

  it("shares mode-dependent EPK body-photo selection across planner and renderer index boundaries", async () => {
    const photos = Array.from({ length: 4 }, (_, index) => ({
      key: `creators/${creator.id}/press/epk-${index}.jpg`,
      alt: `EPK photo ${index}`,
      credit: null,
    }));

    for (const [count, expectedCalls, expectedBody, expectedBodyIndex] of [
      [0, 0, "hero-empty", null],
      [1, 1, "hero-solo", null],
      [2, 2, "hero-solo", 1],
      [3, 0, "hero-triptych", null],
      [4, 1, "hero-triptych", 3],
    ] as const) {
      mockBuildPressImageUrl.mockClear();
      mockRenderBrowserPdf.mockClear().mockResolvedValue(pdf);
      mockStorageDownload.mockClear();

      const release = { ...releaseFixture, photos: photos.slice(0, count) };
      const targets = await resolveReleaseEpkSlotGeometry({ release, creatorId: creator.id });
      expect(targets.filter((target) => target.slot === "gallery")).toHaveLength(expectedBodyIndex === null ? 0 : 1);

      await renderReleaseEpkPdf({
        release,
        creatorId: creator.id,
        pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
        exportIdentity: recordsIdentity,
      });

      expect(mockBuildPressImageUrl).toHaveBeenCalledTimes(expectedCalls);
      const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as { replaceBodyHtml: string };
      expect(call.replaceBodyHtml).toContain(expectedBody);
      const renderedBodyPhotos = mockBuildPressImageUrl.mock.calls.filter((call) => call[1] === "gallery");
      expect(renderedBodyPhotos).toHaveLength(expectedBodyIndex === null ? 0 : 1);
      if (expectedBodyIndex !== null) {
        expect(renderedBodyPhotos[0]?.[0]).toBe(photos[expectedBodyIndex]);
        expect(renderedBodyPhotos[0]?.slice(1)).toEqual(["gallery", 413, 656, "no"]);
      }
    }
  });

  it("renders a long-field release as escaped retained-head Letter markup", async () => {
    const longValue = `Long field ${"wrap ".repeat(50)}<&>`;
    await renderReleaseOneSheetPdf({
      release: {
        ...releaseFixture,
        title: longValue,
        personnel: [longValue, longValue, longValue, longValue],
      },
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as {
      replaceBodyHtml: string;
      style: string;
      singlePage: boolean;
    };
    expect(call.singlePage).toBe(true);
    expect(call.replaceBodyHtml).toContain('data-pdf-sheet class="release-sheet"');
    expect(call.replaceBodyHtml).toContain("&lt;&amp;&gt;");
    expect(call.replaceBodyHtml).not.toContain("<React");
    expect(call.style).toContain("width:8.5in;height:11in");
    expect(call.style).toContain("@page{size:letter portrait;margin:0}");
    expect(call.style).toContain("border-top:6px solid var(--export-accent-decoration)");
  });

  it("renders the release mast with cover art when artKey resolves", async () => {
    const artKey = `creators/${creator.id}/press/this-hell-cover-v01.jpg`;
    await renderReleaseOneSheetPdf({
      release: { ...releaseFixture, artKey },
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as { replaceBodyHtml: string };
    expect(mockBuildPressImageUrl).toHaveBeenCalledWith(
      expect.objectContaining({ key: artKey }),
      "cover",
      540,
      540,
    );
    expect(call.replaceBodyHtml).toContain('class="release-mast"');
    expect(call.replaceBodyHtml).toContain(
      `<img src="https://img.test/cover/540x540/${artKey}" alt="The Illusionist single artwork">`,
    );
  });

  it("falls back to the text-only layout when the artwork cannot be validated", async () => {
    mockStorageDownload.mockRejectedValueOnce(new Error("object gone"));
    await renderReleaseOneSheetPdf({
      release: { ...releaseFixture, artKey: `creators/${creator.id}/press/missing.jpg` },
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as { replaceBodyHtml: string };
    expect(call.replaceBodyHtml).toContain("<h1>The Illusionist</h1>");
    expect(call.replaceBodyHtml).not.toContain('class="release-mast"');
    expect(mockBuildPressImageUrl).not.toHaveBeenCalled();
  });

  it("renders no mast when artKey is null", async () => {
    await renderReleaseOneSheetPdf({
      release: releaseFixture,
      creatorId: creator.id,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      exportIdentity: recordsIdentity,
    });

    const call = mockRenderBrowserPdf.mock.calls[0]?.[0] as { replaceBodyHtml: string };
    expect(call.replaceBodyHtml).toContain("<h1>The Illusionist</h1>");
    expect(call.replaceBodyHtml).not.toContain('class="release-mast"');
  });

  it("rejects a QR destination that cannot retain 0.4mm modules within the layout", async () => {
    await expect(renderCreatorOneSheetPdf({
      creator,
      content: contentFixture,
      pressPageUrl: "https://s-nc.org/creators/animalfuture/press",
      destinationUrl: `https://example.com/${"a".repeat(480)}`,
      exportIdentity: recordsIdentity,
      orientation: "horizontal",
    })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mockRenderBrowserPdf).not.toHaveBeenCalled();
  });

  describe("planned creator image authorization", () => {
    const contentWithMember = (key: string): PressContent => ({
      ...contentFixture,
      banner: null,
      members: [{ name: "Member", photo: { key, alt: "Member portrait" } }],
    });

    it.each([
      { kind: "foreign legacy member-image key", key: "creators/creator_other/press/member.jpg", consultsLibrary: false },
      { kind: "unowned library member-image key", key: libraryKey, consultsLibrary: true },
    ])("rejects a $kind before metadata or storage I/O", async ({ key, consultsLibrary }) => {
      mockCanUseAsset.mockResolvedValue(false);

      await expect(resolveCreatorOneSheetSlotGeometry({
        creator,
        content: contentWithMember(key),
        orientation: "horizontal",
      })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

      expect(mockCanUseAsset).toHaveBeenCalledTimes(consultsLibrary ? 1 : 0);
      if (consultsLibrary) {
        expect(mockCanUseAsset).toHaveBeenCalledWith({ creatorId: creator.id, isAdmin: false }, key);
      }
      expect(mockDbSelect).not.toHaveBeenCalled();
      expect(mockStorageDownload).not.toHaveBeenCalled();
      expect(mockBuildPressImageUrl).not.toHaveBeenCalled();
    });

    it("retains authorized admin access to a library member image", async () => {
      mockCanUseAsset.mockImplementation((actor: { isAdmin: boolean }) => actor.isAdmin);
      mockDbSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({ limit: () => Promise.resolve([{ width: 300, height: 400 }]) }),
        }),
      });

      const targets = await resolveCreatorOneSheetSlotGeometry({
        creator,
        content: contentWithMember(libraryKey),
        orientation: "horizontal",
        isAdmin: true,
      });

      expect(targets.filter((target) => target.slot === "member")).toHaveLength(1);
      expect(mockCanUseAsset).toHaveBeenCalledWith({ creatorId: creator.id, isAdmin: true }, libraryKey);
      expect(mockDbSelect).toHaveBeenCalledOnce();
      expect(mockStorageDownload).not.toHaveBeenCalled();
    });
  });

  describe("render-time press image authorization", () => {
    const pressPageUrl = "https://s-nc.org/creators/animalfuture/press";
    const privateLibraryKey = `library/aa/${"c".repeat(64)}.png`;
    const foreignPressKey = "creators/other/press/private.jpg";
    const image = (key: string): PressImage => ({ key, alt: "Probe image", credit: null });
    const role = (isAdmin: boolean | undefined): { readonly isAdmin?: boolean } =>
      isAdmin === undefined ? {} : { isAdmin };

    // Every key-bearing position of each curated PDF product that reads storage keys.
    const oneSheetPositions = [
      ["banner.key", (key: string): PressContent => ({ ...contentFixture, banner: image(key) })],
      ["aboutPhoto.key", (key: string): PressContent => ({ ...contentFixture, aboutPhoto: image(key) })],
      ["members[0].photo.key", (key: string): PressContent => ({
        ...contentFixture,
        members: [{ name: "LeAnna Warren", role: "Vocals", photo: image(key) }],
      })],
      ["highlights[0].coverArt.key", (key: string): PressContent => ({
        ...contentFixture,
        highlights: [{ eyebrow: "Standout track", title: "Get to You", coverArt: image(key) }],
      })],
      ["gallery[0].key", (key: string): PressContent => ({ ...contentFixture, gallery: [image(key)] })],
      ["photos[0]", (key: string): PressContent => ({ ...contentFixture, photos: [key] })],
      ["releases[0].artKey", (key: string): PressContent => ({
        ...contentFixture,
        releases: [{ ...releaseFixture, artKey: key }],
      })],
      ["releases[0].photos[0].key", (key: string): PressContent => ({
        ...contentFixture,
        releases: [{ ...releaseFixture, photos: [image(key)] }],
      })],
    ] as const;
    const releasePositions = [
      ["artKey", (key: string): ReleaseOneSheet => ({ ...releaseFixture, artKey: key })],
      ["photos[0].key", (key: string): ReleaseOneSheet => ({ ...releaseFixture, photos: [image(key)] })],
    ] as const;
    const renderings = [
      ...oneSheetPositions.map(([position, contentWith]) => ({
        product: "creator one-sheet",
        position,
        render: (key: string, isAdmin?: boolean): Promise<Buffer> => renderCreatorOneSheetPdf({
          creator,
          content: contentWith(key),
          pressPageUrl,
          exportIdentity: recordsIdentity,
          orientation: "horizontal",
          ...role(isAdmin),
        }),
      })),
      ...([
        ["release one-sheet", renderReleaseOneSheetPdf],
        ["release EPK", renderReleaseEpkPdf],
      ] as const).map(([product, renderPdf]) => releasePositions.map(([position, releaseWith]) => ({
        product,
        position,
        render: (key: string, isAdmin?: boolean): Promise<Buffer> => renderPdf({
          release: releaseWith(key),
          creatorId: creator.id,
          pressPageUrl,
          exportIdentity: recordsIdentity,
          ...role(isAdmin),
        }),
      }))),
    ].flat();
    const unauthorizedKeys = [
      { kind: "a private library asset", key: privateLibraryKey, consultsLibrary: true },
      { kind: "a foreign press key", key: foreignPressKey, consultsLibrary: false },
      { kind: "a staged vector", key: `creators/${creator.id}/press/vectors/job-1/cutpath.svg`, consultsLibrary: false },
      { kind: "a staged mask", key: `creators/${creator.id}/press/masks/asset-1.png`, consultsLibrary: false },
      { kind: "a treatment manifest", key: `creators/${creator.id}/press/treatments/job-1/manifest.json`, consultsLibrary: false },
    ] as const;
    const refusals = renderings.flatMap((rendering) =>
      unauthorizedKeys.map((unauthorized) => ({ ...rendering, ...unauthorized })));

    it.each(refusals)(
      "refuses $kind at $position of the $product before metadata, storage or browser work",
      async ({ render, key, consultsLibrary }) => {
        mockCanUseAsset.mockResolvedValue(false);

        await expect(render(key)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        expect(mockCanUseAsset).toHaveBeenCalledTimes(consultsLibrary ? 1 : 0);
        if (consultsLibrary) {
          expect(mockCanUseAsset).toHaveBeenCalledWith({ creatorId: creator.id, isAdmin: false }, key);
        }
        expect(mockDbSelect).not.toHaveBeenCalled();
        expect(mockStorageDownload).not.toHaveBeenCalled();
        expect(mockBuildPressImageUrl).not.toHaveBeenCalled();
        expect(mockRenderBrowserPdf).not.toHaveBeenCalled();
      },
    );

    it.each(renderings)(
      "lets an admin past a private library asset at $position of the $product, never past a foreign press key",
      async ({ render }) => {
        // The asset is registered to another creator, so only the admin flag answers true.
        mockCanUseAsset.mockImplementation((actor: { isAdmin: boolean }) => actor.isAdmin);

        await expect(render(privateLibraryKey, true)).resolves.toEqual(pdf);
        expect(mockCanUseAsset).toHaveBeenCalledWith({ creatorId: creator.id, isAdmin: true }, privateLibraryKey);
        expect(mockRenderBrowserPdf).toHaveBeenCalledTimes(1);

        mockCanUseAsset.mockClear();
        await expect(render(foreignPressKey, true)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
        expect(mockCanUseAsset).not.toHaveBeenCalled();
        expect(mockRenderBrowserPdf).toHaveBeenCalledTimes(1);
      },
    );
  });
});
