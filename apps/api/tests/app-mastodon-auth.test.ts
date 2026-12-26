import { afterEach, describe, expect, it, vi } from "vitest";
import type { Hono } from "hono";

import { makeTestConfig } from "./helpers/test-constants.js";

const mockAuthHandler = vi.fn();
const mockStartMastodonAuth = vi.fn();
const mockHandleMastodonCallback = vi.fn();

const FLAGS = {
  subscription: true,
  merch: true,
  booking: true,
  emissions: true,
  federation: false,
} as const;

/** Build the real composition root with side-effecting auth leaves replaced by stand-ins. */
const buildApp = async (mastodonEnabled: boolean): Promise<Hono> => {
  vi.doMock("../src/config.js", () => ({
    config: makeTestConfig({
      AUTH_RATE_LIMIT_PROFILE: "strict",
      FEATURE_SOCIAL_MASTODON: mastodonEnabled,
    }),
    features: FLAGS,
    parseOrigins: (raw: string) =>
      raw.split(",").map((origin) => origin.trim()).filter(Boolean),
  }));
  vi.doMock("../src/auth/auth.js", () => ({ auth: { handler: mockAuthHandler } }));
  vi.doMock("../src/services/mastodon-auth.js", () => ({
    startMastodonAuth: mockStartMastodonAuth,
    handleMastodonCallback: mockHandleMastodonCallback,
  }));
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

  mockAuthHandler.mockResolvedValue(new Response(null, { status: 404 }));
  const { app } = await import("../src/app.js");
  return app;
};

afterEach(() => {
  vi.resetModules();
});

describe("Mastodon auth routes on the app", () => {
  it("returns 404 without Mastodon service work when disabled", async () => {
    const app = await buildApp(false);

    const start = await app.request("/api/auth/mastodon/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instanceDomain: "mastodon.social" }),
    });
    const callback = await app.request(
      "/api/auth/mastodon/callback?code=auth-code&state=csrf-state",
    );

    expect(start.status).toBe(404);
    expect(callback.status).toBe(404);
    expect(mockStartMastodonAuth).not.toHaveBeenCalled();
    expect(mockHandleMastodonCallback).not.toHaveBeenCalled();
  });

  it("reaches the Mastodon start route ahead of Better Auth's catch-all when enabled", async () => {
    mockStartMastodonAuth.mockResolvedValue({
      ok: true,
      value: {
        authorizationUrl: "https://mastodon.social/oauth/authorize?client_id=test&state=abc",
        state: "abc",
      },
    });
    const app = await buildApp(true);

    const res = await app.request("/api/auth/mastodon/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instanceDomain: "mastodon.social" }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      authorizationUrl: "https://mastodon.social/oauth/authorize?client_id=test&state=abc",
    });
    expect(mockStartMastodonAuth).toHaveBeenCalledWith("mastodon.social");
    expect(mockAuthHandler).not.toHaveBeenCalled();
  });

  it("omits disabled Mastodon endpoints from the OpenAPI document", async () => {
    const app = await buildApp(false);

    const res = await app.request("/api/openapi.json");
    const body = await res.json() as { paths: Record<string, unknown> };

    expect(res.status).toBe(200);
    expect(body.paths).not.toHaveProperty("/api/auth/mastodon/start");
    expect(body.paths).not.toHaveProperty("/api/auth/mastodon/callback");
  });
});
