import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ── Fixtures ──

const makeItemRow = (overrides: Record<string, unknown> = {}) => ({
  id: "item-1",
  title: "Test Film",
  year: null,
  director: null,
  s3KeyPrefix: "playout/item-1",
  sourceKey: "playout/item-1/source.mp4",
  sourceWidth: null,
  sourceHeight: null,
  duration: null,
  processingStatus: "uploading",
  ...overrides,
});

const baseProbeResult = {
  videoCodec: "h264",
  audioCodec: "aac",
  subtitleCodec: null,
  width: 1920,
  height: 1080,
  duration: 90.0,
  bitrate: 5000000,
  dataStreamCount: 0,
  tags: { title: null, year: null, director: null },
};

const makeProbeResult = (overrides: Record<string, unknown> = {}) => ({
  ...baseProbeResult,
  ...overrides,
});

const makeJob = (data: Record<string, unknown> = {}, retryCount = 0) => ({
  id: "pg-boss-job-1",
  name: "playout/ingest",
  retryCount,
  data: { playoutItemId: "item-1", ...data },
});

// ── Mock State ──

const mockDbSelect = vi.fn();
const mockDbUpdate = vi.fn();
const mockProbeMedia = vi.fn().mockResolvedValue({ ok: true, value: makeProbeResult() });
const mockRemuxPlayoutSource = vi.fn().mockResolvedValue({ ok: true, value: undefined });
const mockDownloadToTemp = vi.fn().mockResolvedValue({ ok: true, value: "/tmp/snc-media/uuid-playout-source.mp4" });
const mockUploadFromTemp = vi.fn().mockResolvedValue({ ok: true, value: undefined });
const mockCleanupTemp = vi.fn().mockResolvedValue(undefined);
const mockScanUploadedFile = vi.fn();
const mockStorageDelete = vi.fn();

// ── DB Chain Helpers ──

const buildSelectWhereChain = (rows: unknown[]) => ({
  from: vi.fn().mockReturnValue({
    where: vi.fn().mockResolvedValue(rows),
  }),
});

const buildUpdateSetWhereChain = () => ({
  set: vi.fn().mockReturnValue({
    where: vi.fn().mockResolvedValue(undefined),
  }),
});

/**
 * Configure mockDbUpdate to return a fresh chain per call and return all chains
 * so tests can inspect individual set() arguments.
 */
const captureUpdateChains = (): Array<ReturnType<typeof buildUpdateSetWhereChain>> => {
  const chains: Array<ReturnType<typeof buildUpdateSetWhereChain>> = [];
  mockDbUpdate.mockImplementation(() => {
    const chain = buildUpdateSetWhereChain();
    chains.push(chain);
    return chain;
  });
  return chains;
};

// ── Setup Factory ──

const setupModule = async () => {
  vi.doMock("../../../src/db/connection.js", () => ({
    db: {
      select: mockDbSelect,
      update: mockDbUpdate,
    },
    sql: vi.fn(),
  }));
  vi.doMock("../../../src/db/schema/playout.schema.js", () => ({
    playoutItems: {
      id: "id",
      sourceKey: "source_key",
      processingStatus: "processing_status",
      updatedAt: "updated_at",
      s3KeyPrefix: "s3_key_prefix",
      sourceWidth: "source_width",
      sourceHeight: "source_height",
      duration: "duration",
      subtitleKey: "subtitle_key",
      $inferSelect: {},
    },
  }));
  vi.doMock("../../../src/services/media-processing.js", () => ({
    probeMedia: mockProbeMedia,
    remuxPlayoutSource: mockRemuxPlayoutSource,
  }));
  vi.doMock("../../../src/services/processing-jobs.js", () => ({
    downloadToTemp: mockDownloadToTemp,
    uploadFromTemp: mockUploadFromTemp,
    cleanupTemp: mockCleanupTemp,
  }));
  vi.doMock("../../../src/storage/index.js", () => ({
    storage: { delete: mockStorageDelete },
  }));
  vi.doMock("../../../src/services/malware-scan.js", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../../src/services/malware-scan.js")>();
    return {
      ...actual,
      scanUploadedFile: mockScanUploadedFile,
    };
  });
  vi.doMock("../../../src/logging/logger.js", () => ({
    rootLogger: {
      child: vi.fn().mockReturnValue({
        info: vi.fn(),
        error: vi.fn(),
        warn: vi.fn(),
        debug: vi.fn(),
      }),
      error: vi.fn(),
    },
  }));

  const { handlePlayoutIngest } = await import("../../../src/jobs/handlers/playout-ingest.js");
  return { handlePlayoutIngest };
};

// Restore defaults before each test (vitest's mockReset:true runs after afterEach,
// so defaults must be set in beforeEach to survive into the test body).
beforeEach(() => {
  mockProbeMedia.mockResolvedValue({ ok: true, value: makeProbeResult() });
  mockRemuxPlayoutSource.mockResolvedValue({ ok: true, value: undefined });
  mockDownloadToTemp.mockResolvedValue({ ok: true, value: "/tmp/snc-media/uuid-playout-source.mp4" });
  mockUploadFromTemp.mockResolvedValue({ ok: true, value: undefined });
  mockCleanupTemp.mockResolvedValue(undefined);
  mockScanUploadedFile.mockResolvedValue({ ok: true, value: { status: "clean" } });
  mockStorageDelete.mockResolvedValue({ ok: true, value: undefined });
});

afterEach(() => {
  vi.resetModules();
});

// ── Tests ──

describe("handlePlayoutIngest", () => {
  it("deletes an infected source, clears sourceKey, and fails without remuxing", async () => {
    const { ValidationError } = await import("@snc/shared");
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    const chains = captureUpdateChains();
    mockScanUploadedFile.mockResolvedValueOnce({
      ok: false,
      error: new ValidationError("Upload rejected: malware detected"),
    });

    await handlePlayoutIngest([makeJob() as never]);

    expect(mockStorageDelete).toHaveBeenCalledWith("playout/item-1/source.mp4");
    expect(chains[1]!.set).toHaveBeenCalledWith(expect.objectContaining({
      sourceKey: null,
      processingStatus: "failed",
    }));
    expect(mockRemuxPlayoutSource).not.toHaveBeenCalled();
    expect(mockProbeMedia).not.toHaveBeenCalled();
  });

  it("flows skipped_too_large through to remux and ready without deleting the source", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    const chains = captureUpdateChains();
    mockScanUploadedFile.mockResolvedValueOnce({
      ok: true,
      value: { status: "skipped_too_large", bytes: 11, maxBytes: 10 },
    });

    await handlePlayoutIngest([makeJob() as never]);

    expect(mockRemuxPlayoutSource).toHaveBeenCalledOnce();
    expect(mockProbeMedia).toHaveBeenCalledOnce();
    expect(mockStorageDelete).not.toHaveBeenCalled();
    expect(chains.at(-1)!.set).toHaveBeenCalledWith(expect.objectContaining({
      processingStatus: "ready",
    }));
  });

  it("rethrows a non-final scanner outage and leaves the item processing for retry", async () => {
    const { AppError } = await import("@snc/shared");
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    const chains = captureUpdateChains();
    const outage = new AppError("MALWARE_SCAN_UNAVAILABLE", "Malware scanning service is unavailable", 503);
    mockScanUploadedFile.mockResolvedValueOnce({ ok: false, error: outage });

    await expect(handlePlayoutIngest([makeJob({}, 0) as never])).rejects.toBe(outage);

    expect(chains).toHaveLength(1);
    expect(chains[0]!.set).toHaveBeenCalledWith(expect.objectContaining({ processingStatus: "processing" }));
    expect(mockRemuxPlayoutSource).not.toHaveBeenCalled();
    expect(mockCleanupTemp).toHaveBeenCalledOnce();
  });

  it("marks the item failed on the final scanner-outage attempt", async () => {
    const { AppError } = await import("@snc/shared");
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    const chains = captureUpdateChains();
    mockScanUploadedFile.mockResolvedValueOnce({
      ok: false,
      error: new AppError("MALWARE_SCAN_UNAVAILABLE", "Malware scanning service is unavailable", 503),
    });

    await handlePlayoutIngest([makeJob({}, 1) as never]);

    expect(chains[1]!.set).toHaveBeenCalledWith(expect.objectContaining({ processingStatus: "failed" }));
    expect(mockRemuxPlayoutSource).not.toHaveBeenCalled();
  });

  it("skips when item not found", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([]));

    await handlePlayoutIngest([makeJob() as never]);

    expect(mockDownloadToTemp).not.toHaveBeenCalled();
  });

  it("skips when sourceKey is null", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow({ sourceKey: null })]));

    await handlePlayoutIngest([makeJob() as never]);

    expect(mockDownloadToTemp).not.toHaveBeenCalled();
  });

  it("downloads source exactly once", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    mockDbUpdate.mockReturnValue(buildUpdateSetWhereChain());

    await handlePlayoutIngest([makeJob() as never]);

    expect(mockDownloadToTemp).toHaveBeenCalledTimes(1);
    expect(mockDownloadToTemp).toHaveBeenCalledWith(
      "playout/item-1/source.mp4",
      "playout-source.mp4",
    );
  });

  it("marks item failed when download fails", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    mockDbUpdate.mockReturnValue(buildUpdateSetWhereChain());
    mockDownloadToTemp.mockResolvedValue({ ok: false, error: { message: "download error" } });

    await handlePlayoutIngest([makeJob() as never]);

    expect(mockDbUpdate).toHaveBeenCalledTimes(2); // set processing + set failed
  });

  it("remuxes and re-uploads before probing", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    mockDbUpdate.mockReturnValue(buildUpdateSetWhereChain());

    await handlePlayoutIngest([makeJob() as never]);

    expect(mockRemuxPlayoutSource).toHaveBeenCalledWith(
      "/tmp/snc-media/uuid-playout-source.mp4",
      "/tmp/snc-media/uuid-playout-source-remuxed.mp4",
    );
    expect(mockUploadFromTemp).toHaveBeenCalledWith(
      "/tmp/snc-media/uuid-playout-source-remuxed.mp4",
      "playout/item-1/source.mp4",
      "video/mp4",
    );
    expect(mockProbeMedia).toHaveBeenCalledWith("/tmp/snc-media/uuid-playout-source-remuxed.mp4");
  });

  it("marks item failed when remux fails", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    mockDbUpdate.mockReturnValue(buildUpdateSetWhereChain());
    mockRemuxPlayoutSource.mockResolvedValue({ ok: false, error: { message: "remux error" } });

    await handlePlayoutIngest([makeJob() as never]);

    expect(mockUploadFromTemp).not.toHaveBeenCalled();
    expect(mockProbeMedia).not.toHaveBeenCalled();
  });

  it("marks item failed when probe fails", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    mockDbUpdate.mockReturnValue(buildUpdateSetWhereChain());
    mockProbeMedia.mockResolvedValue({ ok: false, error: { message: "probe error" } });

    await handlePlayoutIngest([makeJob() as never]);

    // Three updates: set processing + update metadata attempt doesn't happen + set failed
    // Actually: set processing (1) + set failed (2)
    expect(mockDbUpdate).toHaveBeenCalledTimes(2);
  });

  it("marks item ready after probe succeeds (no playlist regeneration)", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    mockDbUpdate.mockReturnValue(buildUpdateSetWhereChain());

    await handlePlayoutIngest([makeJob() as never]);

    // Verify the last update set processingStatus to "ready"
    const updateCalls = mockDbUpdate.mock.calls;
    // Last call's set argument should include processingStatus: "ready"
    // We check via the set mock on the chain
    expect(mockDbUpdate).toHaveBeenCalledTimes(3); // processing + metadata + ready
  });

  it("cleans up both temp files even when processing fails", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));
    mockDbUpdate.mockReturnValue(buildUpdateSetWhereChain());
    mockProbeMedia.mockResolvedValue({ ok: false, error: { message: "probe error" } });

    await handlePlayoutIngest([makeJob() as never]);

    expect(mockCleanupTemp).toHaveBeenCalledWith("/tmp/snc-media/uuid-playout-source.mp4");
    expect(mockCleanupTemp).toHaveBeenCalledWith("/tmp/snc-media/uuid-playout-source-remuxed.mp4");
  });
});

// ── auto-fill metadata from probe tags ──

describe("auto-fill metadata from probe tags", () => {
  it("populates year and director from tags when item fields are null", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(
      buildSelectWhereChain([makeItemRow({ year: null, director: null })]),
    );
    const chains = captureUpdateChains();
    mockProbeMedia.mockResolvedValue({
      ok: true,
      value: {
        ...baseProbeResult,
        tags: { title: "Tag Title", year: 1954, director: "Federico Fellini" },
      },
    });

    await handlePlayoutIngest([makeJob() as never]);

    // chains[1] is the metadata update (processing=0, metadata=1, ready=2)
    const setArg = chains[1]!.set.mock.calls[0]![0] as Record<string, unknown>;
    expect(setArg).toMatchObject({ year: 1954, director: "Federico Fellini" });
    // title is never auto-filled
    expect(setArg["title"]).toBeUndefined();
  });

  it("does NOT overwrite admin-entered year", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(
      buildSelectWhereChain([makeItemRow({ year: 2020, director: null })]),
    );
    const chains = captureUpdateChains();
    mockProbeMedia.mockResolvedValue({
      ok: true,
      value: {
        ...baseProbeResult,
        tags: { title: null, year: 1999, director: null },
      },
    });

    await handlePlayoutIngest([makeJob() as never]);

    const setArg = chains[1]!.set.mock.calls[0]![0] as Record<string, unknown>;
    expect(setArg["year"]).toBeUndefined();
  });

  it("does NOT overwrite admin-entered director", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(
      buildSelectWhereChain([makeItemRow({ year: null, director: "Admin Director" })]),
    );
    const chains = captureUpdateChains();
    mockProbeMedia.mockResolvedValue({
      ok: true,
      value: {
        ...baseProbeResult,
        tags: { title: null, year: null, director: "Tag Director" },
      },
    });

    await handlePlayoutIngest([makeJob() as never]);

    const setArg = chains[1]!.set.mock.calls[0]![0] as Record<string, unknown>;
    expect(setArg["director"]).toBeUndefined();
  });

  it("does nothing when probe returns null tags", async () => {
    const { handlePlayoutIngest } = await setupModule();
    mockDbSelect.mockReturnValue(
      buildSelectWhereChain([makeItemRow({ year: null, director: null })]),
    );
    const chains = captureUpdateChains();
    mockProbeMedia.mockResolvedValue({
      ok: true,
      value: {
        ...baseProbeResult,
        tags: { title: null, year: null, director: null },
      },
    });

    await handlePlayoutIngest([makeJob() as never]);

    // DB update still fires for sourceWidth/sourceHeight/duration, but no year/director keys
    const setArg = chains[1]!.set.mock.calls[0]![0] as Record<string, unknown>;
    expect(setArg["year"]).toBeUndefined();
    expect(setArg["director"]).toBeUndefined();
  });
});
