import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Hono } from "hono";

import { setupRouteTest } from "../helpers/route-test-factory.js";
import {
  TEST_CONFIG,
  makeTestConfig,
} from "../helpers/test-constants.js";

// ── Mock Services ──

const mockGetChannelList = vi.fn();

// ── Mock DB (for active channel-role lookup) ──
// Default: no channels found (all streams treated as creator streams).
// Tests queue session and channel-role results through mockDbSelectWhere.
const mockDbSelectWhere = vi.fn();
const mockTxSelectWhere = vi.fn();
const mockTxUpdateSet = vi.fn();
const mockReconcileActiveCarriedSessions = vi.fn();
const mockLookupCreatorByKeyHash = vi.fn();
const mockOpenSession = vi.fn();
const mockCloseSession = vi.fn();
const mockListStreamKeys = vi.fn();
const mockCreateStreamKey = vi.fn();
const mockRevokeStreamKey = vi.fn();
const mockActivateLiveChannel = vi.fn();
const mockDeactivateLiveChannel = vi.fn();
const mockEnsureChannelRoom = vi.fn();
const mockCloseChannelRoom = vi.fn();
const mockBroadcastToRoom = vi.fn();
const mockGetActiveSimulcastUrls = vi.fn();
const mockListCreatorSimulcastDestinations = vi.fn();
const mockCreateCreatorSimulcastDestination = vi.fn();
const mockUpdateCreatorSimulcastDestination = vi.fn();
const mockDeleteCreatorSimulcastDestination = vi.fn();

// ── Fixtures ──

const makeChannel = (overrides?: Partial<{
  id: string;
  name: string;
  ownership: "platform" | "creator";
  role: "playout" | "broadcast" | "live-ingest";
  thumbnailUrl: string | null;
  hlsUrl: string | null;
  viewerCount: number;
  creator: null;
  startedAt: string | null;
  nowPlaying: null;
  defaultPlayoutChannelId: string | null;
  isCoreProtected: boolean;
}>) => ({
  id: "channel-1",
  name: "S/NC Radio",
  ownership: "platform" as const,
  role: "playout" as const,
  thumbnailUrl: null,
  hlsUrl: "http://srs.test:8080/live/channel-main.m3u8",
  viewerCount: 0,
  creator: null,
  startedAt: null,
  nowPlaying: null,
  defaultPlayoutChannelId: null,
  isCoreProtected: false,
  ...overrides,
});

const ctx = setupRouteTest({
  mockAuth: true,
  mockRole: false,
  mocks: () => {
    vi.doMock("../../src/services/srs.js", () => ({
      getChannelList: mockGetChannelList,
    }));
    vi.doMock("../../src/services/stream-keys.js", () => ({
      lookupCreatorByKeyHash: mockLookupCreatorByKeyHash,
      listStreamKeys: mockListStreamKeys,
      createStreamKey: mockCreateStreamKey,
      revokeStreamKey: mockRevokeStreamKey,
    }));
    vi.doMock("../../src/services/stream-sessions.js", () => ({
      openSession: mockOpenSession,
      closeSession: mockCloseSession,
    }));
    vi.doMock("../../src/services/channels.js", () => ({
      activateLiveChannel: mockActivateLiveChannel,
      deactivateLiveChannel: mockDeactivateLiveChannel,
    }));
    vi.doMock("../../src/services/chat.js", () => ({
      ensureChannelRoom: mockEnsureChannelRoom,
      closeChannelRoom: mockCloseChannelRoom,
    }));
    vi.doMock("../../src/services/chat-rooms.js", () => ({
      broadcastToRoom: mockBroadcastToRoom,
    }));
    vi.doMock("../../src/services/broadcast-carry.js", () => ({
      reconcileActiveCarriedSessions: mockReconcileActiveCarriedSessions,
    }));
    vi.doMock("../../src/services/simulcast.js", () => ({
      getActiveSimulcastUrls: mockGetActiveSimulcastUrls,
      listCreatorSimulcastDestinations: mockListCreatorSimulcastDestinations,
      createCreatorSimulcastDestination: mockCreateCreatorSimulcastDestination,
      updateCreatorSimulcastDestination: mockUpdateCreatorSimulcastDestination,
      deleteCreatorSimulcastDestination: mockDeleteCreatorSimulcastDestination,
    }));
    vi.doMock("../../src/db/connection.js", () => {
      const makeWhere = (): Promise<unknown[]> & { orderBy: () => { limit: () => Promise<unknown[]> } } => {
        // Use mockDbSelectWhere to control session and active channel-role lookups.
        const resolved = mockDbSelectWhere();
        const p = Promise.resolve(resolved ?? []) as Promise<unknown[]> & { orderBy: () => { limit: () => Promise<unknown[]> } };
        p.orderBy = vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([]),
        });
        return p;
      };
      const makeTxWhere = () => {
        const rows = mockTxSelectWhere() ?? [];
        const chain = Promise.resolve(rows) as Promise<unknown[]> & {
          limit: () => typeof chain;
          for: () => Promise<unknown[]>;
        };
        chain.limit = vi.fn(() => chain);
        chain.for = vi.fn(() => Promise.resolve(rows));
        return chain;
      };
      const tx = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({ where: vi.fn().mockImplementation(makeTxWhere) }),
        }),
        update: vi.fn().mockReturnValue({
          set: mockTxUpdateSet.mockImplementation(() => ({
            where: vi.fn().mockResolvedValue([]),
          })),
        }),
      };
      return {
        db: {
          select: vi.fn().mockReturnValue({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockImplementation(makeWhere),
            }),
          }),
          transaction: vi.fn().mockImplementation(
            async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
          ),
        },
        sql: vi.fn(),
      };
    });
    vi.doMock("../../src/db/schema/streaming.schema.js", () => ({
      streamSessions: {
        srsClientId: "srsClientId",
        endedAt: "endedAt",
        id: "id",
        creatorId: "creatorId",
        carriedOnBroadcast: "carriedOnBroadcast",
      },
      channels: {
        id: "id",
        role: "role",
        srsStreamName: "srs_stream_name",
        isActive: "is_active",
        featuredLiveCreatorId: "featuredLiveCreatorId",
      },
      simulcastDestinations: { isActive: "isActive", rtmpUrl: "rtmpUrl", streamKey: "streamKey", creatorId: "creatorId" },
    }));
    vi.doMock("../../src/db/schema/creator.schema.js", () => ({
      creatorProfiles: { id: "id", displayName: "displayName" },
    }));
  },
  mountRoute: async (app) => {
    const { streamingRoutes } = await import(
      "../../src/routes/streaming.routes.js"
    );
    app.route("/api/streaming", streamingRoutes);
  },
  beforeEach: () => {
    mockGetChannelList.mockResolvedValue({
      ok: true,
      value: {
        channels: [makeChannel()],
        defaultChannelId: "channel-1",
      },
    });
    mockOpenSession.mockResolvedValue({ ok: true, value: { sessionId: "session-1" } });
    mockCloseSession.mockResolvedValue({ ok: true, value: undefined });
    mockLookupCreatorByKeyHash.mockResolvedValue(null);
    mockActivateLiveChannel.mockResolvedValue({ ok: true, value: { channelId: "channel-1" } });
    mockDeactivateLiveChannel.mockResolvedValue({ ok: true, value: null });
    mockEnsureChannelRoom.mockResolvedValue({ id: "room-1", type: "channel", channelId: "channel-1", name: "Test", createdAt: "2026-03-01T00:00:00.000Z", closedAt: null });
    mockCloseChannelRoom.mockResolvedValue(undefined);
    mockBroadcastToRoom.mockReturnValue(undefined);
    mockGetActiveSimulcastUrls.mockResolvedValue([]);
    mockReconcileActiveCarriedSessions.mockResolvedValue([]);
    mockTxSelectWhere.mockReturnValue([{ featuredLiveCreatorId: null }]);
    mockListCreatorSimulcastDestinations.mockResolvedValue({ ok: true, value: [] });
    mockCreateCreatorSimulcastDestination.mockResolvedValue({ ok: true, value: { id: "dest-1", platform: "twitch", label: "My Twitch", rtmpUrl: "rtmp://live.twitch.tv/app", streamKeyPrefix: "sk_test1", isActive: true, creatorId: "creator-1", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" } });
    mockUpdateCreatorSimulcastDestination.mockResolvedValue({ ok: true, value: { id: "dest-1", platform: "twitch", label: "My Twitch", rtmpUrl: "rtmp://live.twitch.tv/app", streamKeyPrefix: "sk_test1", isActive: true, creatorId: "creator-1", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" } });
    mockDeleteCreatorSimulcastDestination.mockResolvedValue({ ok: true, value: undefined });
    // Default: no channel found (stream is a creator stream, not playout)
    mockDbSelectWhere.mockReturnValue([]);
  },
});

describe("streaming routes", () => {
  describe("GET /api/streaming/status", () => {
    it("returns channel list", async () => {
      const res = await ctx.app.request("/api/streaming/status");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.channels).toHaveLength(1);
      expect(body.channels[0]?.id).toBe("channel-1");
      expect(body.channels[0]?.name).toBe("S/NC Radio");
      expect(body.defaultChannelId).toBe("channel-1");
    });

    it("returns empty channels list when no active channels", async () => {
      mockGetChannelList.mockResolvedValue({
        ok: true,
        value: {
          channels: [],
          defaultChannelId: null,
        },
      });

      const res = await ctx.app.request("/api/streaming/status");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.channels).toStrictEqual([]);
      expect(body.defaultChannelId).toBeNull();
    });

    it("does not require authentication", async () => {
      const res = await ctx.app.request("/api/streaming/status");
      expect(res.status).toBe(200);
    });

    it("returns 503 when SRS not configured", async () => {
      const { AppError } = await import("@snc/shared");
      mockGetChannelList.mockResolvedValue({
        ok: false,
        error: new AppError(
          "STREAMING_NOT_CONFIGURED",
          "SRS streaming is not configured",
          503,
        ),
      });

      const res = await ctx.app.request("/api/streaming/status");

      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.error.code).toBe("STREAMING_NOT_CONFIGURED");
    });

    it("returns 502 on SRS upstream error", async () => {
      const { AppError } = await import("@snc/shared");
      mockGetChannelList.mockResolvedValue({
        ok: false,
        error: new AppError(
          "SRS_ERROR",
          "SRS API returned 500",
          502,
        ),
      });

      const res = await ctx.app.request("/api/streaming/status");

      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body.error.code).toBe("SRS_ERROR");
    });

    it("includes creator info in channel response for live channels", async () => {
      const liveChannel = makeChannel({
        id: "channel-2",
        name: "Live: Maya",
        ownership: "creator",
        role: "live-ingest",
        creator: {
          id: "creator-1",
          displayName: "Maya",
          handle: "maya",
          avatarUrl: null,
        } as never,
        viewerCount: 42,
      });
      mockGetChannelList.mockResolvedValue({
        ok: true,
        value: {
          channels: [liveChannel],
          defaultChannelId: "channel-2",
        },
      });

      const res = await ctx.app.request("/api/streaming/status");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.channels[0]?.creator?.displayName).toBe("Maya");
      expect(body.channels[0]?.viewerCount).toBe(42);
    });

    it("exposes defaultPlayoutChannelId on broadcast channels and isCoreProtected on fallback playout channels", async () => {
      mockGetChannelList.mockResolvedValue({
        ok: true,
        value: {
          channels: [
            makeChannel({
              id: "broadcast-1",
              name: "S/NC TV",
              role: "broadcast",
              defaultPlayoutChannelId: "playout-core",
              isCoreProtected: false,
            }),
            makeChannel({
              id: "playout-core",
              name: "S/NC Classics",
              role: "playout",
              defaultPlayoutChannelId: null,
              isCoreProtected: true,
            }),
          ],
          defaultChannelId: "broadcast-1",
        },
      });

      const res = await ctx.app.request("/api/streaming/status");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.channels[0]).toMatchObject({
        id: "broadcast-1",
        defaultPlayoutChannelId: "playout-core",
        isCoreProtected: false,
      });
      expect(body.channels[1]).toMatchObject({
        id: "playout-core",
        defaultPlayoutChannelId: null,
        isCoreProtected: true,
      });
    });
  });

  describe("POST /api/streaming/callbacks/on-publish (playout key)", () => {
    const playoutBody = {
      action: "on_publish" as const,
      client_id: "liquidsoap-123",
      ip: "127.0.0.1",
      vhost: "__defaultVhost__",
      app: "live",
      stream: "channel-main",
      param: "?key=pk_test_playout_key",
    };

    it("allows publish with valid playout key", async () => {
      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-publish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(playoutBody),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toStrictEqual({ code: 0 });
    });

    it("rejects publish with wrong playout key", async () => {
      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-publish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...playoutBody, param: "?key=wrong" }),
        },
      );

      // Wrong key goes to per-creator lookup which returns null → 403
      expect(res.status).toBe(403);
    });

    it("rejects publish with missing key", async () => {
      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-publish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...playoutBody, param: "" }),
        },
      );

      expect(res.status).toBe(403);
    });

    it("returns 400 on invalid body", async () => {
      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-publish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "wrong" }),
        },
      );

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/streaming/callbacks/on-publish (per-creator keys)", () => {
    let perCreatorApp: Hono;

    beforeEach(async () => {
      vi.resetModules();

      vi.doMock("../../src/config.js", () => ({
        config: makeTestConfig(),
        parseOrigins: (raw: string) =>
          raw
            .split(",")
            .map((o: string) => o.trim())
            .filter(Boolean),
      }));

      vi.doMock("../../src/services/srs.js", () => ({
        getChannelList: mockGetChannelList,
      }));
      vi.doMock("../../src/services/stream-keys.js", () => ({
        lookupCreatorByKeyHash: mockLookupCreatorByKeyHash,
        listStreamKeys: mockListStreamKeys,
        createStreamKey: mockCreateStreamKey,
        revokeStreamKey: mockRevokeStreamKey,
      }));
      vi.doMock("../../src/services/stream-sessions.js", () => ({
        openSession: mockOpenSession,
        closeSession: mockCloseSession,
      }));
      vi.doMock("../../src/services/channels.js", () => ({
        activateLiveChannel: mockActivateLiveChannel,
        deactivateLiveChannel: mockDeactivateLiveChannel,
      }));
      vi.doMock("../../src/services/chat.js", () => ({
        ensureChannelRoom: mockEnsureChannelRoom,
        closeChannelRoom: mockCloseChannelRoom,
      }));
      vi.doMock("../../src/services/chat-rooms.js", () => ({
        broadcastToRoom: mockBroadcastToRoom,
      }));
      vi.doMock("../../src/db/connection.js", () => ({
        db: {
          select: vi.fn().mockReturnValue({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([]),
            }),
          }),
        },
        sql: vi.fn(),
      }));
      vi.doMock("../../src/db/schema/streaming.schema.js", () => ({
        streamSessions: { srsClientId: "srsClientId", endedAt: "endedAt", id: "id" },
        channels: {},
      }));
      vi.doMock("../../src/db/schema/creator.schema.js", () => ({
        creatorProfiles: { id: "id", displayName: "displayName" },
      }));
      vi.doMock("../../src/middleware/require-auth.js", () => ({
        requireAuth: async (_c: unknown, next: () => Promise<void>) => next(),
      }));

      const { errorHandler } = await import(
        "../../src/middleware/error-handler.js"
      );
      const { corsMiddleware } = await import(
        "../../src/middleware/cors.js"
      );
      const { streamingRoutes } = await import(
        "../../src/routes/streaming.routes.js"
      );

      perCreatorApp = new Hono();
      perCreatorApp.use("*", corsMiddleware);
      perCreatorApp.onError(errorHandler);
      perCreatorApp.route("/api/streaming", streamingRoutes);
    });

    afterEach(() => {
      vi.resetModules();
    });

    const baseBody = {
      action: "on_publish" as const,
      client_id: "abc123",
      ip: "127.0.0.1",
      vhost: "__defaultVhost__",
      app: "live",
      stream: "livestream",
    };

    it("allows publish with valid per-creator key", async () => {
      mockLookupCreatorByKeyHash.mockResolvedValue({
        creatorId: "creator-1",
        keyId: "key-1",
      });
      mockOpenSession.mockResolvedValue({ ok: true, value: { sessionId: "session-1" } });
      mockActivateLiveChannel.mockResolvedValue({ ok: true, value: { channelId: "channel-1" } });

      const res = await perCreatorApp.request(
        "/api/streaming/callbacks/on-publish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...baseBody, param: "?key=sk_validkey123" }),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toStrictEqual({ code: 0 });
      expect(mockOpenSession).toHaveBeenCalledTimes(1);
      expect(mockOpenSession).toHaveBeenCalledWith(
        expect.objectContaining({
          callbackPayload: {
            action: "on_publish",
            client_id: "abc123",
            ip: "127.0.0.1",
            vhost: "__defaultVhost__",
            app: "live",
            stream: "livestream",
          },
        }),
      );
    });

    it("rejects publish with unknown key (hash not found)", async () => {
      mockLookupCreatorByKeyHash.mockResolvedValue(null);

      const res = await perCreatorApp.request(
        "/api/streaming/callbacks/on-publish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...baseBody, param: "?key=sk_unknownkey" }),
        },
      );

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body).toStrictEqual({ code: 1 });
    });

    it("rejects publish with no key", async () => {
      const res = await perCreatorApp.request(
        "/api/streaming/callbacks/on-publish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...baseBody, param: "" }),
        },
      );

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body).toStrictEqual({ code: 1 });
    });

    it("rejects publish when no stream key is provided", async () => {
      // Per-creator mode: no key in RTMP params → 403
      const res = await perCreatorApp.request(
        "/api/streaming/callbacks/on-publish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...baseBody, param: "" }),
        },
      );

      // Per-creator mode: no key = 403
      expect(res.status).toBe(403);
    });
  });

  describe("POST /api/streaming/callbacks/on-unpublish", () => {
    const validBody = {
      action: "on_unpublish" as const,
      client_id: "abc123",
      ip: "127.0.0.1",
      vhost: "__defaultVhost__",
      app: "live",
      stream: "livestream",
      param: "",
    };

    it("closes session on valid unpublish", async () => {
      mockCloseSession.mockResolvedValue({ ok: true, value: undefined });

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-unpublish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(validBody),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toStrictEqual({ code: 0 });
      expect(mockCloseSession).toHaveBeenCalledWith(
        expect.objectContaining({
          srsClientId: "abc123",
          callbackPayload: {
            action: "on_unpublish",
            client_id: "abc123",
            ip: "127.0.0.1",
            vhost: "__defaultVhost__",
            app: "live",
            stream: "livestream",
          },
        }),
      );
    });

    it("returns 200 even without matching session", async () => {
      mockCloseSession.mockResolvedValue({ ok: true, value: undefined });

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-unpublish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...validBody, client_id: "unknown-client" }),
        },
      );

      expect(res.status).toBe(200);
    });

    it("returns 400 on invalid body", async () => {
      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-unpublish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "wrong_action" }),
        },
      );

      expect(res.status).toBe(400);
    });

    it("deactivates channel (room survives) and notifies viewers when channel found", async () => {
      mockCloseSession.mockResolvedValue({ ok: true, value: undefined });
      mockDeactivateLiveChannel.mockResolvedValue({
        ok: true,
        value: { channelId: "channel-1" },
      });

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-unpublish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(validBody),
        },
      );

      expect(res.status).toBe(200);
      // Chat room is NOT closed — the persistent channel room survives across sessions.
      expect(mockCloseChannelRoom).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/streaming/callbacks/on-forward", () => {
    const makeForwardBody = (stream: string) => ({
      action: "on_forward" as const,
      server_id: "srs-1",
      client_id: "client-123",
      ip: "127.0.0.1",
      vhost: "__defaultVhost__",
      app: "live",
      tcUrl: "rtmp://localhost/live",
      stream,
      param: "",
    });

    it("returns active platform simulcast URLs for the broadcast stream", async () => {
      // Liquidsoap publishes with no session row; the channel role selects forwarding.
      mockDbSelectWhere
        .mockReturnValueOnce([]) // session lookup: no session
        .mockReturnValueOnce([{ role: "broadcast" }]);
      mockGetActiveSimulcastUrls.mockResolvedValue([
        "rtmp://live.twitch.tv/app/live_sk_test",
      ]);

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-forward",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(makeForwardBody("snc-tv")),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.code).toBe(0);
      expect(body.data.urls).toStrictEqual(["rtmp://live.twitch.tv/app/live_sk_test"]);
    });

    it("logs the forward branch with a count only, never a URL or key", async () => {
      // Same registry as the mounted routes: after the per-test module reset, the
      // service logs through this instance.
      const { rootLogger } = await import("../../src/logging/logger.js");
      const info = vi.spyOn(rootLogger, "info");
      mockDbSelectWhere
        .mockReturnValueOnce([])
        .mockReturnValueOnce([{ role: "broadcast" }]);
      mockGetActiveSimulcastUrls.mockResolvedValue([
        "rtmp://live.twitch.tv/app/live_sk_test",
      ]);

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-forward",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(makeForwardBody("snc-tv")),
        },
      );

      expect(res.status).toBe(200);
      expect(info).toHaveBeenCalledWith(
        { event: "on_forward_broadcast", clientId: "client-123", stream: "snc-tv", urlCount: 1 },
        "on_forward broadcast branch",
      );
      const logged = JSON.stringify(info.mock.calls);
      expect(logged).not.toContain("rtmp://");
      expect(logged).not.toContain("live_sk_test");
    });

    it("returns empty array for snc-tv when no active destinations", async () => {
      mockDbSelectWhere
        .mockReturnValueOnce([])
        .mockReturnValueOnce([{ role: "broadcast" }]);
      mockGetActiveSimulcastUrls.mockResolvedValue([]);

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-forward",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(makeForwardBody("snc-tv")),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.code).toBe(0);
      expect(body.data.urls).toStrictEqual([]);
    });

    it("returns no platform simulcast URLs for a background playout stream", async () => {
      const { rootLogger } = await import("../../src/logging/logger.js");
      const debug = vi.spyOn(rootLogger, "debug");
      const warn = vi.spyOn(rootLogger, "warn");
      mockDbSelectWhere
        .mockReturnValueOnce([])
        .mockReturnValueOnce([{ role: "playout" }]);
      mockGetActiveSimulcastUrls.mockResolvedValue([
        "rtmp://a.rtmp.youtube.com/live2/yt_sk_test",
      ]);

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-forward",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(makeForwardBody("channel-classics")),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ code: 0, data: { urls: [] } });
      expect(mockGetActiveSimulcastUrls).not.toHaveBeenCalled();
      expect(debug).toHaveBeenCalledWith(
        expect.objectContaining({ event: "on_forward_internal_no_simulcast", role: "playout" }),
        "on_forward internal channel has no platform simulcast",
      );
      expect(warn).not.toHaveBeenCalledWith(
        expect.objectContaining({ event: "on_forward_unknown" }),
        expect.any(String),
      );
    });

    it("returns only creator simulcast URLs by default when a session matches", async () => {
      // Session lookup finds creator — early return, channel role is never consulted.
      mockDbSelectWhere.mockReturnValueOnce([{ id: "session-1", creatorId: "creator-1" }]);
      mockGetActiveSimulcastUrls.mockResolvedValue([
        "rtmp://live.twitch.tv/app/sk_creator",
      ]);

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-forward",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(makeForwardBody("creator-stream")),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.code).toBe(0);
      expect(body.data.urls).toEqual(["rtmp://live.twitch.tv/app/sk_creator"]);
      expect(mockGetActiveSimulcastUrls).toHaveBeenCalledWith("creator-1");
      expect(mockTxUpdateSet).not.toHaveBeenCalled();
    });

    it("adds Liquidsoap and stamps carry for the selected creator", async () => {
      mockDbSelectWhere.mockReturnValueOnce([{ id: "session-1", creatorId: "creator-1" }]);
      mockTxSelectWhere
        .mockReturnValueOnce([{ featuredLiveCreatorId: "creator-1" }])
        .mockReturnValueOnce([]);
      mockGetActiveSimulcastUrls.mockResolvedValue(["rtmp://live.twitch.tv/app/sk_creator"]);

      const res = await ctx.app.request("/api/streaming/callbacks/on-forward", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makeForwardBody("creator-creator-1")),
      });

      const body = await res.json();
      expect(body.data.urls).toEqual([
        "rtmp://snc-liquidsoap:1936/live/stream",
        "rtmp://live.twitch.tv/app/sk_creator",
      ]);
      expect(mockTxUpdateSet).toHaveBeenCalledWith({ carriedOnBroadcast: true });
    });

    it("session-first classifier ignores colliding playout channel name for creator publish", async () => {
      // Regression: ensureLiveChannelWithChat auto-creates a channels row per creator go-live.
      // A colliding active channel row must not override the creator session.
      mockDbSelectWhere.mockReturnValueOnce([{ id: "session-1", creatorId: "creator-1" }]);
      mockGetActiveSimulcastUrls.mockResolvedValue([
        "rtmp://live.twitch.tv/app/sk_creator",
      ]);

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-forward",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // Stream name matches the auto-created live-takeover channel row.
          body: JSON.stringify(makeForwardBody("livestream")),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.urls).not.toContain("rtmp://snc-liquidsoap:1936/live/stream");
      expect(body.data.urls).toContain("rtmp://live.twitch.tv/app/sk_creator");
      // Creator branch queries creator destinations, not platform-level destinations.
      expect(mockGetActiveSimulcastUrls).toHaveBeenCalledWith("creator-1");
    });

    it("returns empty urls when no session and not a playout stream", async () => {
      // Unknown publish — no session row and no channels row match.
      mockDbSelectWhere.mockReturnValueOnce([]).mockReturnValueOnce([]);

      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-forward",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(makeForwardBody("unknown-stream")),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.urls).toStrictEqual([]);
    });

    it("returns 400 on invalid body", async () => {
      const res = await ctx.app.request(
        "/api/streaming/callbacks/on-forward",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "wrong" }),
        },
      );

      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/streaming/keys/:creatorId", () => {
    it("requires auth", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/streaming/keys/creator-1");
      expect(res.status).toBe(401);
    });

    it("returns keys for owner", async () => {
      mockListStreamKeys.mockResolvedValue({
        ok: true,
        value: [
          {
            id: "key-1",
            name: "My Key",
            keyPrefix: "sk_a1b2c3d4e",
            createdAt: "2026-03-01T00:00:00.000Z",
            revokedAt: null,
          },
        ],
      });

      const res = await ctx.app.request("/api/streaming/keys/creator-1");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.keys).toHaveLength(1);
      expect(body.keys[0]?.name).toBe("My Key");
    });
  });

  describe("POST /api/streaming/keys/:creatorId", () => {
    it("requires auth", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/streaming/keys/creator-1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Key" }),
      });
      expect(res.status).toBe(401);
    });

    it("returns raw key on creation", async () => {
      mockCreateStreamKey.mockResolvedValue({
        ok: true,
        value: {
          id: "key-1",
          name: "Test Key",
          keyPrefix: "sk_a1b2c3d4e",
          createdAt: "2026-03-01T00:00:00.000Z",
          revokedAt: null,
          rawKey: "sk_a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6",
        },
      });

      const res = await ctx.app.request("/api/streaming/keys/creator-1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Key" }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.rawKey).toBeDefined();
      expect(body.rawKey).toMatch(/^sk_/);
    });
  });

  describe("DELETE /api/streaming/keys/:creatorId/:keyId", () => {
    it("requires auth", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request(
        "/api/streaming/keys/creator-1/key-1",
        { method: "DELETE" },
      );
      expect(res.status).toBe(401);
    });

    it("returns updated key with revokedAt set", async () => {
      mockRevokeStreamKey.mockResolvedValue({
        ok: true,
        value: {
          id: "key-1",
          name: "My Key",
          keyPrefix: "sk_a1b2c3d4e",
          createdAt: "2026-03-01T00:00:00.000Z",
          revokedAt: "2026-03-26T10:00:00.000Z",
        },
      });

      const res = await ctx.app.request(
        "/api/streaming/keys/creator-1/key-1",
        { method: "DELETE" },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.revokedAt).not.toBeNull();
    });
  });

  describe("SRS callback authentication", () => {
    const TEST_CALLBACK_SECRET = "test-srs-callback-secret-that-is-at-least-32-chars-long";
    let authApp: Hono;

    beforeEach(async () => {
      vi.resetModules();

      vi.doMock("../../src/config.js", () => ({
        config: makeTestConfig({ SRS_CALLBACK_SECRET: TEST_CALLBACK_SECRET }),
        parseOrigins: (raw: string) =>
          raw
            .split(",")
            .map((o: string) => o.trim())
            .filter(Boolean),
      }));

      vi.doMock("../../src/services/srs.js", () => ({
        getChannelList: mockGetChannelList,
      }));
      vi.doMock("../../src/services/stream-keys.js", () => ({
        lookupCreatorByKeyHash: mockLookupCreatorByKeyHash,
        listStreamKeys: mockListStreamKeys,
        createStreamKey: mockCreateStreamKey,
        revokeStreamKey: mockRevokeStreamKey,
      }));
      vi.doMock("../../src/services/stream-sessions.js", () => ({
        openSession: mockOpenSession,
        closeSession: mockCloseSession,
      }));
      vi.doMock("../../src/services/channels.js", () => ({
        activateLiveChannel: mockActivateLiveChannel,
        deactivateLiveChannel: mockDeactivateLiveChannel,
      }));
      vi.doMock("../../src/services/chat.js", () => ({
        ensureChannelRoom: mockEnsureChannelRoom,
        closeChannelRoom: mockCloseChannelRoom,
      }));
      vi.doMock("../../src/services/chat-rooms.js", () => ({
        broadcastToRoom: mockBroadcastToRoom,
      }));
      vi.doMock("../../src/services/simulcast.js", () => ({
        getActiveSimulcastUrls: mockGetActiveSimulcastUrls,
        listCreatorSimulcastDestinations: mockListCreatorSimulcastDestinations,
        createCreatorSimulcastDestination: mockCreateCreatorSimulcastDestination,
        updateCreatorSimulcastDestination: mockUpdateCreatorSimulcastDestination,
        deleteCreatorSimulcastDestination: mockDeleteCreatorSimulcastDestination,
      }));
      vi.doMock("../../src/db/connection.js", () => {
        const makeWhere = (): Promise<unknown[]> & { orderBy: () => { limit: () => Promise<unknown[]> } } => {
          const p = Promise.resolve([]) as unknown as Promise<unknown[]> & { orderBy: () => { limit: () => Promise<unknown[]> } };
          p.orderBy = vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          });
          return p;
        };
        return {
          db: {
            select: vi.fn().mockReturnValue({
              from: vi.fn().mockReturnValue({
                where: vi.fn().mockImplementation(makeWhere),
              }),
            }),
          },
          sql: vi.fn(),
        };
      });
      vi.doMock("../../src/db/schema/streaming.schema.js", () => ({
        streamSessions: { srsClientId: "srsClientId", endedAt: "endedAt", id: "id" },
        channels: {},
        simulcastDestinations: { isActive: "isActive", rtmpUrl: "rtmpUrl", streamKey: "streamKey", creatorId: "creatorId" },
      }));
      vi.doMock("../../src/db/schema/creator.schema.js", () => ({
        creatorProfiles: { id: "id", displayName: "displayName" },
      }));
      vi.doMock("../../src/middleware/require-auth.js", () => ({
        requireAuth: async (_c: unknown, next: () => Promise<void>) => next(),
      }));

      const { errorHandler } = await import(
        "../../src/middleware/error-handler.js"
      );
      const { corsMiddleware } = await import(
        "../../src/middleware/cors.js"
      );
      const { streamingRoutes } = await import(
        "../../src/routes/streaming.routes.js"
      );

      authApp = new Hono();
      authApp.use("*", corsMiddleware);
      authApp.onError(errorHandler);
      authApp.route("/api/streaming", streamingRoutes);
    });

    afterEach(() => {
      vi.resetModules();
    });

    const publishBody = {
      action: "on_publish" as const,
      client_id: "liquidsoap-123",
      ip: "127.0.0.1",
      vhost: "__defaultVhost__",
      app: "live",
      stream: "channel-main",
      param: "?key=pk_test_playout_key",
    };

    it("rejects on-publish when secret is configured but missing from request URL", async () => {
      const res = await authApp.request(
        "/api/streaming/callbacks/on-publish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(publishBody),
        },
      );

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body).toStrictEqual({ code: 1 });
    });

    it("rejects on-publish when secret in URL is wrong", async () => {
      const res = await authApp.request(
        "/api/streaming/callbacks/on-publish?secret=wrong-secret-value",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(publishBody),
        },
      );

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body).toStrictEqual({ code: 1 });
    });

    it("allows on-publish when secret matches", async () => {
      const res = await authApp.request(
        `/api/streaming/callbacks/on-publish?secret=${TEST_CALLBACK_SECRET}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(publishBody),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toStrictEqual({ code: 0 });
    });
  });

  describe("Creator Simulcast Destinations", () => {
    const CREATOR_ID = "creator-1";
    const DEST_ID = "dest-1";
    const validDestBody = {
      platform: "twitch",
      label: "My Twitch",
      rtmpUrl: "rtmp://live.twitch.tv/app",
      streamKey: "live_sk_test_key",
    };

    describe("GET /api/streaming/simulcast/:creatorId", () => {
      it("returns 200 for authenticated user (service handles ownership)", async () => {
        mockListCreatorSimulcastDestinations.mockResolvedValue({
          ok: true,
          value: [],
        });

        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}`,
        );

        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.destinations).toStrictEqual([]);
        expect(mockListCreatorSimulcastDestinations).toHaveBeenCalledWith(
          expect.any(String),
          CREATOR_ID,
          expect.any(Array),
        );
      });

      it("returns 200 with a healthy row and a placeholder for a destination whose stored key is unreadable", async () => {
        const healthy = {
          id: "dest-1",
          platform: "twitch",
          label: "My Twitch",
          rtmpUrl: "rtmp://live.twitch.tv/app",
          streamKeyPrefix: "sk_test1",
          isActive: true,
          creatorId: CREATOR_ID,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        };
        mockListCreatorSimulcastDestinations.mockResolvedValue({
          ok: true,
          value: [healthy, { ...healthy, id: "dest-2", label: "Broken", streamKeyPrefix: "" }],
        });

        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}`,
        );

        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.destinations.map((destination: { id: string; streamKeyPrefix: string }) => [destination.id, destination.streamKeyPrefix]))
          .toEqual([["dest-1", "sk_test1"], ["dest-2", ""]]);
        for (const destination of body.destinations) {
          expect(destination).not.toHaveProperty("streamKey");
          expect(destination).not.toHaveProperty("rawKey");
        }
      });

      it("returns 401 when unauthenticated", async () => {
        ctx.auth.user = null;
        ctx.auth.session = null;

        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}`,
        );

        expect(res.status).toBe(401);
      });
    });

    describe("POST /api/streaming/simulcast/:creatorId", () => {
      it("returns 201 on success", async () => {
        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(validDestBody),
          },
        );

        expect(res.status).toBe(201);
        const body = await res.json();
        expect(body.destination.id).toBe(DEST_ID);
        expect(mockCreateCreatorSimulcastDestination).toHaveBeenCalledWith(
          expect.any(String),
          CREATOR_ID,
          validDestBody,
          expect.any(Array),
        );
      });

      it("returns only the key prefix and never echoes the submitted key", async () => {
        const submittedKey = "live_sk_creator_secret_key";
        mockCreateCreatorSimulcastDestination.mockResolvedValue({
          ok: true,
          value: {
            id: DEST_ID,
            platform: "twitch",
            label: "My Twitch",
            rtmpUrl: "rtmp://live.twitch.tv/app",
            streamKeyPrefix: "live_sk_c",
            isActive: true,
            creatorId: CREATOR_ID,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        });

        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...validDestBody, streamKey: submittedKey }),
          },
        );

        expect(res.status).toBe(201);
        const text = await res.text();
        expect(text).not.toContain(submittedKey);
        const body = JSON.parse(text);
        expect(body.destination.streamKeyPrefix).toBe("live_sk_c");
        expect(body.destination).not.toHaveProperty("streamKey");
        expect(body.destination).not.toHaveProperty("rawKey");
      });

      it("returns 401 when unauthenticated", async () => {
        ctx.auth.user = null;
        ctx.auth.session = null;

        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(validDestBody),
          },
        );

        expect(res.status).toBe(401);
      });
    });

    describe("PATCH /api/streaming/simulcast/:creatorId/:id", () => {
      it("returns 200 on success", async () => {
        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}/${DEST_ID}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isActive: false }),
          },
        );

        expect(res.status).toBe(200);
        expect(mockUpdateCreatorSimulcastDestination).toHaveBeenCalledWith(
          expect.any(String),
          CREATOR_ID,
          DEST_ID,
          { isActive: false },
          expect.any(Array),
        );
      });

      it("returns 200 with an empty prefix for a non-key patch whose stored key is unreadable", async () => {
        mockUpdateCreatorSimulcastDestination.mockResolvedValue({
          ok: true,
          value: {
            id: DEST_ID,
            platform: "twitch",
            label: "My Twitch",
            rtmpUrl: "rtmp://live.twitch.tv/app",
            streamKeyPrefix: "",
            isActive: false,
            creatorId: CREATOR_ID,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        });

        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}/${DEST_ID}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isActive: false }),
          },
        );

        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.destination).toMatchObject({ id: DEST_ID, isActive: false, streamKeyPrefix: "" });
      });

      it("returns the replacement prefix for a key-changing patch and never echoes the new key", async () => {
        const replacementKey = "live_sk_replacement_key";
        mockUpdateCreatorSimulcastDestination.mockResolvedValue({
          ok: true,
          value: {
            id: DEST_ID,
            platform: "twitch",
            label: "My Twitch",
            rtmpUrl: "rtmp://live.twitch.tv/app",
            streamKeyPrefix: "live_sk_r",
            isActive: true,
            creatorId: CREATOR_ID,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        });

        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}/${DEST_ID}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ streamKey: replacementKey }),
          },
        );

        expect(res.status).toBe(200);
        const text = await res.text();
        expect(text).not.toContain(replacementKey);
        const body = JSON.parse(text);
        expect(body.destination.streamKeyPrefix).toBe("live_sk_r");
        expect(body.destination).not.toHaveProperty("streamKey");
        expect(mockUpdateCreatorSimulcastDestination).toHaveBeenCalledWith(
          expect.any(String),
          CREATOR_ID,
          DEST_ID,
          { streamKey: replacementKey },
          expect.any(Array),
        );
      });

      it("returns 400 and does not update when patched to a private RTMP URL", async () => {
        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}/${DEST_ID}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              platform: "twitch",
              rtmpUrl: "rtmp://10.0.0.5/app",
            }),
          },
        );

        expect(res.status).toBe(400);
        expect(mockUpdateCreatorSimulcastDestination).not.toHaveBeenCalled();
      });

      it("returns 401 when unauthenticated", async () => {
        ctx.auth.user = null;
        ctx.auth.session = null;

        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}/${DEST_ID}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isActive: false }),
          },
        );

        expect(res.status).toBe(401);
      });
    });

    describe("DELETE /api/streaming/simulcast/:creatorId/:id", () => {
      it("returns 204 on success", async () => {
        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}/${DEST_ID}`,
          { method: "DELETE" },
        );

        expect(res.status).toBe(204);
        expect(mockDeleteCreatorSimulcastDestination).toHaveBeenCalledWith(
          expect.any(String),
          CREATOR_ID,
          DEST_ID,
          expect.any(Array),
        );
      });

      it("returns 401 when unauthenticated", async () => {
        ctx.auth.user = null;
        ctx.auth.session = null;

        const res = await ctx.app.request(
          `/api/streaming/simulcast/${CREATOR_ID}/${DEST_ID}`,
          { method: "DELETE" },
        );

        expect(res.status).toBe(401);
      });
    });
  });
});
