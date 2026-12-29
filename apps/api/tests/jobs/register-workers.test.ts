import { describe, it, expect, vi, afterEach } from "vitest";

import { JOB_QUEUES } from "../../src/jobs/queue-names.js";

// ── Mock pg-boss ──

const mockCreateQueue = vi.fn().mockResolvedValue(undefined);
const mockUpdateQueue = vi.fn().mockResolvedValue(undefined);
const mockWork = vi.fn().mockResolvedValue(undefined);
const mockSchedule = vi.fn().mockResolvedValue(undefined);

const mockBoss = {
  createQueue: mockCreateQueue,
  updateQueue: mockUpdateQueue,
  work: mockWork,
  schedule: mockSchedule,
};

// ── Setup ──

const mockInitialize = vi.fn().mockResolvedValue(undefined);
const mockEnsureBroadcastConfig = vi.fn().mockResolvedValue({ ok: true, value: undefined });

const setupRegisterWorkers = async () => {
  const mockPrivacyMaintenance = vi.fn().mockResolvedValue(undefined);
  // resetAllMocks (afterEach) clears the resolved value — restore it so the boot path's
  // `if (!broadcastConfig.ok)` guard sees a Result, not undefined.
  mockEnsureBroadcastConfig.mockResolvedValue({ ok: true, value: undefined });
  vi.doMock("../../src/config.js", () => ({
    config: {
      MEDIA_FFMPEG_CONCURRENCY: 2,
      PHOTO_WORKER_WALL_SECONDS: 120,
      PHOTO_WORKER_LOCK_TIMEOUT_S: 30,
    },
  }));

  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: {
      child: vi.fn().mockReturnValue({
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn(),
      }),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
  }));

  vi.doMock("../../src/jobs/handlers/probe-codec.js", () => ({
    handleProbeCodec: vi.fn(),
    PROBE_CODEC_RETRY_LIMIT: 2,
  }));

  vi.doMock("../../src/jobs/handlers/transcode.js", () => ({
    handleTranscode: vi.fn(),
  }));

  vi.doMock("../../src/jobs/handlers/extract-thumbnail.js", () => ({
    handleExtractThumbnail: vi.fn(),
  }));

  vi.doMock("../../src/jobs/handlers/playout-ingest.js", () => ({
    handlePlayoutIngest: vi.fn(),
    PLAYOUT_INGEST_RETRY_LIMIT: 1,
  }));

  vi.doMock("../../src/jobs/handlers/playout-queue-cleanup.js", () => ({
    handlePlayoutQueueCleanup: vi.fn(),
  }));

  const mockBandsintownRefresh = vi.fn().mockResolvedValue({
    skipped: false, selected: 0, synced: 0, bypassed: 0, failed: 0,
  });
  vi.doMock("../../src/jobs/handlers/bandsintown-sync.js", () => ({
    handleBandsintownRefresh: mockBandsintownRefresh,
  }));

  vi.doMock("../../src/jobs/handlers/privacy-maintenance.js", () => ({
    handlePrivacyMaintenance: mockPrivacyMaintenance,
  }));

  vi.doMock("../../src/jobs/handlers/photo-treatment.js", () => ({
    handlePhotoSegment: vi.fn(),
    handlePhotoTreat: vi.fn(),
    handlePhotoDeadLetter: vi.fn(),
  }));

  vi.doMock("../../src/services/photo-treatment.js", () => ({
    photoQueueOptions: () => ({
      expireInSeconds: 300,
      heartbeatSeconds: 30,
      retryLimit: 2,
      retryDelay: 15,
      retryBackoff: true,
      deadLetter: JOB_QUEUES.PHOTO_DEAD_LETTER,
    }),
  }));

  vi.doMock("../../src/services/photo-treatment-bridge.js", () => ({
    probePhotoWorker: vi.fn(),
  }));

  vi.doMock("../../src/routes/playout-channels.init.js", () => ({
    orchestrator: {
      initialize: mockInitialize,
    },
  }));

  vi.doMock("../../src/services/editorial-config.js", () => ({
    ensureBroadcastEditorialConfig: mockEnsureBroadcastConfig,
  }));

  return {
    module: await import("../../src/jobs/register-workers.js"),
    mockBandsintownRefresh,
    mockPrivacyMaintenance,
  };
};

// ── Tests ──

describe("register-workers", () => {
  afterEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  describe("registerWorkers", () => {
    it("creates all required queues", async () => {
      const { module: { registerWorkers } } = await setupRegisterWorkers();

      await registerWorkers(mockBoss as never);

      const createdQueues = mockCreateQueue.mock.calls.map(
        (call: unknown[]) => call[0],
      );
      expect(createdQueues).toContain(JOB_QUEUES.PROBE_CODEC);
      expect(createdQueues).toContain(JOB_QUEUES.TRANSCODE);
      expect(createdQueues).toContain(JOB_QUEUES.EXTRACT_THUMBNAIL);
      expect(createdQueues).toContain(JOB_QUEUES.PLAYOUT_INGEST);
    });

    it("creates the photo dead-letter queue first and refreshes both stage timings", async () => {
      const { module: { registerWorkers } } = await setupRegisterWorkers();
      await registerWorkers(mockBoss as never);
      expect(mockCreateQueue.mock.calls[0]?.[0]).toBe(JOB_QUEUES.PHOTO_DEAD_LETTER);
      expect(mockUpdateQueue.mock.calls.map((call: unknown[]) => call[0])).toEqual([
        JOB_QUEUES.PHOTO_SEGMENT,
        JOB_QUEUES.PHOTO_TREAT,
      ]);
      expect(mockUpdateQueue.mock.calls[0]?.[1]).toMatchObject({
        expireInSeconds: 300,
        heartbeatSeconds: 30,
        retryLimit: 2,
        deadLetter: JOB_QUEUES.PHOTO_DEAD_LETTER,
      });
    });

    it("uses the handlers' shared malware-scan retry limits", async () => {
      const { module: { registerWorkers } } = await setupRegisterWorkers();

      await registerWorkers(mockBoss as never);

      expect(mockCreateQueue).toHaveBeenCalledWith(
        JOB_QUEUES.PROBE_CODEC,
        expect.objectContaining({ retryLimit: 2, expireInSeconds: 300 }),
      );
      expect(mockCreateQueue).toHaveBeenCalledWith(
        JOB_QUEUES.PLAYOUT_INGEST,
        expect.objectContaining({ retryLimit: 1 }),
      );
    });

    it("registers workers for PROBE_CODEC, TRANSCODE, EXTRACT_THUMBNAIL, and PLAYOUT_INGEST", async () => {
      const { module: { registerWorkers } } = await setupRegisterWorkers();

      await registerWorkers(mockBoss as never);

      const registeredQueues = mockWork.mock.calls.map(
        (call: unknown[]) => call[0],
      );
      expect(registeredQueues).toContain(JOB_QUEUES.PROBE_CODEC);
      expect(registeredQueues).toContain(JOB_QUEUES.TRANSCODE);
      expect(registeredQueues).toContain(JOB_QUEUES.EXTRACT_THUMBNAIL);
      expect(registeredQueues).toContain(JOB_QUEUES.PLAYOUT_INGEST);
    });

    it("sets localConcurrency from config for media queues", async () => {
      const { module: { registerWorkers } } = await setupRegisterWorkers();

      await registerWorkers(mockBoss as never);

      const probeCall = mockWork.mock.calls.find(
        (call: unknown[]) => call[0] === JOB_QUEUES.PROBE_CODEC,
      );
      expect(probeCall).toBeDefined();
      expect((probeCall as unknown[])[1]).toEqual({
        localConcurrency: 2,
        includeMetadata: true,
      });
    });

    it("sets localConcurrency to 1 for PLAYOUT_INGEST queue", async () => {
      const { module } = await setupRegisterWorkers();

      await module.registerWorkers(mockBoss as never);

      const playoutCall = mockWork.mock.calls.find(
        (call: unknown[]) => call[0] === JOB_QUEUES.PLAYOUT_INGEST,
      );
      expect(playoutCall).toBeDefined();
      expect((playoutCall as unknown[])[1]).toEqual({
        localConcurrency: 1,
        includeMetadata: true,
      });
    });

    it("schedules expired-record cleanup and dispatches its worker", async () => {
      const { module, mockPrivacyMaintenance } = await setupRegisterWorkers();

      await module.registerWorkers(mockBoss as never);

      expect(mockCreateQueue).toHaveBeenCalledWith(JOB_QUEUES.PRIVACY_MAINTENANCE, {
        retryLimit: 2,
        expireInSeconds: 300,
        deleteAfterSeconds: 60 * 60 * 24 * 7,
      });
      expect(mockSchedule).toHaveBeenCalledWith(JOB_QUEUES.PRIVACY_MAINTENANCE, "0 4 * * *", {});
      const worker = mockWork.mock.calls.find(([queue]) => queue === JOB_QUEUES.PRIVACY_MAINTENANCE);
      expect(worker?.[1]).toEqual({ localConcurrency: 1 });
      const job = { id: "privacy-job-1" };
      await (worker?.[2] as (jobs: unknown[]) => Promise<void>)([job]);
      expect(mockPrivacyMaintenance).toHaveBeenCalledWith([job]);
    });

    it("schedules the Bandsintown show refresh every 15 minutes", async () => {
      const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
      const { module, mockBandsintownRefresh } = await setupRegisterWorkers();

      await module.registerWorkers(mockBoss as never);

      const refreshCall = setIntervalSpy.mock.calls.find(([, delay]) => delay === 15 * 60 * 1000);
      expect(refreshCall).toBeDefined();
      expect(mockBandsintownRefresh).not.toHaveBeenCalled();

      // The registered tick runs the handler with no options; its own catch contains a failure.
      const tick = refreshCall?.[0] as () => void;
      tick();
      expect(mockBandsintownRefresh).toHaveBeenCalledWith();
      setIntervalSpy.mockRestore();
    });
  });
});
