import { afterEach, describe, expect, it, vi } from "vitest";

const mockDispatchNotification = vi.fn();
const mockGetActiveSimulcastUrls = vi.fn();
const mockReconcileActiveCarriedSessions = vi.fn();
const mockEnsureLiveChannelWithChat = vi.fn();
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
    channels: {
      id: "id",
      role: "role",
      srsStreamName: "srsStreamName",
      isActive: "isActive",
      featuredLiveCreatorId: "featuredLiveCreatorId",
    },
    streamSessions: {
      id: "id",
      creatorId: "creatorId",
      srsClientId: "srsClientId",
      endedAt: "endedAt",
      carriedOnBroadcast: "carriedOnBroadcast",
    },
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
  vi.doMock("../../src/services/broadcast-carry.js", () => ({
    reconcileActiveCarriedSessions: mockReconcileActiveCarriedSessions.mockResolvedValue([]),
  }));
  vi.doMock("../../src/services/stream-lifecycle.js", () => ({
    ensureLiveChannelWithChat: mockEnsureLiveChannelWithChat.mockResolvedValue({ channelId: "channel-1" }),
    extractStreamKey: vi.fn().mockReturnValue("raw-key"),
    teardownLiveChannel: vi.fn().mockResolvedValue(undefined),
  }));
  vi.doMock("../../src/services/stream-sessions.js", () => ({
    openSession: vi.fn().mockResolvedValue({ ok: true, value: { sessionId: "session-1" } }),
    closeSession: vi.fn().mockResolvedValue(undefined),
  }));
  mockDispatchNotification.mockResolvedValue(undefined);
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

/** Mock one creator session followed by the locked broadcast and competing-carry reads. */
const mockCreatorForwardDb = (
  featuredLiveCreatorId: string | null,
  otherCarry = false,
) => {
  const txUpdateWhere = vi.fn().mockResolvedValue([]);
  const txUpdateSet = vi.fn().mockReturnValue({ where: txUpdateWhere });
  const txUpdate = vi.fn().mockReturnValue({ set: txUpdateSet });
  const txSelect = vi.fn()
    .mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            for: vi.fn().mockResolvedValue([{ featuredLiveCreatorId }]),
          }),
        }),
      }),
    })
    .mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue(otherCarry ? [{ id: "other-session" }] : []),
        }),
      }),
    });
  const db = {
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue([{ id: "session-1", creatorId: "creator-1" }]),
      }),
    }),
    transaction: vi.fn().mockImplementation(
      async (callback: (tx: { select: typeof txSelect; update: typeof txUpdate }) => Promise<void>) =>
        callback({ select: txSelect, update: txUpdate }),
    ),
  };
  vi.doMock("../../src/db/connection.js", () => ({ db }));
  return { txSelect, txUpdate, txUpdateSet };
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

  it("carries a matching featured creator and logs a count only", async () => {
    // on_forward is the authenticated exception to write-only keys: SRS needs the
    // complete RTMP target to publish. What it logs is ids and how many targets, never
    // a target (which carries the third-party key) or the publish key in `param`.
    const creatorTarget = "rtmp://live.twitch.tv/app/live_sk_third_party_key";
    let txUpdateSet: ReturnType<typeof vi.fn> | undefined;
    const { handleSrsOnForward } = await setupModule(() => {
      vi.doMock("../../src/config.js", () => ({
        config: { LIQUIDSOAP_RTMP_URL: "rtmp://snc-liquidsoap:1936/live/stream" },
      }));
      txUpdateSet = mockCreatorForwardDb("creator-1").txUpdateSet;
    });
    // The module's standing mock resolves to no destinations; this publish has one.
    mockGetActiveSimulcastUrls.mockResolvedValue([creatorTarget]);

    const result = await handleSrsOnForward(forwardBody);

    expect(mockGetActiveSimulcastUrls).toHaveBeenCalledWith("creator-1");
    expect(txUpdateSet).toHaveBeenCalledWith({ carriedOnBroadcast: true });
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
        carriedOnBroadcast: true,
        urlCount: 2,
      },
      "on_forward creator branch",
    );
    const logged = JSON.stringify([mockLogger.info.mock.calls, mockLogger.warn.mock.calls]);
    expect(logged).not.toContain("rtmp://");
    expect(logged).not.toContain("live_sk_third_party_key");
    expect(logged).not.toContain("creator-raw-key");
  });

  it.each([null, "creator-2"])(
    "returns only creator simulcasts when the featured creator is %s",
    async (featuredLiveCreatorId) => {
      const creatorTarget = "rtmp://live.twitch.tv/app/creator-only";
      let txUpdate: ReturnType<typeof vi.fn> | undefined;
      const { handleSrsOnForward } = await setupModule(() => {
        vi.doMock("../../src/config.js", () => ({
          config: { LIQUIDSOAP_RTMP_URL: "rtmp://snc-liquidsoap:1936/live/stream" },
        }));
        txUpdate = mockCreatorForwardDb(featuredLiveCreatorId).txUpdate;
      });
      mockGetActiveSimulcastUrls.mockResolvedValue([creatorTarget]);

      const result = await handleSrsOnForward(forwardBody);

      expect(result.body).toEqual({ code: 0, data: { urls: [creatorTarget] } });
      expect(mockReconcileActiveCarriedSessions).toHaveBeenCalledOnce();
      expect(txUpdate).not.toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({ carriedOnBroadcast: false, urlCount: 1 }),
        "on_forward creator branch",
      );
    },
  );

  it("blocks carry when another open carried session exists", async () => {
    const creatorTarget = "rtmp://live.twitch.tv/app/creator-only";
    let txUpdate: ReturnType<typeof vi.fn> | undefined;
    const { handleSrsOnForward } = await setupModule(() => {
      vi.doMock("../../src/config.js", () => ({
        config: { LIQUIDSOAP_RTMP_URL: "rtmp://snc-liquidsoap:1936/live/stream" },
      }));
      txUpdate = mockCreatorForwardDb("creator-1", true).txUpdate;
    });
    mockGetActiveSimulcastUrls.mockResolvedValue([creatorTarget]);

    const result = await handleSrsOnForward(forwardBody);

    expect(result.body).toEqual({ code: 0, data: { urls: [creatorTarget] } });
    expect(txUpdate).not.toHaveBeenCalled();
    expect(mockLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({ carriedOnBroadcast: false }),
      "on_forward creator branch",
    );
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
  it("links go-live notifications to the activated creator channel", async () => {
    const { handleSrsOnPublish } = await setupModule();

    await handleSrsOnPublish({
      action: "on_publish",
      client_id: "client-1",
      ip: "127.0.0.1",
      vhost: "default",
      app: "live",
      stream: "creator-creator-1",
      param: "?key=raw-key",
    });

    await vi.waitFor(() => {
      expect(mockDispatchNotification).toHaveBeenCalledWith(expect.objectContaining({
        payload: expect.objectContaining({
          liveUrl: "https://example.com/live?channel=channel-1",
        }),
      }));
    });
  });

  it("contains go-live notification dispatch failures", async () => {
    const failure = new Error("notification queue unavailable");
    const { handleSrsOnPublish } = await setupModule();
    mockDispatchNotification.mockRejectedValue(failure);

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
