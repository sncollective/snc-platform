import { describe, it, expect, vi, beforeEach } from "vitest";

import { makeSignature } from "better-auth/crypto";

import { setupRouteTest } from "../helpers/route-test-factory.js";
import { TEST_BETTER_AUTH_SECRET, TEST_CONFIG } from "../helpers/test-constants.js";

// ── Mock State ──

const mockStartMastodonAuth = vi.fn();
const mockHandleMastodonCallback = vi.fn();
let mastodonEnabled = true;
let betterAuthUrl = "http://localhost:3080";

// ── Test Context ──

const ctx = setupRouteTest({
  mockAuth: false,
  mockRole: false,
  mocks: () => {
    vi.doMock("../../src/config.js", () => ({
      config: {
        ...TEST_CONFIG,
        get BETTER_AUTH_URL() {
          return betterAuthUrl;
        },
        get FEATURE_SOCIAL_MASTODON() {
          return mastodonEnabled;
        },
      },
      parseOrigins: (raw: string) => raw.split(",").map((origin) => origin.trim()).filter(Boolean),
    }));
    vi.doMock("../../src/services/mastodon-auth.js", () => ({
      startMastodonAuth: mockStartMastodonAuth,
      handleMastodonCallback: mockHandleMastodonCallback,
    }));
  },
  mountRoute: async (app) => {
    const { mastodonAuthRoutes } = await import(
      "../../src/routes/mastodon-auth.routes.js"
    );
    app.route("/api/auth/mastodon", mastodonAuthRoutes);
  },
  beforeEach: () => {
    mastodonEnabled = true;
    betterAuthUrl = "http://localhost:3080";
    mockStartMastodonAuth.mockResolvedValue({
      ok: true,
      value: {
        authorizationUrl: "https://mastodon.social/oauth/authorize?client_id=test&state=abc",
        state: "abc",
      },
    });

    mockHandleMastodonCallback.mockResolvedValue({
      ok: true,
      value: {
        userId: "user-1",
        sessionToken: "test-session-token",
        sessionId: "session-1",
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
  },
});

// ── Tests ──

describe("Mastodon auth routes", () => {
  it("returns 404 without service work when the feature is disabled", async () => {
    mastodonEnabled = false;

    const start = await ctx.app.request("/api/auth/mastodon/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instanceDomain: "mastodon.social" }),
    });
    const callback = await ctx.app.request(
      "/api/auth/mastodon/callback?code=auth-code&state=csrf-state",
    );

    expect(start.status).toBe(404);
    expect(callback.status).toBe(404);
    expect(mockStartMastodonAuth).not.toHaveBeenCalled();
    expect(mockHandleMastodonCallback).not.toHaveBeenCalled();
  });

  describe("POST /api/auth/mastodon/start", () => {
    it("returns authorization URL for valid instance domain", async () => {
      const res = await ctx.app.request("/api/auth/mastodon/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instanceDomain: "mastodon.social" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json() as { authorizationUrl: string };
      expect(body.authorizationUrl).toContain("mastodon.social");
      expect(mockStartMastodonAuth).toHaveBeenCalledWith("mastodon.social");
    });

    it("returns 400 for missing instanceDomain", async () => {
      const res = await ctx.app.request("/api/auth/mastodon/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      expect(res.status).toBe(400);
    });

    it("returns 400 for empty instanceDomain", async () => {
      const res = await ctx.app.request("/api/auth/mastodon/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instanceDomain: "" }),
      });

      expect(res.status).toBe(400);
    });

    it("propagates service errors", async () => {
      const { AppError } = await import("@snc/shared");
      mockStartMastodonAuth.mockResolvedValue({
        ok: false,
        error: new AppError("MASTODON_UNREACHABLE", "Cannot reach instance", 502),
      });

      const res = await ctx.app.request("/api/auth/mastodon/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instanceDomain: "offline.example" }),
      });

      expect(res.status).toBe(502);
    });
  });

  describe("POST /api/auth/mastodon/start rate limiting", () => {
    const validStart = async (): Promise<Response> =>
      ctx.app.request("/api/auth/mastodon/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instanceDomain: "mastodon.social" }),
      });

    it("refuses the eleventh start with 429 before validation or service work", async () => {
      for (let i = 0; i < 10; i++) {
        expect((await validStart()).status).toBe(200);
      }

      // An invalid body would answer 400, and a bad hostname 400 as well: the
      // limiter answers first.
      const eleventh = await ctx.app.request("/api/auth/mastodon/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instanceDomain: "localhost" }),
      });

      expect(eleventh.status).toBe(429);
      expect(eleventh.headers.get("Retry-After")).toMatch(/^\d+$/);
      expect(await eleventh.json()).toMatchObject({ error: { code: "RATE_LIMIT_EXCEEDED" } });
      expect(mockStartMastodonAuth).toHaveBeenCalledTimes(10);
    });

    it("keeps the callback outside the start bucket", async () => {
      for (let i = 0; i < 10; i++) {
        expect((await validStart()).status).toBe(200);
      }

      const res = await ctx.app.request(
        "/api/auth/mastodon/callback?code=auth-code&state=csrf-state",
      );

      expect(res.status).toBe(302);
    });
  });

  describe("GET /api/auth/mastodon/callback", () => {
    it("sets session cookie and redirects on success", async () => {
      const res = await ctx.app.request(
        "/api/auth/mastodon/callback?code=auth-code&state=csrf-state",
      );

      expect(res.status).toBe(302);
      expect(mockHandleMastodonCallback).toHaveBeenCalledWith("auth-code", "csrf-state");

      const location = res.headers.get("location");
      expect(location).toBeTruthy();

      const expectedValue = `test-session-token.${await makeSignature(
        "test-session-token",
        TEST_BETTER_AUTH_SECRET,
      )}`;
      const setCookie = res.headers.get("set-cookie");
      expect(setCookie).toContain(
        `better-auth.session_token=${encodeURIComponent(expectedValue)}`,
      );
      expect(setCookie).toContain("HttpOnly");
      expect(setCookie).not.toContain("Domain=");
    });

    it("uses Better Auth's signed secure cookie name on HTTPS", async () => {
      betterAuthUrl = "https://s-nc.org";

      const res = await ctx.app.request(
        "/api/auth/mastodon/callback?code=auth-code&state=csrf-state",
      );

      const expectedValue = `test-session-token.${await makeSignature(
        "test-session-token",
        TEST_BETTER_AUTH_SECRET,
      )}`;
      const setCookie = res.headers.get("set-cookie");
      expect(res.status).toBe(302);
      expect(setCookie).toContain(
        `__Secure-better-auth.session_token=${encodeURIComponent(expectedValue)}`,
      );
      expect(setCookie).toContain("Secure");
      expect(setCookie).not.toContain("Domain=");
    });

    it("returns 400 for missing code", async () => {
      const res = await ctx.app.request(
        "/api/auth/mastodon/callback?state=csrf-state",
      );

      expect(res.status).toBe(400);
    });

    it("returns 400 for missing state", async () => {
      const res = await ctx.app.request(
        "/api/auth/mastodon/callback?code=auth-code",
      );

      expect(res.status).toBe(400);
    });

    it("propagates service errors", async () => {
      const { AppError } = await import("@snc/shared");
      mockHandleMastodonCallback.mockResolvedValue({
        ok: false,
        error: new AppError("MASTODON_INVALID_STATE", "Invalid state", 400),
      });

      const res = await ctx.app.request(
        "/api/auth/mastodon/callback?code=bad-code&state=bad-state",
      );

      expect(res.status).toBe(400);
    });
  });
});
