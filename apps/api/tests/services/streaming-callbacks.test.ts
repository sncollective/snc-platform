import { afterEach, describe, expect, it, vi } from "vitest";

const mockDispatchNotification = vi.fn();
const mockGetActiveSimulcastUrls = vi.fn();
const mockLogger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

/**
 * Register the module's standing mocks, then any `overrides`, then import it fresh.
 */
const setupModule = async (overrides?: () => void) => {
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
    channels: { id: "id", role: "role", srsStreamName: "srsStreamName", isActive: "isActive" },
    streamSessions: { creatorId: "creatorId", srsClientId: "srsClientId", endedAt: "endedAt" },
  }));
  vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: mockLogger }));
  vi.doMock("../../src/services/notification-dispatch.js", () => ({
    dispatchNotification: mockDispatchNotification,
  }));
  vi.doMock("../../src/services/simulcast.js", () => ({
    getActiveSimulcastUrls: mockGetActiveSimulcastUrls.mockResolvedValue([]),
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
  overrides?.();

  return await import("../../src/services/streaming-callbacks.js");
};

/** Return no creator session, then the requested active channel role. */
const mockForwardChannelRole = (role: string | null): void => {
  const select = vi.fn()
    .mockReturnValueOnce({
      from: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
    })
    .mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(role === null ? [] : [{ role }]),
      }),
    });
  vi.doMock("../../src/db/connection.js", () => ({ db: { select } }));
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("handleSrsOnForward", () => {
  const forwardBody = {
    action: "on_forward" as const,
    server_id: "srs-1",
    client_id: "client-1",
    ip: "127.0.0.1",
    vhost: "__defaultVhost__",
    app: "live",
    tcUrl: "rtmp://stream.s-nc.tv/live",
    stream: "livestream",
    param: "?key=creator-raw-key",
  };

  it("returns the full forward targets SRS needs and logs a count only", async () => {
    // on_forward is the authenticated exception to write-only keys: SRS needs the
    // complete RTMP target to publish. What it logs is ids and how many targets, never
    // a target (which carries the third-party key) or the publish key in `param`.
    const creatorTarget = "rtmp://live.twitch.tv/app/live_sk_third_party_key";
    const { handleSrsOnForward } = await setupModule(() => {
      vi.doMock("../../src/config.js", () => ({
        config: { LIQUIDSOAP_RTMP_URL: "rtmp://snc-liquidsoap:1936/live/stream" },
      }));
      vi.doMock("../../src/db/connection.js", () => ({
        db: {
          select: vi.fn().mockReturnValue({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([{ creatorId: "creator-1" }]),
            }),
          }),
        },
      }));
    });
    // The module's standing mock resolves to no destinations; this publish has one.
    mockGetActiveSimulcastUrls.mockResolvedValue([creatorTarget]);

    const result = await handleSrsOnForward(forwardBody);

    expect(mockGetActiveSimulcastUrls).toHaveBeenCalledWith("creator-1");
    expect(result).toEqual({
      status: 200,
      body: { code: 0, data: { urls: ["rtmp://snc-liquidsoap:1936/live/stream", creatorTarget] } },
    });
    expect(mockLogger.info).toHaveBeenCalledWith(
      {
        event: "on_forward_creator",
        clientId: "client-1",
        stream: "livestream",
        creatorId: "creator-1",
        urlCount: 2,
      },
      "on_forward creator branch",
    );
    const logged = JSON.stringify([mockLogger.info.mock.calls, mockLogger.warn.mock.calls]);
    expect(logged).not.toContain("rtmp://");
    expect(logged).not.toContain("live_sk_third_party_key");
    expect(logged).not.toContain("creator-raw-key");
  });

  it("returns platform destinations for the broadcast channel", async () => {
    const platformTarget = "rtmp://live.twitch.tv/app/platform-key";
    const { handleSrsOnForward } = await setupModule(() => {
      mockForwardChannelRole("broadcast");
    });
    mockGetActiveSimulcastUrls.mockResolvedValue([platformTarget]);

    const result = await handleSrsOnForward({ ...forwardBody, stream: "snc-tv" });

    expect(result).toEqual({
      status: 200,
      body: { code: 0, data: { urls: [platformTarget] } },
    });
    expect(mockGetActiveSimulcastUrls).toHaveBeenCalledWith();
    expect(mockLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "on_forward_broadcast", urlCount: 1 }),
      "on_forward broadcast branch",
    );
  });

  it.each(["playout", "live-ingest"])(
    "returns no platform destinations for an internal %s channel",
    async (role) => {
      const { handleSrsOnForward } = await setupModule(() => {
        mockForwardChannelRole(role);
      });

      const result = await handleSrsOnForward({ ...forwardBody, stream: "channel-classics" });

      expect(result).toEqual({
        status: 200,
        body: { code: 0, data: { urls: [] } },
      });
      expect(mockGetActiveSimulcastUrls).not.toHaveBeenCalled();
      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.objectContaining({ event: "on_forward_internal_no_simulcast", role }),
        "on_forward internal channel has no platform simulcast",
      );
      expect(mockLogger.warn).not.toHaveBeenCalledWith(
        expect.objectContaining({ event: "on_forward_unknown" }),
        expect.any(String),
      );
    },
  );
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
