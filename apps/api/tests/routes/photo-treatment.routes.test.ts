import { createHash } from "node:crypto";

import { LookRecipeSchema, err, ok } from "@snc/shared";
import { describe, expect, it, vi } from "vitest";

import { makeMockUser } from "../helpers/auth-fixtures.js";
import { setupRouteTest } from "../helpers/route-test-factory.js";

const mocks = vi.hoisted(() => ({
  findCreatorProfile: vi.fn(),
  requireCreatorPermission: vi.fn(),
  checkCreatorPermission: vi.fn(),
  getBoss: vi.fn(),
  createCreatorBandPalette: vi.fn(),
  createPhotoCandidateJob: vi.fn(),
  createPhotoPromptJob: vi.fn(),
  createPhotoSegmentJob: vi.fn(),
  createPhotoTreatmentJob: vi.fn(),
  deleteCreatorBandPalette: vi.fn(),
  deletePhotoMaskOverride: vi.fn(),
  getPhotoMaskState: vi.fn(),
  getPhotoTreatmentArtifact: vi.fn(),
  getPhotoTreatmentJob: vi.fn(),
  listCreatorBandPalettes: vi.fn(),
  listPhotoTreatmentJobs: vi.fn(),
  putPhotoMaskOverride: vi.fn(),
  updateCreatorBandPalette: vi.fn(),
  storageDownload: vi.fn(),
}));

const creatorId = "creator-1";
const assetId = "11111111-1111-4111-8111-111111111111";
const paletteId = "22222222-2222-4222-8222-222222222222";
const jobId = "33333333-3333-4333-8333-333333333333";
const sourceSha256 = "a".repeat(64);
const svg = new TextEncoder().encode("<svg><path d=\"M0 0L1 1\"/></svg>");
const svgKey = `creators/${creatorId}/press/vectors/${jobId}/cutpath.svg`;
const png = Uint8Array.from(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
));
const palette = {
  schema: "snc.band-palette/v1",
  id: "route-palette",
  label: "Route palette",
  tokens: {
    ink: { primary: { $type: "color", $value: { colorSpace: "srgb", components: [0, 0, 0], hex: "#000000" } } },
    paper: {
      stock: { $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#FFFFFF" } },
      pulp: { $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#FFFFFF" } },
    },
  },
  swatches: [
    { id: "black", label: "Black", $type: "color", $value: { colorSpace: "srgb", components: [0, 0, 0], hex: "#000000" } },
    { id: "white", label: "White", $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#FFFFFF" } },
  ],
} as const;
const paletteResponse = {
  id: paletteId,
  creatorId,
  slug: "route-palette",
  label: "Route palette",
  palette,
  isDefault: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};
const job = {
  id: jobId,
  creatorId,
  assetId,
  sourceSha256,
  paletteId,
  segmentationId: null,
  maskOverrideId: null,
  op: "treat",
  status: "queued",
  requestPayload: {},
  resolvedCutProfile: null,
  resolvedMaskSource: null,
  resolvedMediumEngine: null,
  candidates: null,
  artifacts: [],
  errorCode: null,
  errorMessage: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  completedAt: null,
};
const recipe = LookRecipeSchema.parse({
  schema: "snc.look-recipe/v1", recipe_id: "route-treatment", tier: "print_promo_hero", max_px: 256,
  model_profile: "fast-union", segmentation_provider: "rembg", cut_profile: "stage", medium: "brand-photo",
  medium_color: "auto", medium_engine: "numpy", cut_mode: "scissor", matte_mode: "none", matte_color: "auto",
  emit_svg: true, palette_ref: "route-palette",
  seed_input: { user_seed: 42, source_sha256: sourceSha256, canonical_variant_key: "route-treatment" },
  dials: {},
});
const vectorArtifact = {
  kind: "cutout_svg",
  key: svgKey,
  fileName: "cutpath.svg",
  contentType: "image/svg+xml",
  sha256: createHash("sha256").update(svg).digest("hex"),
  bytes: svg.byteLength,
};

const ctx = setupRouteTest({
  defaultAuth: { user: makeMockUser({ id: "owner-1" }), roles: [] },
  mocks: () => {
    vi.doMock("../../src/lib/creator-helpers.js", () => ({ findCreatorProfile: mocks.findCreatorProfile }));
    vi.doMock("../../src/services/creator-team.js", () => ({
      requireCreatorPermission: mocks.requireCreatorPermission,
      checkCreatorPermission: mocks.checkCreatorPermission,
    }));
    vi.doMock("../../src/jobs/boss.js", () => ({ getBoss: mocks.getBoss }));
    vi.doMock("../../src/services/photo-treatment.js", () => ({
      createCreatorBandPalette: mocks.createCreatorBandPalette,
      createPhotoCandidateJob: mocks.createPhotoCandidateJob,
      createPhotoPromptJob: mocks.createPhotoPromptJob,
      createPhotoSegmentJob: mocks.createPhotoSegmentJob,
      createPhotoTreatmentJob: mocks.createPhotoTreatmentJob,
      deleteCreatorBandPalette: mocks.deleteCreatorBandPalette,
      deletePhotoMaskOverride: mocks.deletePhotoMaskOverride,
      getPhotoMaskState: mocks.getPhotoMaskState,
      getPhotoTreatmentArtifact: mocks.getPhotoTreatmentArtifact,
      getPhotoTreatmentJob: mocks.getPhotoTreatmentJob,
      listCreatorBandPalettes: mocks.listCreatorBandPalettes,
      listPhotoTreatmentJobs: mocks.listPhotoTreatmentJobs,
      putPhotoMaskOverride: mocks.putPhotoMaskOverride,
      updateCreatorBandPalette: mocks.updateCreatorBandPalette,
    }));
    vi.doMock("../../src/storage/index.js", () => ({ storage: { download: mocks.storageDownload } }));
    vi.doMock("../../src/middleware/rate-limit.js", () => ({
      rateLimiter: () => async (_c: unknown, next: () => Promise<void>) => next(),
    }));
  },
  mountRoute: async (app) => {
    const { photoTreatmentRoutes } = await import("../../src/routes/photo-treatment.routes.js");
    app.route("/api/creators", photoTreatmentRoutes);
  },
  beforeEach: () => {
    vi.resetAllMocks();
    mocks.findCreatorProfile.mockResolvedValue({ id: creatorId });
    mocks.requireCreatorPermission.mockResolvedValue(undefined);
    mocks.checkCreatorPermission.mockResolvedValue(true);
    mocks.getBoss.mockReturnValue({});
    for (const mock of [
      mocks.createPhotoCandidateJob,
      mocks.createPhotoPromptJob,
      mocks.createPhotoSegmentJob,
      mocks.createPhotoTreatmentJob,
      mocks.getPhotoTreatmentJob,
    ]) mock.mockResolvedValue(ok(job));
    mocks.createCreatorBandPalette.mockResolvedValue(ok(paletteResponse));
    mocks.updateCreatorBandPalette.mockResolvedValue(ok(paletteResponse));
    mocks.listCreatorBandPalettes.mockResolvedValue(ok([paletteResponse]));
    mocks.listPhotoTreatmentJobs.mockResolvedValue(ok([job]));
    mocks.deleteCreatorBandPalette.mockResolvedValue(ok(undefined));
    mocks.deletePhotoMaskOverride.mockResolvedValue(ok(undefined));
    mocks.getPhotoMaskState.mockResolvedValue(ok({
      override: null,
      segmentation: null,
      candidates: [],
      workingFrame: null,
    }));
    mocks.putPhotoMaskOverride.mockResolvedValue(ok({
      id: "44444444-4444-4444-8444-444444444444",
      maskKey: `creators/${creatorId}/press/masks/${assetId}.png`,
      maskSha256: createHash("sha256").update(png).digest("hex"),
    }));
    mocks.getPhotoTreatmentArtifact.mockResolvedValue(ok({ job, artifact: vectorArtifact }));
    mocks.storageDownload.mockResolvedValue(ok({
      size: svg.byteLength,
      stream: new ReadableStream<Uint8Array>({
        start(controller) { controller.enqueue(svg); controller.close(); },
      }),
    }));
  },
});

const base = `/api/creators/${creatorId}/photo-treatments`;
const json = (body: unknown): { headers: Record<string, string>; body: string } => ({
  headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const paletteInput = { slug: "route-palette", label: "Route palette", palette, isDefault: true };

describe("photo-treatment route contracts", () => {
  it.each([
    { name: "list palettes", method: "GET", path: `${base}/palettes`, status: 200 },
    { name: "create palette", method: "POST", path: `${base}/palettes`, status: 201, ...json(paletteInput) },
    { name: "update palette", method: "PUT", path: `${base}/palettes/${paletteId}`, status: 200, ...json(paletteInput) },
    { name: "delete palette", method: "DELETE", path: `${base}/palettes/${paletteId}`, status: 204 },
    { name: "dispatch segment", method: "POST", path: `${base}/segment`, status: 202, ...json({ assetId }) },
    { name: "dispatch candidates", method: "POST", path: `${base}/assets/${assetId}/candidates`, status: 202, ...json({ includeInstruments: true }) },
    { name: "dispatch prompts", method: "POST", path: `${base}/assets/${assetId}/prompts`, status: 202, ...json({ prompts: { include_boxes: [[0, 0, 1, 1]] } }) },
    { name: "read mask state", method: "GET", path: `${base}/assets/${assetId}/mask`, status: 200 },
    { name: "delete mask", method: "DELETE", path: `${base}/assets/${assetId}/mask`, status: 204 },
    { name: "dispatch treatment", method: "POST", path: `${base}/jobs`, status: 202, ...json({ assetId, recipe }) },
    { name: "list jobs", method: "GET", path: `${base}/jobs`, status: 200 },
    { name: "read job", method: "GET", path: `${base}/jobs/${jobId}`, status: 200 },
  ])("exposes $name with its documented status", async ({ method, path, status, ...init }) => {
    const response = await ctx.app.request(path, { method, ...init });
    expect(response.status).toBe(status);
  });

  it("uploads a PNG mask through multipart validation", async () => {
    const body = new FormData();
    body.set("file", new File([png], "mask.png", { type: "image/png" }));
    const response = await ctx.app.request(`${base}/assets/${assetId}/mask`, { method: "PUT", body });
    expect(response.status).toBe(200);
    expect(mocks.putPhotoMaskOverride).toHaveBeenCalledWith(
      { creatorId, isAdmin: false }, "owner-1", assetId, expect.any(Uint8Array),
    );
  });

  it("streams SVGs attachment-only with sandbox and private no-store headers", async () => {
    const response = await ctx.app.request(`${base}/jobs/${jobId}/artifacts/0`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/svg+xml");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename=\"cutpath.svg\"");
    expect(response.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("does not stream an artifact stored outside the requested job namespace", async () => {
    mocks.getPhotoTreatmentArtifact.mockResolvedValue(ok({
      job,
      artifact: { ...vectorArtifact, key: `creators/${creatorId}/press/vectors/other-job/cutpath.svg` },
    }));
    const response = await ctx.app.request(`${base}/jobs/${jobId}/artifacts/0`);
    expect(response.status).toBe(404);
    expect(mocks.storageDownload).not.toHaveBeenCalled();
  });

  it("returns the fail-closed dispatch configuration error", async () => {
    const { AppError } = await import("@snc/shared");
    mocks.createPhotoSegmentJob.mockResolvedValue(err(
      new AppError("PHOTO_TREATMENT_NOT_CONFIGURED", "Photo treatment is not configured", 503),
    ));
    const response = await ctx.app.request(`${base}/segment`, {
      method: "POST", ...json({ assetId }),
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "PHOTO_TREATMENT_NOT_CONFIGURED" } });
  });

  it("requires authentication before resolving a creator", async () => {
    ctx.auth.user = null;
    const response = await ctx.app.request(`${base}/jobs`);
    expect(response.status).toBe(401);
    expect(mocks.findCreatorProfile).not.toHaveBeenCalled();
  });

  it("forwards the op query filter when listing jobs", async () => {
    const response = await ctx.app.request(`${base}/jobs?status=completed&op=treat&limit=12&offset=24`);
    expect(response.status).toBe(200);
    expect(mocks.listPhotoTreatmentJobs).toHaveBeenCalledWith(
      creatorId,
      expect.objectContaining({ status: "completed", op: "treat", limit: 12, offset: 24 }),
    );
  });

  it("streams the override mask PNG with hardened headers", async () => {
    const overrideKey = `creators/${creatorId}/press/masks/${assetId}/override.png`;
    mocks.getPhotoMaskState.mockResolvedValueOnce(ok({
      override: {
        id: "44444444-4444-4444-8444-444444444444",
        maskKey: overrideKey,
        maskSha256: createHash("sha256").update(png).digest("hex"),
        origin: "upload",
        prompts: null,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      segmentation: {
        id: "55555555-5555-4555-8555-555555555555",
        modelProfile: "fast-union",
        segmentationProvider: "rembg",
        requestedCutProfile: "auto",
        resolvedCutProfile: "stage",
        activeMaskKey: "photo-cache/masks/cached.png",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      candidates: [],
      workingFrame: { width: 1800, height: 1200 },
    }));
    mocks.storageDownload.mockResolvedValueOnce(ok({
      size: png.byteLength,
      stream: new ReadableStream<Uint8Array>({
        start(controller) { controller.enqueue(png); controller.close(); },
      }),
    }));

    const response = await ctx.app.request(`${base}/assets/${assetId}/mask/download`);
    expect(response.status).toBe(200);
    expect(mocks.storageDownload).toHaveBeenCalledWith(overrideKey);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("falls back to cached segmentation mask when no override exists", async () => {
    const segKey = `photo-cache/masks/${sourceSha256}.png`;
    mocks.getPhotoMaskState.mockResolvedValueOnce(ok({
      override: null,
      segmentation: {
        id: "55555555-5555-4555-8555-555555555555",
        modelProfile: "fast-union",
        segmentationProvider: "rembg",
        requestedCutProfile: "auto",
        resolvedCutProfile: "stage",
        activeMaskKey: segKey,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      candidates: [],
      workingFrame: { width: 1800, height: 1200 },
    }));
    mocks.storageDownload.mockResolvedValueOnce(ok({
      size: png.byteLength,
      stream: new ReadableStream<Uint8Array>({
        start(controller) { controller.enqueue(png); controller.close(); },
      }),
    }));

    const response = await ctx.app.request(`${base}/assets/${assetId}/mask/download`);
    expect(response.status).toBe(200);
    expect(mocks.storageDownload).toHaveBeenCalledWith(segKey);
  });

  it("rejects mask downloads whose key escapes the allowed mask prefixes", async () => {
    mocks.getPhotoMaskState.mockResolvedValueOnce(ok({
      override: {
        id: "44444444-4444-4444-8444-444444444444",
        maskKey: "creators/other-creator/press/masks/escape.png",
        maskSha256: "b".repeat(64),
        origin: "upload",
        prompts: null,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      segmentation: null,
      candidates: [],
      workingFrame: null,
    }));

    const response = await ctx.app.request(`${base}/assets/${assetId}/mask/download`);
    expect(response.status).toBe(404);
    expect(mocks.storageDownload).not.toHaveBeenCalled();
  });

  it("returns 404 when no active mask exists or caller lacks viewPrivate permission, and 401 when unauthenticated", async () => {
    const missing = await ctx.app.request(`${base}/assets/${assetId}/mask/download`);
    expect(missing.status).toBe(404);

    mocks.checkCreatorPermission.mockResolvedValueOnce(false);
    const forbidden = await ctx.app.request(`${base}/assets/${assetId}/mask/download`);
    expect(forbidden.status).toBe(404);
    expect(mocks.getPhotoMaskState).toHaveBeenCalledTimes(1);
    expect(mocks.storageDownload).not.toHaveBeenCalled();

    ctx.auth.user = null;
    const unauth = await ctx.app.request(`${base}/assets/${assetId}/mask/download`);
    expect(unauth.status).toBe(401);
  });
});
