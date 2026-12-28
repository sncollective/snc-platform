import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";

import { makeTestConfig } from "./helpers/test-constants.js";

const mockAuthHandler = vi.fn();
const mockGetBrowserPdfHealth = vi.fn();
const blockedRouteHandler = vi.fn();

const FLAGS = {
  subscription: true,
  merch: true,
  booking: true,
  emissions: true,
  federation: false,
} as const;

const probeRoutes = (): Hono => new Hono().all("/probe", blockedRouteHandler);

/** Build the real composition root with only database/auth and the gated leaves replaced. */
const buildApp = async (launchMode: "full" | "minimal"): Promise<Hono> => {
  vi.doMock("../src/config.js", () => ({
    config: makeTestConfig({
      AUTH_RATE_LIMIT_PROFILE: "strict",
      LAUNCH_MODE: launchMode,
    }),
    features: FLAGS,
    parseOrigins: (raw: string) =>
      raw.split(",").map((origin) => origin.trim()).filter(Boolean),
  }));
  vi.doMock("../src/auth/auth.js", () => ({ auth: { handler: mockAuthHandler } }));
  vi.doMock("../src/db/connection.js", () => ({
    db: {},
    sql: Object.assign(vi.fn(), { end: vi.fn() }),
  }));
  vi.doMock("../src/logging/logger.js", () => ({
    rootLogger: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
      child: vi.fn().mockReturnThis(),
    },
  }));
  vi.doMock("../src/services/browser-pdf.js", () => ({ getBrowserPdfHealth: mockGetBrowserPdfHealth }));
  vi.doMock("../src/routes/upload.routes.js", () => ({ uploadRoutes: probeRoutes() }));
  vi.doMock("../src/routes/tusd-hooks.routes.js", () => ({ tusdHookRoutes: probeRoutes() }));
  vi.doMock("../src/routes/chat.routes.js", () => ({ chatRoutes: probeRoutes() }));

  mockAuthHandler.mockResolvedValue(Response.json({ ok: true }));
  mockGetBrowserPdfHealth.mockReset();
  mockGetBrowserPdfHealth.mockResolvedValue({ status: "ok" });
  blockedRouteHandler.mockImplementation(() => Response.json({ reached: true }));

  const { app } = await import("../src/app.js");
  return app;
};

afterEach(() => {
  vi.resetModules();
});

const GATED_ROUTE_PREFIXES = ["/api/uploads", "/api/chat", "/api/tusd"] as const;
const GATED_PROBES = GATED_ROUTE_PREFIXES.map((prefix) => `${prefix}/probe`);

describe("GET /health/pdf", () => {
  it("returns readiness without exposing browserVersion or other renderer diagnostics", async () => {
    const app = await buildApp("minimal");
    mockGetBrowserPdfHealth.mockResolvedValue({
      status: "ok",
      browserVersion: "Chromium 145.0.7632.0",
      activePages: 2,
      queuedPages: 3,
    });

    const response = await app.request("/health/pdf");

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ status: "ok" });
  });

  it("returns only unavailable readiness when Chromium cannot launch", async () => {
    const app = await buildApp("minimal");
    mockGetBrowserPdfHealth.mockResolvedValue({
      status: "unavailable",
      error: "Executable doesn't exist",
    });

    const response = await app.request("/health/pdf");

    expect(response.status).toBe(503);
    expect(await response.json()).toStrictEqual({ status: "unavailable" });
  });
});

describe("API launch-mode route gating", () => {
  it("mounts uploads, tusd hooks and chat in full mode", async () => {
    const app = await buildApp("full");

    for (const path of GATED_PROBES) {
      const response = await app.request(path, { method: "POST" });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ reached: true });
    }
    expect(blockedRouteHandler).toHaveBeenCalledTimes(3);
  });

  it("returns 404 for every gated route in minimal mode without reaching its handler", async () => {
    const app = await buildApp("minimal");

    for (const path of [...GATED_ROUTE_PREFIXES, ...GATED_PROBES]) {
      const response = await app.request(path, { method: "POST" });
      expect(response.status).toBe(404);
    }
    expect(blockedRouteHandler).not.toHaveBeenCalled();
  });

  it("keeps health checks and Better Auth available in minimal mode", async () => {
    const app = await buildApp("minimal");

    for (const path of ["/health", "/api/health"]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ok" });
    }

    const auth = await app.request("/api/auth/get-session");
    expect(auth.status).toBe(200);
    expect(mockAuthHandler).toHaveBeenCalledTimes(1);
  });
});
