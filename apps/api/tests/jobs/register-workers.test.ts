import { describe, it, expect, vi, afterEach } from "vitest";

import { JOB_QUEUES } from "../../src/jobs/queue-names.js";

// ── Mock pg-boss ──

const mockCreateQueue = vi.fn().mockResolvedValue(undefined);
const mockWork = vi.fn().mockResolvedValue(undefined);
const mockSchedule = vi.fn().mockResolvedValue(undefined);

const mockBoss = {
  createQueue: mockCreateQueue,
  work: mockWork,
  schedule: mockSchedule,
};

// ── Setup ──

const mockInitialize = vi.fn().mockResolvedValue(undefined);
const mockEnsureBroadcastConfig = vi.fn().mockResolvedValue({ ok: true, value: undefined });

const setupRegisterWorkers = async () => {
  // resetAllMocks (afterEach) clears the resolved value — restore it so the boot path's
  // `if (!broadcastConfig.ok)` guard sees a Result, not undefined.
  mockEnsureBroadcastConfig.mockResolvedValue({ ok: true, value: undefined });
  vi.doMock("../../src/config.js", () => ({
    config: {
      MEDIA_FFMPEG_CONCURRENCY: 2,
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
  }));

  vi.doMock("../../src/jobs/handlers/transcode.js", () => ({
    handleTranscode: vi.fn(),
  }));

  vi.doMock("../../src/jobs/handlers/extract-thumbnail.js", () => ({
    handleExtractThumbnail: vi.fn(),
  }));

  vi.doMock("../../src/jobs/handlers/playout-ingest.js", () => ({
    handlePlayoutIngest: vi.fn(),
  }));

  vi.doMock("../../src/jobs/handlers/playout-queue-cleanup.js", () => ({
    handlePlayoutQueueCleanup: vi.fn(),
  }));

  vi.doMock("../../src/routes/playout-channels.init.js", () => ({
    orchestrator: {
      initialize: mockInitialize,
    },
  }));

  vi.doMock("../../src/services/editorial-config.js", () => ({
    ensureBroadcastEditorialConfig: mockEnsureBroadcastConfig,
  }));

  return await import("../../src/jobs/register-workers.js");
};

// ── Tests ──

describe("register-workers", () => {
  afterEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  describe("registerWorkers", () => {
    it("creates all required queues", async () => {
      const { registerWorkers } = await setupRegisterWorkers();

      await registerWorkers(mockBoss as never);

      const createdQueues = mockCreateQueue.mock.calls.map(
        (call: unknown[]) => call[0],
      );
      expect(createdQueues).toContain(JOB_QUEUES.PROBE_CODEC);
      expect(createdQueues).toContain(JOB_QUEUES.TRANSCODE);
      expect(createdQueues).toContain(JOB_QUEUES.EXTRACT_THUMBNAIL);
      expect(createdQueues).toContain(JOB_QUEUES.PLAYOUT_INGEST);
    });

    it("registers workers for PROBE_CODEC, TRANSCODE, EXTRACT_THUMBNAIL, and PLAYOUT_INGEST", async () => {
      const { registerWorkers } = await setupRegisterWorkers();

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
      const { registerWorkers } = await setupRegisterWorkers();

      await registerWorkers(mockBoss as never);

      const probeCall = mockWork.mock.calls.find(
        (call: unknown[]) => call[0] === JOB_QUEUES.PROBE_CODEC,
      );
      expect(probeCall).toBeDefined();
      expect((probeCall as unknown[])[1]).toEqual({ localConcurrency: 2 });
    });

    it("sets localConcurrency to 1 for PLAYOUT_INGEST queue", async () => {
      const { registerWorkers } = await setupRegisterWorkers();

      await registerWorkers(mockBoss as never);

      const playoutCall = mockWork.mock.calls.find(
        (call: unknown[]) => call[0] === JOB_QUEUES.PLAYOUT_INGEST,
      );
      expect(playoutCall).toBeDefined();
      expect((playoutCall as unknown[])[1]).toEqual({ localConcurrency: 1 });
    });
  });
});
