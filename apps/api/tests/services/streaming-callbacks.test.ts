import { afterEach, describe, expect, it, vi } from "vitest";

const mockDispatchNotification = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

const setupModule = async () => {
  vi.doMock("../../src/config.js", () => ({
    config: {
      PLAYOUT_STREAM_KEY: undefined,
      BETTER_AUTH_URL: "https://example.com",
    },
  }));
  vi.doMock("../../src/db/connection.js", () => ({
    db: {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([{ displayName: "Maya", handle: "maya" }]),
        }),
      }),
    },
  }));
  vi.doMock("../../src/db/schema/creator.schema.js", () => ({
    creatorProfiles: { id: "id", displayName: "displayName", handle: "handle" },
  }));
  vi.doMock("../../src/db/schema/streaming.schema.js", () => ({
    channels: { id: "id", srsStreamName: "srsStreamName", isActive: "isActive" },
    streamSessions: { creatorId: "creatorId", srsClientId: "srsClientId", endedAt: "endedAt" },
  }));
  vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: mockLogger }));
  vi.doMock("../../src/services/notification-dispatch.js", () => ({
    dispatchNotification: mockDispatchNotification,
  }));
  vi.doMock("../../src/services/simulcast.js", () => ({
    getActiveSimulcastUrls: vi.fn().mockResolvedValue([]),
  }));
  vi.doMock("../../src/services/stream-keys.js", () => ({
    lookupCreatorByKeyHash: vi.fn().mockResolvedValue({ creatorId: "creator-1", keyId: "key-1" }),
  }));
  vi.doMock("../../src/services/stream-lifecycle.js", () => ({
    ensureLiveChannelWithChat: vi.fn().mockResolvedValue(undefined),
    extractStreamKey: vi.fn().mockReturnValue("raw-key"),
    teardownLiveChannel: vi.fn().mockResolvedValue(undefined),
  }));
  vi.doMock("../../src/services/stream-sessions.js", () => ({
    openSession: vi.fn().mockResolvedValue({ ok: true, value: { sessionId: "session-1" } }),
    closeSession: vi.fn().mockResolvedValue(undefined),
  }));

  return await import("../../src/services/streaming-callbacks.js");
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("handleSrsOnPublish", () => {
  it("contains go-live notification dispatch failures", async () => {
    const failure = new Error("notification queue unavailable");
    mockDispatchNotification.mockRejectedValue(failure);
    const { handleSrsOnPublish } = await setupModule();

    await expect(handleSrsOnPublish({
      action: "on_publish",
      client_id: "client-1",
      ip: "127.0.0.1",
      vhost: "default",
      app: "live",
      stream: "stream-1",
      param: "?key=raw-key",
    })).resolves.toEqual({ status: 200, body: { code: 0 } });

    await vi.waitFor(() => {
      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({ err: failure, creatorId: "creator-1" }),
        "Failed to dispatch go-live notification",
      );
    });
  });
});
