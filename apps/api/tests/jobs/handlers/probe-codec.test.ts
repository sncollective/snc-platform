import { describe, it, expect, vi, afterEach } from "vitest";

import { JOB_QUEUES } from "../../../src/jobs/queue-names.js";

// ── Setup Factory ──

const makeContentRow = (overrides: Record<string, unknown> = {}) => ({
  id: "content-1",
  creatorId: "creator-1",
  mediaKey: "content/content-1/media/video.mov",
  thumbnailKey: null,
  type: "video",
  ...overrides,
});

const makeJobRecord = (overrides: Record<string, unknown> = {}) => ({
  id: "job-record-1",
  contentId: "content-1",
  type: "probe",
  status: "queued",
  ...overrides,
});

const makeProbeResult = (overrides: Record<string, unknown> = {}) => ({
  videoCodec: "h264",
  audioCodec: "aac",
  width: 1920,
  height: 1080,
  duration: 120.5,
  bitrate: 5000000,
  dataStreamCount: 0,
  colorTransfer: null,
  colorPrimaries: null,
  isHdr: false,
  ...overrides,
});

const makeJob = (data: Record<string, unknown> = {}, retryCount = 0) => ({
  id: "pg-boss-job-1",
  name: JOB_QUEUES.PROBE_CODEC,
  retryCount,
  data: { contentId: "content-1", ...data },
});

const setupModule = async () => {
  const mockGetContentForJob = vi.fn().mockResolvedValue(makeContentRow());
  const mockCreateJob = vi.fn().mockResolvedValue(makeJobRecord());
  const mockUpdateJob = vi.fn().mockResolvedValue(undefined);
  const mockUpdateContentProcessing = vi.fn().mockResolvedValue(undefined);
  const mockDownloadToTemp = vi.fn().mockResolvedValue({ ok: true, value: "/tmp/snc-media/uuid-probe.mov" });
  const mockCleanupTemp = vi.fn().mockResolvedValue(undefined);

  const mockProbeMedia = vi.fn().mockResolvedValue({ ok: true, value: makeProbeResult() });
  const mockScanUploadedFile = vi.fn().mockResolvedValue({ ok: true, value: { status: "clean" } });
  const mockStorageDelete = vi.fn().mockResolvedValue({ ok: true, value: undefined });

  const mockBossSend = vi.fn().mockResolvedValue("new-job-id");
  const mockBoss = { send: mockBossSend };

  vi.doMock("../../../src/services/processing-jobs.js", () => ({
    getContentForJob: mockGetContentForJob,
    createJob: mockCreateJob,
    updateJob: mockUpdateJob,
    updateContentProcessing: mockUpdateContentProcessing,
    downloadToTemp: mockDownloadToTemp,
    cleanupTemp: mockCleanupTemp,
  }));

  vi.doMock("../../../src/services/media-processing.js", () => ({
    probeMedia: mockProbeMedia,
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
      info: vi.fn(),
      error: vi.fn(),
      warn: vi.fn(),
      child: vi.fn().mockReturnValue({
        info: vi.fn(),
        error: vi.fn(),
        warn: vi.fn(),
      }),
    },
  }));

  const { handleProbeCodec } = await import("../../../src/jobs/handlers/probe-codec.js");

  return {
    handleProbeCodec,
    mockBoss,
    mockGetContentForJob,
    mockCreateJob,
    mockUpdateJob,
    mockUpdateContentProcessing,
    mockDownloadToTemp,
    mockCleanupTemp,
    mockProbeMedia,
    mockScanUploadedFile,
    mockStorageDelete,
    mockBossSend,
  };
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

// ── Tests ──

describe("handleProbeCodec", () => {
  it("deletes infected media, clears its key, and fails without invoking ffprobe", async () => {
    const { ValidationError } = await import("@snc/shared");
    const {
      handleProbeCodec,
      mockBoss,
      mockScanUploadedFile,
      mockStorageDelete,
      mockProbeMedia,
      mockUpdateContentProcessing,
      mockUpdateJob,
    } = await setupModule();
    mockScanUploadedFile.mockResolvedValueOnce({
      ok: false,
      error: new ValidationError("Upload rejected: malware detected"),
    });

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockStorageDelete).toHaveBeenCalledWith("content/content-1/media/video.mov");
    expect(mockUpdateContentProcessing).toHaveBeenCalledWith("content-1", {
      mediaKey: null,
      processingStatus: "failed",
    });
    expect(mockUpdateJob).toHaveBeenCalledWith("job-record-1", {
      status: "failed",
      error: "Malware detected",
    });
    expect(mockProbeMedia).not.toHaveBeenCalled();
  });

  it("flows skipped_too_large through to probing without deleting the source", async () => {
    const {
      handleProbeCodec,
      mockBoss,
      mockScanUploadedFile,
      mockStorageDelete,
      mockProbeMedia,
      mockUpdateContentProcessing,
    } = await setupModule();
    mockScanUploadedFile.mockResolvedValueOnce({
      ok: true,
      value: { status: "skipped_too_large", bytes: 11, maxBytes: 10 },
    });

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockProbeMedia).toHaveBeenCalledWith("/tmp/snc-media/uuid-probe.mov");
    expect(mockStorageDelete).not.toHaveBeenCalled();
    expect(mockUpdateContentProcessing).toHaveBeenCalledWith("content-1", {
      processingStatus: "ready",
    });
  });

  it("rethrows a non-final scanner outage for pg-boss retry while content stays processing", async () => {
    const { AppError } = await import("@snc/shared");
    const {
      handleProbeCodec,
      mockBoss,
      mockScanUploadedFile,
      mockProbeMedia,
      mockUpdateContentProcessing,
      mockUpdateJob,
      mockCleanupTemp,
    } = await setupModule();
    const outage = new AppError("MALWARE_SCAN_UNAVAILABLE", "Malware scanning service is unavailable", 503);
    mockScanUploadedFile.mockResolvedValueOnce({ ok: false, error: outage });

    await expect(handleProbeCodec([makeJob({}, 0) as never], mockBoss as never)).rejects.toBe(outage);

    expect(mockUpdateJob).toHaveBeenCalledWith("job-record-1", {
      status: "failed",
      error: outage.message,
    });
    expect(mockUpdateContentProcessing).not.toHaveBeenCalledWith(
      "content-1",
      expect.objectContaining({ processingStatus: "failed" }),
    );
    expect(mockProbeMedia).not.toHaveBeenCalled();
    expect(mockCleanupTemp).toHaveBeenCalledOnce();
  });

  it("marks content failed on the final scanner-outage attempt", async () => {
    const { AppError } = await import("@snc/shared");
    const {
      handleProbeCodec,
      mockBoss,
      mockScanUploadedFile,
      mockUpdateContentProcessing,
      mockUpdateJob,
    } = await setupModule();
    mockScanUploadedFile.mockResolvedValueOnce({
      ok: false,
      error: new AppError("MALWARE_SCAN_UNAVAILABLE", "Malware scanning service is unavailable", 503),
    });

    await handleProbeCodec([makeJob({}, 2) as never], mockBoss as never);

    expect(mockUpdateJob).toHaveBeenCalledWith("job-record-1", {
      status: "failed",
      error: "Malware scanning service is unavailable",
    });
    expect(mockUpdateContentProcessing).toHaveBeenCalledWith("content-1", {
      processingStatus: "failed",
    });
  });

  it("probes media and stores metadata on content", async () => {
    const { handleProbeCodec, mockBoss, mockUpdateContentProcessing } = await setupModule();

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockUpdateContentProcessing).toHaveBeenCalledWith(
      "content-1",
      expect.objectContaining({
        videoCodec: "h264",
        audioCodec: "aac",
        width: 1920,
        height: 1080,
        duration: 120.5,
        bitrate: 5000000,
      }),
    );
  });

  it("marks content ready when codec is H.264-compatible", async () => {
    const { handleProbeCodec, mockBoss, mockUpdateContentProcessing } = await setupModule();

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockUpdateContentProcessing).toHaveBeenCalledWith(
      "content-1",
      expect.objectContaining({ processingStatus: "ready" }),
    );
  });

  it("queues transcode job when codec requires transcoding (HEVC)", async () => {
    const { handleProbeCodec, mockBoss, mockProbeMedia, mockBossSend } = await setupModule();
    mockProbeMedia.mockResolvedValue({ ok: true, value: makeProbeResult({ videoCodec: "hevc" }) });

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockBossSend).toHaveBeenCalledWith(JOB_QUEUES.TRANSCODE, { contentId: "content-1", isHdr: false, sourceHeight: 1080 });
  });

  it("does NOT queue transcode for H.264 video", async () => {
    const { handleProbeCodec, mockBoss, mockBossSend } = await setupModule();

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockBossSend).not.toHaveBeenCalledWith(JOB_QUEUES.TRANSCODE, expect.anything());
  });

  it("queues thumbnail when no custom thumbnail exists", async () => {
    const { handleProbeCodec, mockBoss, mockBossSend } = await setupModule();

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockBossSend).toHaveBeenCalledWith(JOB_QUEUES.EXTRACT_THUMBNAIL, { contentId: "content-1" });
  });

  it("skips thumbnail when custom thumbnail already exists", async () => {
    const { handleProbeCodec, mockBoss, mockGetContentForJob, mockBossSend } = await setupModule();
    mockGetContentForJob.mockResolvedValue(makeContentRow({ thumbnailKey: "content/content-1/media/thumb.jpg" }));

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockBossSend).not.toHaveBeenCalledWith(JOB_QUEUES.EXTRACT_THUMBNAIL, expect.anything());
  });

  it("skips when content or mediaKey not found", async () => {
    const { handleProbeCodec, mockBoss, mockGetContentForJob, mockCreateJob } = await setupModule();
    mockGetContentForJob.mockResolvedValue(null);

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockCreateJob).not.toHaveBeenCalled();
  });

  it("marks job and content as failed when download fails", async () => {
    const { handleProbeCodec, mockBoss, mockDownloadToTemp, mockUpdateJob, mockUpdateContentProcessing } =
      await setupModule();
    mockDownloadToTemp.mockResolvedValue({
      ok: false,
      error: { message: "Download error" },
    });

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockUpdateJob).toHaveBeenCalledWith(
      "job-record-1",
      expect.objectContaining({ status: "failed", error: "Download error" }),
    );
    expect(mockUpdateContentProcessing).toHaveBeenCalledWith(
      "content-1",
      expect.objectContaining({ processingStatus: "failed" }),
    );
  });

  it("marks job and content as failed when probe fails", async () => {
    const { handleProbeCodec, mockBoss, mockProbeMedia, mockUpdateJob, mockUpdateContentProcessing } =
      await setupModule();
    mockProbeMedia.mockResolvedValue({ ok: false, error: { message: "ffprobe error" } });

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockUpdateJob).toHaveBeenCalledWith(
      "job-record-1",
      expect.objectContaining({ status: "failed", error: "ffprobe error" }),
    );
    expect(mockUpdateContentProcessing).toHaveBeenCalledWith(
      "content-1",
      expect.objectContaining({ processingStatus: "failed" }),
    );
  });

  it("cleans up temp file on success", async () => {
    const { handleProbeCodec, mockBoss, mockCleanupTemp } = await setupModule();

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockCleanupTemp).toHaveBeenCalledWith("/tmp/snc-media/uuid-probe.mov");
  });

  it("cleans up temp file even when probe fails", async () => {
    const { handleProbeCodec, mockBoss, mockProbeMedia, mockCleanupTemp } = await setupModule();
    mockProbeMedia.mockResolvedValue({ ok: false, error: { message: "ffprobe error" } });

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockCleanupTemp).toHaveBeenCalledWith("/tmp/snc-media/uuid-probe.mov");
  });

  it("queues transcode for H.264 when HDR is detected", async () => {
    const { handleProbeCodec, mockBoss, mockProbeMedia, mockBossSend } = await setupModule();
    mockProbeMedia.mockResolvedValue({
      ok: true,
      value: makeProbeResult({ videoCodec: "h264", isHdr: true, colorTransfer: "smpte2084", colorPrimaries: "bt2020" }),
    });

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockBossSend).toHaveBeenCalledWith(JOB_QUEUES.TRANSCODE, { contentId: "content-1", isHdr: true, sourceHeight: 1080 });
  });

  it("does NOT mark HDR H.264 content as ready without transcoding", async () => {
    const { handleProbeCodec, mockBoss, mockProbeMedia, mockUpdateContentProcessing } = await setupModule();
    mockProbeMedia.mockResolvedValue({
      ok: true,
      value: makeProbeResult({ videoCodec: "h264", isHdr: true, colorTransfer: "smpte2084", colorPrimaries: "bt2020" }),
    });

    await handleProbeCodec([makeJob() as never], mockBoss as never);

    expect(mockUpdateContentProcessing).not.toHaveBeenCalledWith(
      "content-1",
      expect.objectContaining({ processingStatus: "ready" }),
    );
  });
});
