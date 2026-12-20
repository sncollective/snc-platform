import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

import type { Config } from "../../src/config.js";
import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeTestConfig } from "../helpers/test-constants.js";

// ── Constant-Time Comparison Spy ──
// Passthrough: the real primitive still runs, so route behaviour is unchanged
// while the callback routes' comparisons become observable.
vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return { ...actual, timingSafeEqual: vi.fn(actual.timingSafeEqual) };
});

/** (presented, expected) secret pairs the mounted route compared in constant time. */
const constantTimeComparisons = async (): Promise<[string, string][]> => {
  const { timingSafeEqual } = await import("node:crypto");
  const decoder = new TextDecoder();
  return vi.mocked(timingSafeEqual).mock.calls.map(([presented, expected]) => [
    decoder.decode(presented),
    decoder.decode(expected),
  ]);
};

// ── Mock Orchestrator Methods ──

const mockGetChannelQueueStatus = vi.fn();
const mockOnTrackStarted = vi.fn();
const mockInsertIntoQueue = vi.fn();
const mockRemoveFromQueue = vi.fn();
const mockSkip = vi.fn();
const mockListContent = vi.fn();
const mockAssignContent = vi.fn();
const mockRemoveContent = vi.fn();
const mockSearchAvailableContent = vi.fn();
const mockDeactivatePlayoutChannel = vi.fn();
const mockEnsurePlayout = vi.fn();
const mockListActivePlayoutChannels = vi.fn();

// ── Fixtures ──

/** Must match the value in test-constants.ts TEST_CONFIG.PLAYOUT_CALLBACK_SECRET */
const VALID_SECRET = "test-playout-callback-secret-minimum-32-chars";

const callbackHeaders = (secret = VALID_SECRET) => ({
  Authorization: `Bearer ${secret}`,
  "Content-Type": "application/json",
});

const makeQueueEntry = (overrides: Record<string, unknown> = {}) => ({
  id: "entry-1",
  channelId: "channel-1",
  playoutItemId: "item-1",
  position: 1,
  status: "queued" as const,
  pushedToLiquidsoap: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  title: "Test Film",
  duration: 90.5,
  ...overrides,
});

const makeQueueStatus = () => ({
  channelId: "channel-1",
  channelName: "S/NC Classics",
  nowPlaying: null,
  upcoming: [makeQueueEntry()],
  poolSize: 5,
});

const makeChannelContent = () => ({
  id: "cc-1",
  channelId: "channel-1",
  playoutItemId: "item-1",
  contentId: null,
  sourceType: "playout" as const,
  title: "Test Film",
  duration: 90.0,
  lastPlayedAt: null,
  playCount: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
});

const makePoolCandidate = (overrides: Record<string, unknown> = {}) => ({
  id: "item-1",
  sourceType: "playout" as const,
  title: "Test Film",
  duration: 90.0,
  creator: null,
  ...overrides,
});

// ── Route Test Context ──

const ctx = setupRouteTest({
  mockAuth: true,
  mockRole: true,
  defaultAuth: {
    roles: ["admin"],
  },
  mocks: () => {
    vi.doMock("../../src/routes/playout-channels.init.js", () => ({
      orchestrator: {
        getChannelQueueStatus: mockGetChannelQueueStatus,
        onTrackStarted: mockOnTrackStarted,
        insertIntoQueue: mockInsertIntoQueue,
        removeFromQueue: mockRemoveFromQueue,
        skip: mockSkip,
        listContent: mockListContent,
        assignContent: mockAssignContent,
        removeContent: mockRemoveContent,
        searchAvailableContent: mockSearchAvailableContent,
      },
    }));
    vi.doMock("../../src/services/channels.js", () => ({
      deactivatePlayoutChannel: mockDeactivatePlayoutChannel,
      ensurePlayout: mockEnsurePlayout,
      listActivePlayoutChannels: mockListActivePlayoutChannels,
    }));
  },
  mountRoute: async (app) => {
    const { playoutChannelRoutes } = await import(
      "../../src/routes/playout-channels.routes.js"
    );
    app.route("/api/playout", playoutChannelRoutes);
  },
  beforeEach: () => {
    mockGetChannelQueueStatus.mockResolvedValue({
      ok: true,
      value: makeQueueStatus(),
    });
    mockOnTrackStarted.mockResolvedValue({ ok: true, value: undefined });
    mockInsertIntoQueue.mockResolvedValue({
      ok: true,
      value: makeQueueEntry(),
    });
    mockRemoveFromQueue.mockResolvedValue({ ok: true, value: undefined });
    mockSkip.mockResolvedValue({ ok: true, value: undefined });
    mockListContent.mockResolvedValue({
      ok: true,
      value: [makeChannelContent()],
    });
    mockAssignContent.mockResolvedValue({ ok: true, value: undefined });
    mockRemoveContent.mockResolvedValue({ ok: true, value: undefined });
    mockSearchAvailableContent.mockResolvedValue({
      ok: true,
      value: [makePoolCandidate()],
    });
    mockDeactivatePlayoutChannel.mockResolvedValue({
      ok: true,
      value: { engineRestarting: true, engineReady: true },
    });
    mockEnsurePlayout.mockResolvedValue({ ok: true, value: { channelId: "channel-1" } });
    mockListActivePlayoutChannels.mockResolvedValue([
      {
        id: "channel-1",
        name: "S/NC Classics",
        ownership: "platform",
        role: "playout",
        thumbnailUrl: null,
        hlsUrl: null,
        viewerCount: 0,
        creator: null,
        startedAt: null,
        nowPlaying: null,
        liveState: "offline",
      },
    ]);
  },
});

// ── Tests ──

describe("playout channel routes", () => {
  // ── Active Playout Channels ──

  describe("GET /api/playout/channels", () => {
    it("returns active playout channels for admin callers", async () => {
      const res = await ctx.app.request("/api/playout/channels");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.channels).toHaveLength(1);
      expect(body.channels[0]).toMatchObject({
        id: "channel-1",
        name: "S/NC Classics",
        role: "playout",
      });
      expect(mockListActivePlayoutChannels).toHaveBeenCalledOnce();
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/playout/channels");

      expect(res.status).toBe(401);
      expect(mockListActivePlayoutChannels).not.toHaveBeenCalled();
    });

    it("returns 403 for non-admin callers", async () => {
      ctx.auth.roles = ["member"];

      const res = await ctx.app.request("/api/playout/channels");

      expect(res.status).toBe(403);
      expect(mockListActivePlayoutChannels).not.toHaveBeenCalled();
    });
  });

  // ── Channel Deactivation ──

  describe("DELETE /api/playout/channels/:channelId", () => {
    it("deactivates a playout channel through the service", async () => {
      const res = await ctx.app.request("/api/playout/channels/channel-1", {
        method: "DELETE",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ ok: true, engineRestarting: true, engineReady: true });
      expect(mockDeactivatePlayoutChannel).toHaveBeenCalledWith("channel-1");
    });

    it("returns 404 when the service cannot find a playout channel", async () => {
      mockDeactivatePlayoutChannel.mockResolvedValue({
        ok: false,
        error: { code: "NOT_FOUND", message: "Channel not found", statusCode: 404 },
      });

      const res = await ctx.app.request("/api/playout/channels/missing", {
        method: "DELETE",
      });

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toEqual({ code: "NOT_FOUND", message: "Channel not found" });
    });

    it("returns 409 when the playout channel is protected as an active broadcast fallback", async () => {
      mockDeactivatePlayoutChannel.mockResolvedValue({
        ok: false,
        error: {
          code: "CONFLICT",
          message: 'Cannot delete "S/NC Classics" because it is the fallback playout channel for S/NC TV.',
          statusCode: 409,
        },
      });

      const res = await ctx.app.request("/api/playout/channels/channel-classics", {
        method: "DELETE",
      });

      expect(res.status).toBe(409);
      const body = await res.json();
      expect(body.error).toEqual({
        code: "CONFLICT",
        message: 'Cannot delete "S/NC Classics" because it is the fallback playout channel for S/NC TV.',
      });
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/playout/channels/channel-1", {
        method: "DELETE",
      });

      expect(res.status).toBe(401);
      expect(mockDeactivatePlayoutChannel).not.toHaveBeenCalled();
    });

    it("returns 403 when not admin", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/playout/channels/channel-1", {
        method: "DELETE",
      });

      expect(res.status).toBe(403);
      expect(mockDeactivatePlayoutChannel).not.toHaveBeenCalled();
    });
  });

  // ── Track Event ──

  describe("POST /api/playout/channels/:channelId/track-event", () => {
    it("accepts event with valid bearer secret", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/track-event",
        {
          method: "POST",
          headers: callbackHeaders(),
          body: JSON.stringify({ uri: "s3://snc-storage/playout/item-1/1080p.mp4" }),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(mockOnTrackStarted).toHaveBeenCalledWith(
        "channel-1",
        "s3://snc-storage/playout/item-1/1080p.mp4",
      );
    });

    it("rejects missing secret with 401", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/track-event",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uri: "s3://snc-storage/playout/item-1/1080p.mp4" }),
        },
      );

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error.code).toBe("UNAUTHORIZED");
    });

    it("rejects wrong bearer secret with 401", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/track-event",
        {
          method: "POST",
          headers: callbackHeaders("wrong-secret"),
          body: JSON.stringify({ uri: "s3://snc-storage/playout/item-1/1080p.mp4" }),
        },
      );

      expect(res.status).toBe(401);
    });

    it("returns 400 when body is missing required uri field", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/track-event",
        {
          method: "POST",
          headers: callbackHeaders(),
          body: JSON.stringify({ title: "no uri here" }),
        },
      );

      expect(res.status).toBe(400);
    });

    it("propagates orchestrator error", async () => {
      mockOnTrackStarted.mockResolvedValue({
        ok: false,
        error: { code: "NOT_FOUND", message: "Channel not found", statusCode: 404 },
      });

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/track-event",
        {
          method: "POST",
          headers: callbackHeaders(),
          body: JSON.stringify({ uri: "s3://snc-storage/playout/item-1/1080p.mp4" }),
        },
      );

      expect(res.status).toBe(404);
    });

    it("rejects a legacy query secret without bearer authentication", async () => {
      const res = await ctx.app.request(
        `/api/playout/channels/channel-1/track-event?secret=${VALID_SECRET}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uri: "s3://snc-storage/playout/item-1/1080p.mp4" }),
        },
      );

      expect(res.status).toBe(401);
      expect(mockOnTrackStarted).not.toHaveBeenCalled();
    });

    it("compares the presented bearer secret in constant time", async () => {
      // Same length as the secret, different content: a plain `===` would stop
      // at the first differing character.
      const wrong = "x".repeat(VALID_SECRET.length);
      const body = JSON.stringify({ uri: "s3://snc-storage/playout/item-1/1080p.mp4" });

      const accepted = await ctx.app.request(
        "/api/playout/channels/channel-1/track-event",
        { method: "POST", headers: callbackHeaders(), body },
      );
      const refused = await ctx.app.request(
        "/api/playout/channels/channel-1/track-event",
        { method: "POST", headers: callbackHeaders(wrong), body },
      );

      expect(accepted.status).toBe(200);
      expect(refused.status).toBe(401);
      expect(await constantTimeComparisons()).toEqual([
        [VALID_SECRET, VALID_SECRET],
        [wrong, VALID_SECRET],
      ]);
    });
  });

  // ── Queue Status ──

  describe("GET /api/playout/channels/:channelId/queue", () => {
    it("returns queue status for admin", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue",
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.channelId).toBe("channel-1");
      expect(body.channelName).toBe("S/NC Classics");
      expect(body.upcoming).toHaveLength(1);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue",
      );
      expect(res.status).toBe(401);
    });

    it("returns 403 when not admin", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue",
      );
      expect(res.status).toBe(403);
    });
  });

  // ── Insert Queue Item ──

  describe("POST /api/playout/channels/:channelId/queue/items", () => {
    it("inserts item at end of queue", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemId: "item-1" }),
        },
      );

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe("entry-1");
      expect(mockInsertIntoQueue).toHaveBeenCalledWith(
        "channel-1",
        { playoutItemId: "item-1" },
        undefined,
      );
    });

    it("inserts at specific position when provided", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemId: "item-1", position: 2 }),
        },
      );

      expect(res.status).toBe(201);
      expect(mockInsertIntoQueue).toHaveBeenCalledWith(
        "channel-1",
        { playoutItemId: "item-1" },
        2,
      );
    });

    it("inserts a content source (admin can queue content rows too)", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contentId: "content-1" }),
        },
      );

      expect(res.status).toBe(201);
      expect(mockInsertIntoQueue).toHaveBeenCalledWith(
        "channel-1",
        { contentId: "content-1" },
        undefined,
      );
    });

    it("returns 400 when neither source is provided", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ position: 1 }),
        },
      );
      expect(res.status).toBe(400);
      expect(mockInsertIntoQueue).not.toHaveBeenCalled();
    });

    it("returns 400 when both sources are provided (exactly-one-of)", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemId: "item-1", contentId: "content-1" }),
        },
      );
      expect(res.status).toBe(400);
      expect(mockInsertIntoQueue).not.toHaveBeenCalled();
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemId: "item-1" }),
        },
      );
      expect(res.status).toBe(401);
    });

    it("returns 403 when not admin", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemId: "item-1" }),
        },
      );
      expect(res.status).toBe(403);
    });
  });

  // ── Remove Queue Item ──

  describe("DELETE /api/playout/channels/:channelId/queue/items/:entryId", () => {
    it("removes queue entry", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items/entry-1",
        { method: "DELETE" },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(mockRemoveFromQueue).toHaveBeenCalledWith("channel-1", "entry-1");
    });

    it("returns 409 when trying to remove playing item", async () => {
      mockRemoveFromQueue.mockResolvedValue({
        ok: false,
        error: {
          code: "CANNOT_REMOVE_PLAYING",
          message: "Cannot remove the currently playing item",
          statusCode: 409,
        },
      });

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items/entry-1",
        { method: "DELETE" },
      );

      expect(res.status).toBe(409);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/queue/items/entry-1",
        { method: "DELETE" },
      );
      expect(res.status).toBe(401);
    });
  });

  // ── Skip ──

  describe("POST /api/playout/channels/:channelId/skip", () => {
    it("skips current track", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/skip",
        { method: "POST" },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(mockSkip).toHaveBeenCalledWith("channel-1");
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/skip",
        { method: "POST" },
      );
      expect(res.status).toBe(401);
    });
  });

  // ── Content Pool ──

  describe("GET /api/playout/channels/:channelId/content", () => {
    it("returns content pool items for admin", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content",
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(1);
      expect(body.items[0]?.id).toBe("cc-1");
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content",
      );
      expect(res.status).toBe(401);
    });
  });

  describe("POST /api/playout/channels/:channelId/content", () => {
    it("assigns playout items to content pool", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemIds: ["item-1", "item-2"] }),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(mockAssignContent).toHaveBeenCalledWith(
        "channel-1",
        ["item-1", "item-2"],
        undefined,
      );
    });

    it("assigns creator content to pool", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contentIds: ["content-1"] }),
        },
      );

      expect(res.status).toBe(200);
      expect(mockAssignContent).toHaveBeenCalledWith(
        "channel-1",
        [],
        ["content-1"],
      );
    });

    it("returns 400 when neither playoutItemIds nor contentIds are provided", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemIds: [] }),
        },
      );

      expect(res.status).toBe(400);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemIds: ["item-1"] }),
        },
      );
      expect(res.status).toBe(401);
    });
  });

  describe("DELETE /api/playout/channels/:channelId/content", () => {
    it("removes playout items from content pool", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemIds: ["item-1"] }),
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(mockRemoveContent).toHaveBeenCalledWith(
        "channel-1",
        ["item-1"],
        undefined,
      );
    });

    it("removes creator content from pool", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contentIds: ["content-1"] }),
        },
      );

      expect(res.status).toBe(200);
      expect(mockRemoveContent).toHaveBeenCalledWith(
        "channel-1",
        [],
        ["content-1"],
      );
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playoutItemIds: ["item-1"] }),
        },
      );
      expect(res.status).toBe(401);
    });
  });

  // ── Content Search ──

  describe("GET /api/playout/channels/:channelId/content/search", () => {
    it("returns search results for admin", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content/search?q=test",
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(1);
      expect(body.items[0]?.id).toBe("item-1");
      expect(mockSearchAvailableContent).toHaveBeenCalledWith("channel-1", "test");
    });

    it("uses empty string when q param is omitted", async () => {
      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content/search",
      );

      expect(res.status).toBe(200);
      expect(mockSearchAvailableContent).toHaveBeenCalledWith("channel-1", "");
    });

    it("returns mixed playout and creator content results", async () => {
      mockSearchAvailableContent.mockResolvedValue({
        ok: true,
        value: [
          makePoolCandidate({ id: "item-1", sourceType: "playout", creator: null }),
          makePoolCandidate({ id: "content-1", sourceType: "content", title: "Creator Video", creator: "Jane Doe" }),
        ],
      });

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content/search?q=video",
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(2);
      expect(body.items[0]?.sourceType).toBe("playout");
      expect(body.items[1]?.sourceType).toBe("content");
      expect(body.items[1]?.creator).toBe("Jane Doe");
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content/search?q=test",
      );
      expect(res.status).toBe(401);
    });

    it("returns 403 when not admin", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request(
        "/api/playout/channels/channel-1/content/search?q=test",
      );
      expect(res.status).toBe(403);
    });
  });

  // ── Input Validation ──
  // SQL is parameterized, so these bounds are not an injection boundary. They are the
  // fail-fast contract: a malformed id or query is refused before any service,
  // orchestrator or database call runs.

  describe("input validation", () => {
    const VALID_ID = "channel-1";
    const OVER_LONG_ID = "x".repeat(129);
    const JSON_HEADERS = { "Content-Type": "application/json" };

    /** Every route that takes `:channelId`; `path` is the suffix after the id. */
    const channelIdRoutes: ReadonlyArray<{
      readonly route: string;
      readonly path: string;
      readonly method: string;
      readonly init?: RequestInit;
      readonly spy: ReturnType<typeof vi.fn>;
    }> = [
      { route: "DELETE /channels/:channelId", path: "", method: "DELETE", spy: mockDeactivatePlayoutChannel },
      {
        route: "POST /channels/:channelId/track-event",
        path: "/track-event",
        method: "POST",
        init: {
          headers: callbackHeaders(),
          body: JSON.stringify({ uri: "s3://snc-storage/playout/item-1/1080p.mp4" }),
        },
        spy: mockOnTrackStarted,
      },
      { route: "GET /channels/:channelId/queue", path: "/queue", method: "GET", spy: mockGetChannelQueueStatus },
      {
        route: "POST /channels/:channelId/queue/items",
        path: "/queue/items",
        method: "POST",
        init: { headers: JSON_HEADERS, body: JSON.stringify({ playoutItemId: "item-1" }) },
        spy: mockInsertIntoQueue,
      },
      {
        route: "DELETE /channels/:channelId/queue/items/:entryId",
        path: "/queue/items/entry-1",
        method: "DELETE",
        spy: mockRemoveFromQueue,
      },
      { route: "POST /channels/:channelId/skip", path: "/skip", method: "POST", spy: mockSkip },
      { route: "GET /channels/:channelId/content/search", path: "/content/search", method: "GET", spy: mockSearchAvailableContent },
      { route: "GET /channels/:channelId/content", path: "/content", method: "GET", spy: mockListContent },
      {
        route: "POST /channels/:channelId/content",
        path: "/content",
        method: "POST",
        init: { headers: JSON_HEADERS, body: JSON.stringify({ playoutItemIds: ["item-1"] }) },
        spy: mockAssignContent,
      },
      {
        route: "DELETE /channels/:channelId/content",
        path: "/content",
        method: "DELETE",
        init: { headers: JSON_HEADERS, body: JSON.stringify({ playoutItemIds: ["item-1"] }) },
        spy: mockRemoveContent,
      },
    ];

    it.each(channelIdRoutes)(
      "refuses an over-long :channelId on $route before calling the service",
      async ({ path, method, init, spy }) => {
        const res = await ctx.app.request(
          `/api/playout/channels/${OVER_LONG_ID}${path}`,
          { method, ...init },
        );

        expect(res.status).toBe(400);
        const body = await res.json();
        expect(body.error).toMatchObject({
          code: "VALIDATION_ERROR",
          details: [{ path: ["channelId"], message: "Value is too large" }],
        });
        expect(spy).not.toHaveBeenCalled();
      },
    );

    it("refuses an over-long :entryId before calling the service", async () => {
      const res = await ctx.app.request(
        `/api/playout/channels/${VALID_ID}/queue/items/${OVER_LONG_ID}`,
        { method: "DELETE" },
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatchObject({
        code: "VALIDATION_ERROR",
        details: [{ path: ["entryId"], message: "Value is too large" }],
      });
      expect(mockRemoveFromQueue).not.toHaveBeenCalled();
    });

    it("refuses an over-long :channelId on the pool/next callback before comparing the secret", async () => {
      const res = await ctx.app.request(
        `/api/playout/channels/${OVER_LONG_ID}/pool/next`,
        { headers: callbackHeaders() },
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatchObject({
        code: "VALIDATION_ERROR",
        details: [{ path: ["channelId"], message: "Value is too large" }],
      });
      expect(await constantTimeComparisons()).toEqual([]);
    });

    it("accepts a :channelId of exactly 128 characters", async () => {
      const channelId = "x".repeat(128);

      const res = await ctx.app.request(`/api/playout/channels/${channelId}/skip`, {
        method: "POST",
      });

      expect(res.status).toBe(200);
      expect(mockSkip).toHaveBeenCalledWith(channelId);
    });

    it("refuses a search term longer than 200 characters before searching", async () => {
      const res = await ctx.app.request(
        `/api/playout/channels/${VALID_ID}/content/search?q=${"x".repeat(201)}`,
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatchObject({
        code: "VALIDATION_ERROR",
        details: [{ path: ["q"], message: "Value is too large" }],
      });
      expect(mockSearchAvailableContent).not.toHaveBeenCalled();
    });

    it("forwards a search term of exactly 200 characters", async () => {
      const q = "x".repeat(200);

      const res = await ctx.app.request(
        `/api/playout/channels/${VALID_ID}/content/search?q=${q}`,
      );

      expect(res.status).toBe(200);
      expect(mockSearchAvailableContent).toHaveBeenCalledWith(VALID_ID, q);
    });
  });
});

// ── Input-Switch Webhook Tests ──
// Isolated from the main ctx (which doesn't need DB or eventBus mocks).

describe("POST /api/playout/broadcast/input-switch", () => {
  const VALID_SECRET = "test-playout-callback-secret-minimum-32-chars";

  const mockPublish = vi.fn();
  const mockSetAiringSource = vi.fn();
  const mockDbSelect = vi.fn();

  const buildInputSwitchApp = async (
    broadcastChannel: { id: string } | null,
    configOverrides: Partial<Config> = {},
  ) => {
    vi.doMock("../../src/config.js", () => ({
      config: makeTestConfig(configOverrides),
      parseOrigins: (raw: string) => raw.split(",").map((o: string) => o.trim()).filter(Boolean),
    }));

    vi.doMock("../../src/db/connection.js", () => ({
      db: { select: mockDbSelect },
    }));

    vi.doMock("../../src/db/schema/streaming.schema.js", () => ({
      channels: {
        id: "id",
        ownership: "ownership",
        role: "role",
        isActive: "isActive",
      },
    }));

    vi.doMock("../../src/services/event-bus.js", () => ({
      eventBus: { publish: mockPublish },
      createEventBus: vi.fn(),
    }));

    vi.doMock("../../src/services/playout-live-state.js", () => ({
      setAiringSource: mockSetAiringSource,
      getAiringSource: vi.fn().mockReturnValue("unknown"),
    }));

    // Mock orchestrator init to avoid importing real DB-dependent services
    vi.doMock("../../src/routes/playout-channels.init.js", () => ({
      orchestrator: {
        onTrackStarted: vi.fn(),
        getChannelQueueStatus: vi.fn(),
        insertIntoQueue: vi.fn(),
        removeFromQueue: vi.fn(),
        skip: vi.fn(),
        listContent: vi.fn(),
        assignContent: vi.fn(),
        removeContent: vi.fn(),
        searchAvailableContent: vi.fn(),
      },
    }));

    // Mock channels service for route module imports
    vi.doMock("../../src/services/channels.js", () => ({
      deactivatePlayoutChannel: vi.fn(),
      ensurePlayout: vi.fn(),
      listActivePlayoutChannels: vi.fn().mockResolvedValue([]),
      SNC_TV_BROADCAST: { name: "S/NC TV", srsStreamName: "snc-tv", ownership: "platform", role: "broadcast" },
    }));

    vi.doMock("../../src/services/liquidsoap-config.js", () => ({
      regenerateAndRestart: vi.fn().mockResolvedValue({ ok: true }),
      waitForHealth: vi.fn().mockResolvedValue(true),
    }));

    // Select chain: from().where() resolves to broadcastChannel rows
    mockDbSelect.mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(broadcastChannel ? [broadcastChannel] : []),
      }),
    });

    const { Hono } = await import("hono");
    const { errorHandler } = await import("../../src/middleware/error-handler.js");
    const { corsMiddleware } = await import("../../src/middleware/cors.js");
    const { playoutChannelRoutes } = await import("../../src/routes/playout-channels.routes.js");

    const app = new Hono();
    app.use("*", corsMiddleware);
    app.onError(errorHandler);
    app.route("/api/playout", playoutChannelRoutes);
    return app;
  };

  beforeEach(() => {
    vi.resetModules();
    mockPublish.mockReset();
    mockSetAiringSource.mockReset();
    mockDbSelect.mockReset();
  });

  afterEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  it("returns 401 without secret", async () => {
    const app = await buildInputSwitchApp({ id: "broadcast-1" });
    const res = await app.request("/api/playout/broadcast/input-switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "live" }),
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 401 with wrong secret", async () => {
    const app = await buildInputSwitchApp({ id: "broadcast-1" });
    const res = await app.request(
      "/api/playout/broadcast/input-switch",
      {
        method: "POST",
        headers: callbackHeaders("wrong"),
        body: JSON.stringify({ source: "live" }),
      },
    );
    expect(res.status).toBe(401);
  });

  it("rejects a legacy query secret without bearer authentication", async () => {
    const app = await buildInputSwitchApp({ id: "broadcast-1" });
    const res = await app.request(
      `/api/playout/broadcast/input-switch?secret=${VALID_SECRET}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "live" }),
      },
    );

    expect(res.status).toBe(401);
    expect(mockSetAiringSource).not.toHaveBeenCalled();
    expect(mockPublish).not.toHaveBeenCalled();
  });

  it("refuses callbacks when the callback secret is not configured", async () => {
    const app = await buildInputSwitchApp(
      { id: "broadcast-1" },
      { PLAYOUT_CALLBACK_SECRET: undefined },
    );

    const res = await app.request("/api/playout/broadcast/input-switch", {
      method: "POST",
      headers: callbackHeaders(),
      body: JSON.stringify({ source: "live" }),
    });

    expect(res.status).toBe(401);
    expect(mockSetAiringSource).not.toHaveBeenCalled();
    expect(mockPublish).not.toHaveBeenCalled();
  });

  it("compares the presented bearer secret in constant time", async () => {
    const app = await buildInputSwitchApp({ id: "broadcast-1" });
    // Same length as the secret, different content: a plain `===` would stop
    // at the first differing character.
    const wrong = "x".repeat(VALID_SECRET.length);
    const body = JSON.stringify({ source: "live" });

    const accepted = await app.request("/api/playout/broadcast/input-switch", {
      method: "POST",
      headers: callbackHeaders(),
      body,
    });
    const refused = await app.request("/api/playout/broadcast/input-switch", {
      method: "POST",
      headers: callbackHeaders(wrong),
      body,
    });

    expect(accepted.status).toBe(200);
    expect(refused.status).toBe(401);
    expect(mockPublish).toHaveBeenCalledTimes(1);
    expect(await constantTimeComparisons()).toEqual([
      [VALID_SECRET, VALID_SECRET],
      [wrong, VALID_SECRET],
    ]);
  });

  it("publishes channel.live-state-changed with live:true on source='live'", async () => {
    const app = await buildInputSwitchApp({ id: "broadcast-ch-1" });
    const res = await app.request(
      "/api/playout/broadcast/input-switch",
      {
        method: "POST",
        headers: callbackHeaders(),
        body: JSON.stringify({ source: "live" }),
      },
    );
    expect(res.status).toBe(200);
    expect(mockPublish).toHaveBeenCalledTimes(1);
    expect(mockPublish).toHaveBeenCalledWith({
      type: "channel.live-state-changed",
      channelId: "broadcast-ch-1",
      live: true,
    });
  });

  it("publishes live:false on source='queue'", async () => {
    const app = await buildInputSwitchApp({ id: "broadcast-ch-1" });
    await app.request(
      "/api/playout/broadcast/input-switch",
      {
        method: "POST",
        headers: callbackHeaders(),
        body: JSON.stringify({ source: "queue" }),
      },
    );
    expect(mockPublish).toHaveBeenCalledWith(
      expect.objectContaining({ live: false }),
    );
  });

  it("records the airing source via setAiringSource on valid call", async () => {
    const app = await buildInputSwitchApp({ id: "broadcast-ch-1" });
    await app.request(
      "/api/playout/broadcast/input-switch",
      {
        method: "POST",
        headers: callbackHeaders(),
        body: JSON.stringify({ source: "live" }),
      },
    );
    expect(mockSetAiringSource).toHaveBeenCalledWith("live");
  });

  it("maps 'blank' to 'fallback' in setAiringSource", async () => {
    const app = await buildInputSwitchApp({ id: "broadcast-ch-1" });
    await app.request(
      "/api/playout/broadcast/input-switch",
      {
        method: "POST",
        headers: callbackHeaders(),
        body: JSON.stringify({ source: "blank" }),
      },
    );
    expect(mockSetAiringSource).toHaveBeenCalledWith("fallback");
  });

  it("returns 404 when no broadcast channel exists", async () => {
    const app = await buildInputSwitchApp(null);
    const res = await app.request(
      "/api/playout/broadcast/input-switch",
      {
        method: "POST",
        headers: callbackHeaders(),
        body: JSON.stringify({ source: "live" }),
      },
    );
    expect(res.status).toBe(404);
    expect(mockPublish).not.toHaveBeenCalled();
  });
});
