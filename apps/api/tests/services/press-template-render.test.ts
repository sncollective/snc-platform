import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_PRESS_CONTENT,
  TemplateRenderReportSchema,
  ok,
} from "@snc/shared";

const { mockCapture, mockInspect, mockCanUseAsset, mockDbSelect, mockStorageDownload } = vi.hoisted(() => ({
  mockCapture: vi.fn(),
  mockInspect: vi.fn(),
  mockCanUseAsset: vi.fn(),
  mockDbSelect: vi.fn(),
  mockStorageDownload: vi.fn(),
}));

vi.mock("../../src/services/browser-pdf.js", () => ({
  renderBrowserPdf: vi.fn().mockResolvedValue(Buffer.from("%PDF")),
  renderBrowserPdfWithReport: mockCapture,
  BrowserPdfSinglePageFitError: class BrowserPdfSinglePageFitError extends Error {},
}));
vi.mock("../../src/services/template-pdf-inspection.js", () => ({ inspectTemplatePdf: mockInspect }));
vi.mock("../../src/services/library.js", () => ({ canUseAsset: mockCanUseAsset }));
vi.mock("../../src/db/connection.js", () => ({ db: { select: mockDbSelect } }));
vi.mock("../../src/storage/index.js", () => ({ storage: { download: mockStorageDownload } }));
vi.mock("../../src/lib/imgproxy.js", () => ({ buildPressImageUrl: vi.fn() }));

import { getFrontendBaseUrl } from "../../src/lib/route-utils.js";
import { renderPressTemplate } from "../../src/services/press-template-render.js";

const digest = "a".repeat(64);
const provenance = { origin: "fixture", revision: null, license: "CC0", redistribution: "allowed", embedding: "allowed" } as const;
const descriptor = {
  id: "press-fixture",
  title: "Press fixture",
  source: { kind: "adapter", adapterId: "band-sheet", revision: "fixture" },
  content: { schemaId: "press-content", bindings: [{ name: "content", pointer: "", required: true }] },
  assets: [
    { id: "data", path: "data.json", kind: "data", sha256: digest, byteLength: 1, provenance },
    ...["banner", "about", "member", "cover"].map((id) => ({ id, path: `${id}.png`, kind: "image" as const, sha256: digest, byteLength: 1, provenance })),
  ],
  variants: [{ id: "horizontal", pagination: "single-page", imageSlots: ["banner", "about", "member", "cover"], outputs: ["layout", "pdf"] }],
  requirements: { observations: [], guarantees: [] },
  fixtures: [
    { id: "normal", kind: "normal", variantId: "horizontal", inputAssetId: "data", previewAssetIds: [], guidance: "fixture" },
    { id: "equal-a", kind: "equal-wrap", variantId: "horizontal", inputAssetId: "data", previewAssetIds: [], guidance: "fixture" },
    { id: "equal-b", kind: "equal-wrap", variantId: "horizontal", inputAssetId: "data", previewAssetIds: [], guidance: "fixture" },
    { id: "overflow", kind: "overflow", variantId: "horizontal", inputAssetId: "data", previewAssetIds: [], guidance: "fixture" },
  ],
} as const;

// A source-bound package for a release product: one declared variant carrying the four
// capacity fixtures its admission requires, plus the image assets its slots name.
const releasePackage = (
  adapterId: string,
  variant: { readonly id: string; readonly imageSlots: readonly string[] },
) => ({
  ...descriptor,
  source: { kind: "adapter", adapterId, revision: "fixture" },
  content: { schemaId: "press-release", bindings: [{ name: "release", pointer: "", required: true }] },
  assets: [
    ...descriptor.assets,
    { id: "gallery", path: "gallery.png", kind: "image", sha256: digest, byteLength: 1, provenance },
  ],
  variants: [{ ...variant, pagination: "single-page", outputs: ["layout", "pdf"] }],
  fixtures: (["normal", "equal-wrap", "equal-wrap", "overflow"] as const).map((kind, index) => ({
    id: `${variant.id}-${index}`,
    kind,
    variantId: variant.id,
    inputAssetId: "data",
    previewAssetIds: [],
    guidance: "fixture",
  })),
});
const releaseInput = (fields: Record<string, unknown>): Record<string, unknown> => ({
  slug: "admin-forwarding",
  title: "Admin forwarding",
  fcc: null,
  ...fields,
});

const context = {
  actor: { creatorId: "creator-1", isAdmin: false },
  creator: { id: "creator-1", displayName: "Fixture", handle: null, socialLinks: [] },
  exportIdentity: { producingUnit: "records", federationHandle: null, creatorBrandColor: null },
  pressPageUrl: `${getFrontendBaseUrl()}/creators/creator-1/press`,
  adapterBuild: "test-build",
} as const;

const capture = {
  pdf: null,
  browserVersion: "Chromium test",
  printDomSha256: digest,
  requestedPage: { widthIn: 8.5, heightIn: 11 },
  observations: {
    layout: { status: "observed", value: { unit: "css-px", root: { x: 0, y: 0, width: 816, height: 1056 }, regions: [] } },
    fit: { status: "observed", value: { fits: true, issues: [] } },
    images: { status: "observed", value: [] },
    resourceFailures: { status: "observed", value: [] },
    pdf: { status: "not-applicable", reason: "layout" },
  },
} as const;

describe("source-bound press template reporting", () => {
  beforeEach(() => {
    mockCanUseAsset.mockReset().mockResolvedValue(true);
    mockDbSelect.mockReset();
    mockStorageDownload.mockReset();
    mockInspect.mockReset().mockReturnValue(ok({ pageCount: 1, pages: [{ index: 0, mediaBox: { x: 0, y: 0, width: 612, height: 792 }, cropBox: { x: 0, y: 0, width: 612, height: 792 }, rotationDegrees: 0 }] }));
    mockCapture.mockReset().mockResolvedValue(ok(capture));
  });

  it("uses the raw model root and assembles a schema-valid layout report", async () => {
    const result = await renderPressTemplate({
      package: { descriptor, digest, approval: {} as never, assetSnapshot: {} as never, readAsset: vi.fn() } as never,
      inputJson: new TextEncoder().encode(JSON.stringify(DEFAULT_PRESS_CONTENT)),
      variantId: "horizontal",
      mode: "layout",
      requirements: { observations: ["layout", "fit", "decisions", "images", "resourceFailures"], guarantees: [] },
      parameters: {},
    }, context);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.inputSha256).toHaveLength(64);
    expect(result.value.report.mappedInputSha256).toHaveLength(64);
    expect(TemplateRenderReportSchema.safeParse(result.value.report).success).toBe(true);
    expect(result.value.report.observations.glyphFonts.status).toBe("not-observed");
    expect(result.value.report.observations.resourceBytes.status).toBe("not-observed");
    expect(result.value.pdf).toBeNull();
  });

  it("rejects denied library assets before metadata or storage access", async () => {
    mockCanUseAsset.mockResolvedValue(false);
    const foreignKey = `library/aa/${"b".repeat(64)}.png`;
    const result = await renderPressTemplate({
      package: { descriptor, digest, approval: {} as never, assetSnapshot: {} as never, readAsset: vi.fn() } as never,
      inputJson: new TextEncoder().encode(JSON.stringify({ ...DEFAULT_PRESS_CONTENT, banner: { key: foreignKey, alt: "foreign" } })),
      variantId: "horizontal",
      mode: "layout",
      requirements: { observations: [], guarantees: [] },
      parameters: {},
    }, context);

    expect(result).toMatchObject({ ok: false, error: { reason: "INPUT_FORBIDDEN" } });
    expect(mockCanUseAsset).toHaveBeenCalledWith(context.actor, foreignKey);
    expect(mockDbSelect).not.toHaveBeenCalled();
    expect(mockStorageDownload).not.toHaveBeenCalled();
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it.each([
    "creators/creator-1/press/vectors/job-1/cutpath.svg",
    "creators/creator-1/press/masks/asset-1.png",
    "creators/creator-1/press/treatments/job-1/active-mask.png",
    "creators/creator-1/press/treatments/job-1/manifest.json",
    "creators/creator-1/press//masks/asset-1.png",
  ])("rejects staged non-display artifact %s before storage or browser work", async (key) => {
    const result = await renderPressTemplate({
      package: { descriptor, digest, approval: {} as never, assetSnapshot: {} as never, readAsset: vi.fn() } as never,
      inputJson: new TextEncoder().encode(JSON.stringify({ ...DEFAULT_PRESS_CONTENT, banner: { key, alt: "Unsafe artifact" } })),
      variantId: "horizontal",
      mode: "layout",
      requirements: { observations: [], guarantees: [] },
      parameters: {},
    }, context);

    expect(result).toMatchObject({ ok: false, error: { reason: "INPUT_FORBIDDEN" } });
    expect(mockCanUseAsset).not.toHaveBeenCalled();
    expect(mockDbSelect).not.toHaveBeenCalled();
    expect(mockStorageDownload).not.toHaveBeenCalled();
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it.each([
    ["band-sheet", "releases[0].photos[0].key", descriptor, (key: string) => ({
      ...DEFAULT_PRESS_CONTENT,
      releases: [releaseInput({ photos: [{ key, alt: "Private release photo" }] })],
    })],
    ["release-sheet", "artKey", releasePackage("release-sheet", { id: "standard", imageSlots: ["cover"] }), (key: string) => releaseInput({ artKey: key })],
    ["release-epk", "artKey", releasePackage("release-epk", { id: "solo", imageSlots: ["banner", "gallery", "cover"] }), (key: string) => releaseInput({ artKey: key })],
  ] as const)("carries the admin role through %s preparation into library authorization at %s", async (_product, _position, productDescriptor, inputWith) => {
    // Another creator's private asset: the library answers true for the admin flag alone, so a
    // dropped role fails inside preparation after the admission walk has already passed.
    const foreignPrivateKey = `library/aa/${"d".repeat(64)}.png`;
    mockCanUseAsset.mockImplementation((actor: { isAdmin: boolean }) => actor.isAdmin);
    mockDbSelect.mockReturnValue({
      from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
    });

    const result = await renderPressTemplate({
      package: { descriptor: productDescriptor, digest, approval: {} as never, assetSnapshot: {} as never, readAsset: vi.fn() } as never,
      inputJson: new TextEncoder().encode(JSON.stringify(inputWith(foreignPrivateKey))),
      mode: "layout",
      requirements: { observations: [], guarantees: [] },
      parameters: {},
    }, { ...context, actor: { creatorId: "creator-1", isAdmin: true } });

    expect(result.ok).toBe(true);
    expect(mockCanUseAsset).toHaveBeenCalledTimes(2);
    for (const [actor, key] of mockCanUseAsset.mock.calls) {
      expect(actor).toEqual({ creatorId: "creator-1", isAdmin: true });
      expect(key).toBe(foreignPrivateKey);
    }
    expect(mockCapture).toHaveBeenCalledOnce();
    expect(mockStorageDownload).not.toHaveBeenCalled();
  });

  it("rejects unavailable image observations unconditionally instead of treating them as empty", async () => {
    mockCapture.mockResolvedValueOnce(ok({
      ...capture,
      observations: {
        ...capture.observations,
        images: { status: "not-observed", reason: "capture unavailable" },
      },
    }));
    const result = await renderPressTemplate({
      package: { descriptor, digest, approval: {} as never, assetSnapshot: {} as never, readAsset: vi.fn() } as never,
      inputJson: new TextEncoder().encode(JSON.stringify(DEFAULT_PRESS_CONTENT)),
      variantId: "horizontal",
      mode: "layout",
      requirements: { observations: ["images"], guarantees: [] },
      parameters: {},
    }, context);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe("UNSUPPORTED_REQUIREMENT");
  });

  it("preserves inspected PDF geometry before rejecting a single-page policy violation", async () => {
    mockCapture.mockResolvedValueOnce(ok({ ...capture, pdf: new Uint8Array([37, 80, 68, 70]) }));
    mockInspect.mockReturnValueOnce(ok({
      pageCount: 2,
      pages: [
        { index: 0, mediaBox: { x: 0, y: 0, width: 612, height: 792 }, cropBox: { x: 0, y: 0, width: 612, height: 792 }, rotationDegrees: 0 },
        { index: 1, mediaBox: { x: 0, y: 0, width: 612, height: 792 }, cropBox: { x: 0, y: 0, width: 612, height: 792 }, rotationDegrees: 0 },
      ],
    }));
    const result = await renderPressTemplate({
      package: { descriptor, digest, approval: {} as never, assetSnapshot: {} as never, readAsset: vi.fn() } as never,
      inputJson: new TextEncoder().encode(JSON.stringify(DEFAULT_PRESS_CONTENT)),
      variantId: "horizontal",
      mode: "pdf",
      requirements: { observations: [], guarantees: [] },
      parameters: {},
    }, context);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.reason).toBe("FIT_REJECTED");
      expect(result.error.report?.observations.pdf).toMatchObject({ status: "observed", value: { pageCount: 2 } });
    }
  });

  it("rejects a registered adapter's envelope binding before browser or storage work", async () => {
    const result = await renderPressTemplate({
      package: { descriptor: { ...descriptor, content: { schemaId: "press-content", bindings: [{ name: "content", pointer: "/content", required: true }] } }, digest } as never,
      inputJson: new TextEncoder().encode(JSON.stringify(DEFAULT_PRESS_CONTENT)),
      mode: "layout",
      requirements: { observations: [], guarantees: [] },
      parameters: {},
    }, context);

    expect(result).toMatchObject({ ok: false, error: { reason: "INVALID_PACKAGE" } });
    expect(mockCapture).not.toHaveBeenCalled();
    expect(mockCanUseAsset).not.toHaveBeenCalled();
  });
});
