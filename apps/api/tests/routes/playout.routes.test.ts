import { describe, it, expect, vi } from "vitest";

import { setupRouteTest } from "../helpers/route-test-factory.js";

// ── Mock Services ──

const mockListPlayoutItems = vi.fn();
const mockGetPlayoutItem = vi.fn();
const mockCreatePlayoutItem = vi.fn();
const mockUpdatePlayoutItem = vi.fn();
const mockDeletePlayoutItem = vi.fn();
const mockRetryPlayoutIngest = vi.fn();
const mockGetBroadcastFeaturedLiveCreator = vi.fn();
const mockSetBroadcastFeaturedLiveCreator = vi.fn();

// ── Fixtures ──

const FEATURED_CREATOR_STATE = {
  featuredLiveCreatorId: null,
  isFeaturedCreatorLive: false,
  carriedCreator: null,
  creators: [{ id: "creator-1", displayName: "Maya Chen", handle: "maya" }],
};

const makePlayoutItem = (overrides: Record<string, unknown> = {}) => ({
  id: "item-1",
  title: "Test Film",
  year: 2020,
  director: "Test Director",
  duration: 90.0,
  processingStatus: "ready" as const,
  position: 0,
  enabled: true,
  renditions: { source: true, "1080p": true, "720p": false, "480p": false, audio: false },
  hasSubtitles: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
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
    vi.doMock("../../src/services/playout.js", () => ({
      listPlayoutItems: mockListPlayoutItems,
      getPlayoutItem: mockGetPlayoutItem,
      createPlayoutItem: mockCreatePlayoutItem,
      updatePlayoutItem: mockUpdatePlayoutItem,
      deletePlayoutItem: mockDeletePlayoutItem,
      retryPlayoutIngest: mockRetryPlayoutIngest,
    }));
    vi.doMock("../../src/services/broadcast-carry.js", () => ({
      getBroadcastFeaturedLiveCreator: mockGetBroadcastFeaturedLiveCreator,
      setBroadcastFeaturedLiveCreator: mockSetBroadcastFeaturedLiveCreator,
    }));
  },
  mountRoute: async (app) => {
    const { playoutRoutes } = await import("../../src/routes/playout.routes.js");
    app.route("/api/playout", playoutRoutes);
  },
  beforeEach: () => {
    mockListPlayoutItems.mockResolvedValue({ ok: true, value: [makePlayoutItem()] });
    mockGetPlayoutItem.mockResolvedValue({ ok: true, value: makePlayoutItem() });
    mockCreatePlayoutItem.mockResolvedValue({ ok: true, value: makePlayoutItem() });
    mockUpdatePlayoutItem.mockResolvedValue({ ok: true, value: makePlayoutItem() });
    mockDeletePlayoutItem.mockResolvedValue({ ok: true, value: undefined });
    mockRetryPlayoutIngest.mockResolvedValue({ ok: true, value: undefined });
    mockGetBroadcastFeaturedLiveCreator.mockResolvedValue(FEATURED_CREATOR_STATE);
    mockSetBroadcastFeaturedLiveCreator.mockResolvedValue({ ok: true, value: FEATURED_CREATOR_STATE });
  },
});

// ── Tests ──

describe("playout routes", () => {
  describe("broadcast featured-live-creator routes", () => {
    it("returns carry state for an admin", async () => {
      const res = await ctx.app.request("/api/playout/broadcast/featured-live-creator");

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(FEATURED_CREATOR_STATE);
    });

    it("persists a selection through the service", async () => {
      const res = await ctx.app.request("/api/playout/broadcast/featured-live-creator", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creatorId: "creator-1" }),
      });

      expect(res.status).toBe(200);
      expect(mockSetBroadcastFeaturedLiveCreator).toHaveBeenCalledWith("creator-1", undefined);
    });

    it("passes force when the admin confirms a carry clear", async () => {
      const res = await ctx.app.request("/api/playout/broadcast/featured-live-creator", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creatorId: null, force: true }),
      });

      expect(res.status).toBe(200);
      expect(mockSetBroadcastFeaturedLiveCreator).toHaveBeenCalledWith(null, { force: true });
    });

    it.each([
      ["NOT_FOUND", 404],
      ["VALIDATION_ERROR", 400],
      ["FEATURED_CREATOR_LIVE", 409],
      ["SRS_KICK_FAILED", 502],
    ] as const)("maps %s service failures to %i", async (code, status) => {
      const { AppError } = await import("@snc/shared");
      mockSetBroadcastFeaturedLiveCreator.mockResolvedValue({
        ok: false,
        error: new AppError(code, "Carry update failed", status),
      });

      const res = await ctx.app.request("/api/playout/broadcast/featured-live-creator", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creatorId: null }),
      });

      expect(res.status).toBe(status);
      expect((await res.json()).error.code).toBe(code);
    });

    it("returns 401 without authentication", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;
      expect((await ctx.app.request("/api/playout/broadcast/featured-live-creator")).status).toBe(401);
    });

    it("returns 403 without the admin role", async () => {
      ctx.auth.roles = [];
      expect((await ctx.app.request("/api/playout/broadcast/featured-live-creator")).status).toBe(403);
    });
  });

  describe("GET /api/playout/items", () => {
    it("returns items list for admin", async () => {
      const res = await ctx.app.request("/api/playout/items");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(1);
      expect(body.items[0]?.id).toBe("item-1");
      expect(body.items[0]?.title).toBe("Test Film");
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/playout/items");
      expect(res.status).toBe(401);
    });

    it("returns 403 when not admin", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/playout/items");
      expect(res.status).toBe(403);
    });
  });

  describe("GET /api/playout/items/:id", () => {
    it("returns item when found", async () => {
      const res = await ctx.app.request("/api/playout/items/item-1");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("item-1");
      expect(body.title).toBe("Test Film");
    });

    it("returns 404 when not found", async () => {
      const { AppError } = await import("@snc/shared");
      mockGetPlayoutItem.mockResolvedValue({
        ok: false,
        error: new AppError("NOT_FOUND", "Item not found", 404),
      });

      const res = await ctx.app.request("/api/playout/items/nonexistent");
      expect(res.status).toBe(404);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/playout/items/item-1");
      expect(res.status).toBe(401);
    });
  });

  describe("POST /api/playout/items", () => {
    it("creates item and returns 201", async () => {
      const res = await ctx.app.request("/api/playout/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New Film" }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe("item-1");
      expect(mockCreatePlayoutItem).toHaveBeenCalledWith({ title: "New Film" });
    });

    it("creates item with null title when title is omitted", async () => {
      const res = await ctx.app.request("/api/playout/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}), // title is optional — defaults to null
      });

      expect(res.status).toBe(201);
    });

    it("returns 400 on invalid body when title exceeds max length", async () => {
      const res = await ctx.app.request("/api/playout/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "x".repeat(256) }), // title too long
      });

      expect(res.status).toBe(400);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/playout/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Test" }),
      });
      expect(res.status).toBe(401);
    });

    it("returns 403 when not admin", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/playout/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Test" }),
      });
      expect(res.status).toBe(403);
    });
  });

  describe("PATCH /api/playout/items/:id", () => {
    it("updates item and returns updated data", async () => {
      mockUpdatePlayoutItem.mockResolvedValue({
        ok: true,
        value: makePlayoutItem({ title: "Updated Film" }),
      });

      const res = await ctx.app.request("/api/playout/items/item-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Updated Film" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.title).toBe("Updated Film");
      expect(mockUpdatePlayoutItem).toHaveBeenCalledWith("item-1", { title: "Updated Film" });
    });

    it("returns 404 when not found", async () => {
      const { AppError } = await import("@snc/shared");
      mockUpdatePlayoutItem.mockResolvedValue({
        ok: false,
        error: new AppError("NOT_FOUND", "Item not found", 404),
      });

      const res = await ctx.app.request("/api/playout/items/nonexistent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "X" }),
      });
      expect(res.status).toBe(404);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/playout/items/item-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Test" }),
      });
      expect(res.status).toBe(401);
    });

    it("returns 403 when not admin", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/playout/items/item-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Test" }),
      });
      expect(res.status).toBe(403);
    });
  });

  describe("DELETE /api/playout/items/:id", () => {
    it("deletes item and returns ok", async () => {
      const res = await ctx.app.request("/api/playout/items/item-1", {
        method: "DELETE",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(mockDeletePlayoutItem).toHaveBeenCalledWith("item-1");
    });

    it("returns 404 when not found", async () => {
      const { AppError } = await import("@snc/shared");
      mockDeletePlayoutItem.mockResolvedValue({
        ok: false,
        error: new AppError("NOT_FOUND", "Item not found", 404),
      });

      const res = await ctx.app.request("/api/playout/items/nonexistent", {
        method: "DELETE",
      });
      expect(res.status).toBe(404);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/playout/items/item-1", {
        method: "DELETE",
      });
      expect(res.status).toBe(401);
    });

    it("returns 403 when not admin", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/playout/items/item-1", {
        method: "DELETE",
      });
      expect(res.status).toBe(403);
    });
  });

  describe("channel-less queue controls", () => {
    // Queue controls name their channel in the path. With several active playout
    // channels there is no row an un-named status, skip or queue request could
    // legitimately resolve, so the router mounts none.
    it("serves no un-named status, skip or queue route", async () => {
      expect((await ctx.app.request("/api/playout/status")).status).toBe(404);
      expect((await ctx.app.request("/api/playout/skip", { method: "POST" })).status).toBe(404);
      expect((await ctx.app.request("/api/playout/queue/item-1", { method: "POST" })).status).toBe(404);
    });
  });

  describe("POST /api/playout/items/:id/retry", () => {
    it("returns ok when retry succeeds", async () => {
      const res = await ctx.app.request("/api/playout/items/item-1/retry", {
        method: "POST",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(mockRetryPlayoutIngest).toHaveBeenCalledWith("item-1");
    });

    it("returns 404 when item not found", async () => {
      const { AppError } = await import("@snc/shared");
      mockRetryPlayoutIngest.mockResolvedValue({
        ok: false,
        error: new AppError("NOT_FOUND", "Playout item not found", 404),
      });

      const res = await ctx.app.request("/api/playout/items/nonexistent/retry", {
        method: "POST",
      });
      expect(res.status).toBe(404);
    });

    it("returns 409 when item is not in failed state", async () => {
      const { AppError } = await import("@snc/shared");
      mockRetryPlayoutIngest.mockResolvedValue({
        ok: false,
        error: new AppError("INVALID_STATE", "Cannot retry item in state: ready", 409),
      });

      const res = await ctx.app.request("/api/playout/items/item-1/retry", {
        method: "POST",
      });
      expect(res.status).toBe(409);
      const body = await res.json();
      expect(body.error.code).toBe("INVALID_STATE");
    });

    it("returns 422 when item has no source file", async () => {
      const { AppError } = await import("@snc/shared");
      mockRetryPlayoutIngest.mockResolvedValue({
        ok: false,
        error: new AppError("NO_SOURCE", "Item has no source file", 422),
      });

      const res = await ctx.app.request("/api/playout/items/item-1/retry", {
        method: "POST",
      });
      expect(res.status).toBe(422);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/playout/items/item-1/retry", {
        method: "POST",
      });
      expect(res.status).toBe(401);
    });

    it("returns 403 when not admin", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/playout/items/item-1/retry", {
        method: "POST",
      });
      expect(res.status).toBe(403);
    });
  });
});
