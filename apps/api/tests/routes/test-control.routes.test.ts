import { describe, expect, it, vi } from "vitest";

import { makeTestConfig } from "../helpers/test-constants.js";
import { setupRouteTest } from "../helpers/route-test-factory.js";

// ── Service Mocks ──

const mockCleanupSoftLaunchE2eState = vi.fn();
const mockResetAdminPlayoutPool = vi.fn();
const mockSeedAdminPlayoutPool = vi.fn();

// ── Test Context ──

const SECRET = "test-control-secret-minimum-32-chars";
/** Owned by this file so one case can unset the secret without touching the shared fixture. */
const config = makeTestConfig({ TEST_CONTROL_SECRET: SECRET });

// Test-control routes authenticate with the shared secret header, not a session: no auth
// middleware is mocked in, because none may be in the way.
const ctx = setupRouteTest({
  mockAuth: false,
  mockRole: false,
  mocks: () => {
    vi.doMock("../../src/config.js", () => ({
      config,
      parseOrigins: (raw: string) =>
        raw.split(",").map((origin) => origin.trim()).filter(Boolean),
    }));
    vi.doMock("../../src/services/test-control.js", () => ({
      cleanupSoftLaunchE2eState: mockCleanupSoftLaunchE2eState,
      resetAdminPlayoutPool: mockResetAdminPlayoutPool,
      resetMayaCreatorProgramming: vi.fn(),
      seedAdminPlayoutPool: mockSeedAdminPlayoutPool,
      seedMayaCreatorProgramming: vi.fn(),
    }));
  },
  mountRoute: async (app) => {
    const { testControlRoutes } = await import("../../src/routes/test-control.routes.js");
    app.route("/api/test-control", testControlRoutes);
  },
  beforeEach: () => {
    config.TEST_CONTROL_SECRET = SECRET;
    mockCleanupSoftLaunchE2eState.mockResolvedValue({ inquiriesDeleted: 0, usersDeleted: 0 });
    mockResetAdminPlayoutPool.mockResolvedValue({
      ok: true,
      value: { fixtureId: "admin-playout-fixture", reset: true },
    });
    mockSeedAdminPlayoutPool.mockResolvedValue({
      ok: true,
      value: {
        channelId: "ch-1",
        channelName: "S/NC Classics",
        playoutItemId: "e2e-tc-admin-playout-item-admin-playout-fixture",
        poolRowId: "e2e-tc-admin-playout-pool-admin-playout-fixture",
        title: "Played Track",
        fixtureId: "admin-playout-fixture",
        lastPlayedAt: "2026-01-15T11:30:00.000Z",
        playCount: 2,
        createdChannel: false,
      },
    });
  },
});

// ── Request Helpers ──

const CLEANUP_PATH = "/api/test-control/soft-launch/cleanup";

/** `null` sends no shared-secret header at all. */
const postCleanup = async (body: unknown, secret: string | null = SECRET): Promise<Response> => {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (secret !== null) headers.set("x-test-control-secret", secret);
  return ctx.app.request(CLEANUP_PATH, { method: "POST", headers, body: JSON.stringify(body) });
};

const FORBIDDEN = (message: string) => ({
  error: { code: "FORBIDDEN", message },
});

// ── Tests ──

describe("POST /api/test-control/soft-launch/cleanup", () => {
  it.each(["join", "studio"])(
    "deletes the soft-launch state behind a reserved e2e-%s address",
    async (kind) => {
      const email = `e2e-${kind}-1700000000000-a1b2c3@example.com`;
      mockCleanupSoftLaunchE2eState.mockResolvedValue({ inquiriesDeleted: 1, usersDeleted: 1 });

      const res = await postCleanup({ email });

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ inquiriesDeleted: 1, usersDeleted: 1 });
      expect(mockCleanupSoftLaunchE2eState).toHaveBeenCalledExactlyOnceWith(email);
    },
  );

  it("answers zero counts for an address with nothing to delete, so cleanup is idempotent", async () => {
    const res = await postCleanup({ email: "e2e-join-1700000000000-a1b2c3@example.com" });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ inquiriesDeleted: 0, usersDeleted: 0 });
  });

  it.each([
    ["a missing", null],
    ["a wrong", "wrong-test-control-secret-minimum-32-chars"],
  ] as const)("rejects %s shared secret before any deletion", async (_case, secret) => {
    const res = await postCleanup({ email: "e2e-join-1700000000000-a1b2c3@example.com" }, secret);

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual(FORBIDDEN("Invalid test-control secret"));
    expect(mockCleanupSoftLaunchE2eState).not.toHaveBeenCalled();
  });

  it("refuses the deletion while no shared secret is configured", async () => {
    config.TEST_CONTROL_SECRET = undefined;

    const res = await postCleanup({ email: "e2e-join-1700000000000-a1b2c3@example.com" });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual(FORBIDDEN("Test-control secret is not configured"));
    expect(mockCleanupSoftLaunchE2eState).not.toHaveBeenCalled();
  });

  it.each([
    ["a seeded demo account", { email: "sam@snc.demo" }],
    ["a real-looking address", { email: "someone@example.com" }],
    ["an address outside the reserved local-part namespace", { email: "e2e-unrelated-1@example.com" }],
    ["an address on the reserved .test domain the mail layer never delivers to", { email: "e2e-join-1@example.test" }],
    ["an address on another domain", { email: "e2e-join-1@example.org" }],
    ["an upper-case address", { email: "E2E-JOIN-1@example.com" }],
    ["a missing address", {}],
    ["a non-string address", { email: 42 }],
  ] as const)("rejects %s without reaching the service", async (_case, body) => {
    const res = await postCleanup(body);

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({
      error: {
        code: "VALIDATION_ERROR",
        details: [ { path: ["email"] } ],
      },
    });
    expect(mockCleanupSoftLaunchE2eState).not.toHaveBeenCalled();
  });
});

describe("POST /api/test-control/admin-playout/{seed,reset}", () => {
  const postAdminPlayout = async (
    action: "seed" | "reset",
    body: unknown,
    secret: string | null = SECRET,
  ): Promise<Response> => {
    const headers = new Headers({ "Content-Type": "application/json" });
    if (secret !== null) headers.set("x-test-control-secret", secret);
    return ctx.app.request(`/api/test-control/admin-playout/${action}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  };

  it("seeds a played admin playout pool fixture with a valid secret", async () => {
    const res = await postAdminPlayout("seed", {
      fixtureId: "admin-playout-fixture",
      title: "Played Track",
      lastPlayedAtIso: "2026-01-15T11:30:00.000Z",
      playCount: 2,
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      channelName: "S/NC Classics",
      fixtureId: "admin-playout-fixture",
      lastPlayedAt: "2026-01-15T11:30:00.000Z",
      playCount: 2,
    });
    expect(mockSeedAdminPlayoutPool).toHaveBeenCalledOnce();
  });

  it("resets an admin playout pool fixture with a valid secret", async () => {
    const res = await postAdminPlayout("reset", {
      fixtureId: "admin-playout-fixture",
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      fixtureId: "admin-playout-fixture",
      reset: true,
    });
    expect(mockResetAdminPlayoutPool).toHaveBeenCalledOnce();
  });

  it("rejects admin playout seed without a valid secret", async () => {
    const res = await postAdminPlayout("seed", { fixtureId: "admin-playout-fixture" }, null);

    expect(res.status).toBe(403);
    expect(mockSeedAdminPlayoutPool).not.toHaveBeenCalled();
  });

  it("rejects admin playout seed with an invalid fixture payload", async () => {
    const res = await postAdminPlayout("seed", { fixtureId: "x" });

    expect(res.status).toBe(400);
    expect(mockSeedAdminPlayoutPool).not.toHaveBeenCalled();
  });
});
