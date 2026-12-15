import { describe, it, expect, vi } from "vitest";

import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeMockUser, makeMockSession } from "../helpers/auth-fixtures.js";

// The service decides what a stored key exposes; the route decides what reaches the
// client. These tests pin the second half: only `streamKeyPrefix` is serialized, the
// submitted key is never echoed, and a row whose key cannot be read is returned as a
// placeholder rather than failing the request.

// ── Mock Fns ──

const mockListSimulcastDestinations = vi.fn();
const mockCreateSimulcastDestination = vi.fn();
const mockUpdateSimulcastDestination = vi.fn();
const mockDeleteSimulcastDestination = vi.fn();

// ── Fixtures ──

const ADMIN_USER_UUID = "00000000-0000-4000-a000-000000000001";

const makeDestination = (overrides?: Partial<{
  id: string;
  platform: string;
  label: string;
  rtmpUrl: string;
  streamKeyPrefix: string;
  isActive: boolean;
  creatorId: string | null;
  createdAt: string;
  updatedAt: string;
}>) => ({
  id: "dest-1",
  platform: "twitch" as const,
  label: "S/NC Twitch",
  rtmpUrl: "rtmp://live.twitch.tv/app",
  streamKeyPrefix: "sk_test1",
  isActive: true,
  creatorId: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

// ── Test Setup ──

const ctx = setupRouteTest({
  defaultAuth: {
    user: makeMockUser({ id: ADMIN_USER_UUID }),
    session: makeMockSession({ userId: ADMIN_USER_UUID }),
    roles: ["admin"],
  },
  mocks: () => {
    vi.doMock("../../src/services/simulcast.js", () => ({
      listSimulcastDestinations: mockListSimulcastDestinations,
      createSimulcastDestination: mockCreateSimulcastDestination,
      updateSimulcastDestination: mockUpdateSimulcastDestination,
      deleteSimulcastDestination: mockDeleteSimulcastDestination,
    }));
  },
  mountRoute: async (app) => {
    const { simulcastRoutes } = await import("../../src/routes/simulcast.routes.js");
    app.route("/api/simulcast", simulcastRoutes);
  },
  beforeEach: () => {
    mockListSimulcastDestinations.mockResolvedValue({ ok: true, value: [] });
    mockCreateSimulcastDestination.mockResolvedValue({ ok: true, value: makeDestination() });
    mockUpdateSimulcastDestination.mockResolvedValue({ ok: true, value: makeDestination() });
    mockDeleteSimulcastDestination.mockResolvedValue({ ok: true, value: undefined });
  },
});

// ── Tests ──

describe("simulcast routes", () => {
  describe("GET /api/simulcast", () => {
    it("returns destination list for admin", async () => {
      mockListSimulcastDestinations.mockResolvedValue({
        ok: true,
        value: [makeDestination()],
      });

      const res = await ctx.app.request("/api/simulcast");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.destinations).toHaveLength(1);
      expect(body.destinations[0].id).toBe("dest-1");
    });

    it("returns empty list when no destinations", async () => {
      mockListSimulcastDestinations.mockResolvedValue({ ok: true, value: [] });

      const res = await ctx.app.request("/api/simulcast");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.destinations).toStrictEqual([]);
    });

    it("returns 200 and only prefixes when one destination's stored key is unreadable", async () => {
      // The service isolates the unreadable row: healthy rows keep their policy-derived
      // prefix and the broken one comes back with an empty prefix, in the same response.
      mockListSimulcastDestinations.mockResolvedValue({
        ok: true,
        value: [makeDestination({ id: "dest-healthy" }), makeDestination({ id: "dest-broken", streamKeyPrefix: "" })],
      });

      const res = await ctx.app.request("/api/simulcast");

      expect(res.status).toBe(200);
      const text = await res.text();
      const body = JSON.parse(text);
      expect(body.destinations).toHaveLength(2);
      expect(body.destinations.map((destination: { id: string; streamKeyPrefix: string }) => [destination.id, destination.streamKeyPrefix]))
        .toEqual([["dest-healthy", "sk_test1"], ["dest-broken", ""]]);
      for (const destination of body.destinations) {
        expect(destination).not.toHaveProperty("streamKey");
        expect(destination).not.toHaveProperty("rawKey");
      }
    });

    it("returns 401 for unauthenticated requests", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/simulcast");

      expect(res.status).toBe(401);
    });

    it("returns 403 for non-admin users", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/simulcast");

      expect(res.status).toBe(403);
    });
  });

  describe("POST /api/simulcast", () => {
    const validBody = {
      platform: "twitch",
      label: "S/NC Twitch",
      rtmpUrl: "rtmp://live.twitch.tv/app",
      streamKey: "live_sk_test_key",
    };

    it("creates a destination and returns 201", async () => {
      const res = await ctx.app.request("/api/simulcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.destination.id).toBe("dest-1");
      expect(mockCreateSimulcastDestination).toHaveBeenCalledWith(validBody);
    });

    it("returns only the key prefix and never echoes the submitted key", async () => {
      mockCreateSimulcastDestination.mockResolvedValue({
        ok: true,
        value: makeDestination({ streamKeyPrefix: "" }),
      });

      const res = await ctx.app.request("/api/simulcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(201);
      const text = await res.text();
      expect(text).not.toContain(validBody.streamKey);
      const body = JSON.parse(text);
      expect(body.destination.streamKeyPrefix).toBe("");
      expect(body.destination).not.toHaveProperty("streamKey");
      expect(body.destination).not.toHaveProperty("rawKey");
    });

    it("returns 400 on invalid input (missing streamKey)", async () => {
      const res = await ctx.app.request("/api/simulcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: "twitch", label: "Test", rtmpUrl: "rtmp://live.twitch.tv/app" }),
      });

      expect(res.status).toBe(400);
    });

    it("returns 400 on invalid platform", async () => {
      const res = await ctx.app.request("/api/simulcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...validBody, platform: "invalid-platform" }),
      });

      expect(res.status).toBe(400);
    });

    it("returns 401 for unauthenticated requests", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/simulcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(401);
    });

    it("returns 403 for non-admin users", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/simulcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(403);
    });
  });

  describe("PATCH /api/simulcast/:id", () => {
    it("updates a destination and returns 200", async () => {
      const updated = makeDestination({ label: "Updated Label", isActive: false });
      mockUpdateSimulcastDestination.mockResolvedValue({ ok: true, value: updated });

      const res = await ctx.app.request("/api/simulcast/dest-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Updated Label", isActive: false }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.destination.label).toBe("Updated Label");
      expect(mockUpdateSimulcastDestination).toHaveBeenCalledWith("dest-1", { label: "Updated Label", isActive: false });
    });

    it("returns 200 with an empty prefix for a non-key patch whose stored key is unreadable", async () => {
      mockUpdateSimulcastDestination.mockResolvedValue({
        ok: true,
        value: makeDestination({ label: "Renamed", streamKeyPrefix: "" }),
      });

      const res = await ctx.app.request("/api/simulcast/dest-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Renamed" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.destination).toMatchObject({ id: "dest-1", label: "Renamed", streamKeyPrefix: "" });
    });

    it("returns the replacement prefix for a key-changing patch and never echoes the new key", async () => {
      const replacementKey = "live_sk_replacement_key";
      mockUpdateSimulcastDestination.mockResolvedValue({
        ok: true,
        value: makeDestination({ streamKeyPrefix: "live_sk_r" }),
      });

      const res = await ctx.app.request("/api/simulcast/dest-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ streamKey: replacementKey }),
      });

      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).not.toContain(replacementKey);
      const body = JSON.parse(text);
      expect(body.destination.streamKeyPrefix).toBe("live_sk_r");
      expect(body.destination).not.toHaveProperty("streamKey");
      expect(mockUpdateSimulcastDestination).toHaveBeenCalledWith("dest-1", { streamKey: replacementKey });
    });

    it("returns 400 and does not update when a built-in destination is patched to a private RTMP URL", async () => {
      const res = await ctx.app.request("/api/simulcast/dest-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: "twitch",
          rtmpUrl: "rtmp://10.0.0.5/app",
        }),
      });

      expect(res.status).toBe(400);
      expect(mockUpdateSimulcastDestination).not.toHaveBeenCalled();
    });

    it("returns 404 when destination not found", async () => {
      const { NotFoundError } = await import("@snc/shared");
      mockUpdateSimulcastDestination.mockResolvedValue({
        ok: false,
        error: new NotFoundError("Simulcast destination not found"),
      });

      const res = await ctx.app.request("/api/simulcast/nonexistent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: false }),
      });

      expect(res.status).toBe(404);
    });

    it("returns 401 for unauthenticated requests", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/simulcast/dest-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: false }),
      });

      expect(res.status).toBe(401);
    });

    it("returns 403 for non-admin users", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/simulcast/dest-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: false }),
      });

      expect(res.status).toBe(403);
    });
  });

  describe("DELETE /api/simulcast/:id", () => {
    it("deletes a destination and returns 204", async () => {
      const res = await ctx.app.request("/api/simulcast/dest-1", {
        method: "DELETE",
      });

      expect(res.status).toBe(204);
      expect(mockDeleteSimulcastDestination).toHaveBeenCalledWith("dest-1");
    });

    it("returns 404 when destination not found", async () => {
      const { NotFoundError } = await import("@snc/shared");
      mockDeleteSimulcastDestination.mockResolvedValue({
        ok: false,
        error: new NotFoundError("Simulcast destination not found"),
      });

      const res = await ctx.app.request("/api/simulcast/nonexistent", {
        method: "DELETE",
      });

      expect(res.status).toBe(404);
    });

    it("returns 401 for unauthenticated requests", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/simulcast/dest-1", {
        method: "DELETE",
      });

      expect(res.status).toBe(401);
    });

    it("returns 403 for non-admin users", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/simulcast/dest-1", {
        method: "DELETE",
      });

      expect(res.status).toBe(403);
    });
  });
});
