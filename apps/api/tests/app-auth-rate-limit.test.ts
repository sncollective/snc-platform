import { afterEach, describe, expect, it, vi } from "vitest";
import type { Hono } from "hono";

import { makeTestConfig } from "./helpers/test-constants.js";

// ── Better Auth stand-in ──

/**
 * Answers every auth request without touching the database, SMTP, or an external
 * provider, so the only behavior under test is the app-level limiter selection.
 */
const mockHandler = vi.fn();

const benignResponse = (): Response =>
  new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

// ── App assembly ──

const FLAGS = {
  subscription: true,
  merch: true,
  booking: true,
  emissions: true,
  federation: false,
} as const;

/** The real top-level app, with only the side-effecting leaves mocked. */
const setupApp = async (): Promise<Hono> => {
  vi.doMock("../src/config.js", () => ({
    config: makeTestConfig({ AUTH_RATE_LIMIT_PROFILE: "strict" }),
    features: FLAGS,
    parseOrigins: (raw: string) =>
      raw
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
  }));
  vi.doMock("../src/auth/auth.js", () => ({ auth: { handler: mockHandler } }));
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

  const { app } = await import("../src/app.js");
  return app;
};

afterEach(() => {
  vi.resetModules();
});

// ── Request helpers ──

const STRICT_AUTH_MAX = 10;

const post = async (app: Hono, path: string, ip: string): Promise<Response> =>
  app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: JSON.stringify({ email: "listener@example.com" }),
  });

// ── Tests ──

// One client address per case: the limiters are app-level singletons, so a shared
// address would let one case's requests count against another's.
const STRICT_EMAIL_PATHS = [
  { path: "/api/auth/send-verification-email", ip: "203.0.113.31" },
  { path: "/api/auth/request-password-reset", ip: "203.0.113.32" },
];

describe.each(STRICT_EMAIL_PATHS)("POST $path", ({ path, ip }) => {
  it("joins the strict auth limiter: ten requests pass, the eleventh is refused", async () => {
    const app = await setupApp();
    mockHandler.mockResolvedValue(benignResponse());

    for (let attempt = 1; attempt <= STRICT_AUTH_MAX; attempt++) {
      const res = await post(app, path, ip);
      expect(res.status).toBe(200);
    }
    const eleventh = await post(app, path, ip);

    expect(eleventh.status).toBe(429);
    expect(eleventh.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(await eleventh.json()).toMatchObject({
      error: { code: "RATE_LIMIT_EXCEEDED" },
    });
    expect(mockHandler).toHaveBeenCalledTimes(STRICT_AUTH_MAX);
  });
});

describe("general-limit auth control", () => {
  it("lets an eleventh request through, so the strict assertions detect limiter selection", async () => {
    const app = await setupApp();
    mockHandler.mockResolvedValue(benignResponse());
    const ip = "198.51.100.20";

    // get-session is not a strict-prefix endpoint: it rides the general 60/minute
    // limiter, so eleven requests must all reach the handler.
    for (let attempt = 1; attempt <= STRICT_AUTH_MAX + 1; attempt++) {
      const res = await app.request("/api/auth/get-session", {
        headers: { "X-Forwarded-For": ip },
      });
      expect(res.status).toBe(200);
    }

    expect(mockHandler).toHaveBeenCalledTimes(STRICT_AUTH_MAX + 1);
  });
});
