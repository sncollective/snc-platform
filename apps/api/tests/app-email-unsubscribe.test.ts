import { afterEach, describe, expect, it, vi } from "vitest";
import type { Hono } from "hono";

import { makeTestConfig } from "./helpers/test-constants.js";

// ── Stands-in ──

/** Answers every auth request without a database; a call here means a route asked for a session. */
const mockAuthHandler = vi.fn();
const unsubscribeFromAllEmails = vi.fn();

// ── App assembly ──

const FLAGS = {
  subscription: true,
  merch: true,
  booking: true,
  emissions: true,
  federation: false,
} as const;

/**
 * The real top-level app, with only the side-effecting leaves mocked. The unsubscribe service
 * is swapped for a stand-in unless `realService` is set: `vi.doMock` registrations outlive the
 * module reset between tests, so the real service has to be asked for explicitly.
 */
const buildApp = async (options: { readonly realService?: boolean } = {}): Promise<Hono> => {
  vi.doMock("../src/config.js", () => ({
    config: makeTestConfig({ AUTH_RATE_LIMIT_PROFILE: "strict" }),
    features: FLAGS,
    parseOrigins: (raw: string) =>
      raw
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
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

  const serviceModule = "../src/services/email-unsubscribe.js";
  if (options.realService) {
    vi.doUnmock(serviceModule);
  } else {
    unsubscribeFromAllEmails.mockResolvedValue({
      ok: true,
      value: { userId: "user-1", subscriberId: null, applied: true },
    });
    vi.doMock(serviceModule, () => ({ unsubscribeFromAllEmails }));
  }

  const { app } = await import("../src/app.js");
  return app;
};

afterEach(() => {
  vi.resetModules();
});

// ── Request helpers ──

// One client address per request: the limiter is an app-level singleton.
let requestIp = 0;
const headers = (extra: Record<string, string> = {}): Record<string, string> => {
  requestIp += 1;
  return { "X-Forwarded-For": `203.0.113.${requestIp}`, ...extra };
};

/** Signed-token shape, so it passes the route and reaches the service: a 43-character signature. */
const TOKEN = `eyJ2IjoxLCJ1aWQiOiJ1c2VyLTEifQ.${`sig-nature_${"x".repeat(32)}`}`;

// ── Tests ──

describe("email unsubscribe routes on the app", () => {
  it("unsubscribes from a JSON body without a session: the token is the only credential", async () => {
    const app = await buildApp();

    const res = await app.request("/api/email/unsubscribe", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify({ token: TOKEN }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(unsubscribeFromAllEmails).toHaveBeenCalledWith(TOKEN, "web_unsubscribe");
    expect(mockAuthHandler).not.toHaveBeenCalled();
  });

  it("unsubscribes from an RFC 8058 one-click POST without a session", async () => {
    const app = await buildApp();

    const res = await app.request(`/api/email/unsubscribe?token=${TOKEN}`, {
      method: "POST",
      headers: headers({ "Content-Type": "application/x-www-form-urlencoded" }),
      body: "List-Unsubscribe=One-Click",
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(unsubscribeFromAllEmails).toHaveBeenCalledWith(TOKEN, "one_click_unsubscribe");
    expect(mockAuthHandler).not.toHaveBeenCalled();
  });

  it("forwards a GET to the confirmation page without unsubscribing", async () => {
    const app = await buildApp();

    const res = await app.request(`/api/email/unsubscribe?token=${TOKEN}`, { headers: headers() });

    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(
      `http://localhost:3080/unsubscribe?token=${TOKEN}`,
    );
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(unsubscribeFromAllEmails).not.toHaveBeenCalled();
  });

  it("refuses an unverifiable token through the real service, before any database access", async () => {
    const app = await buildApp({ realService: true });

    const res = await app.request("/api/email/unsubscribe", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify({ token: "eyJ2IjoxfQ.not-a-real-signature" }),
    });

    // Not 401 (no auth in the way), not 404 (the route is mounted), and no 500: the db
    // stand-in would throw on any query, and none was needed.
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid or expired unsubscribe link" },
    });
    expect(mockAuthHandler).not.toHaveBeenCalled();
  });

  it("is documented in the OpenAPI document with both request content types", async () => {
    const app = await buildApp();

    const res = await app.request("/api/openapi.json", { headers: headers() });
    const paths = (await res.json()).paths as Record<
      string,
      { post?: { requestBody?: { content?: Record<string, unknown> } } }
    >;

    expect(Object.keys(paths["/api/email/unsubscribe"]?.post?.requestBody?.content ?? {})).toEqual([
      "application/x-www-form-urlencoded",
      "application/json",
    ]);
    expect(paths["/api/email/unsubscribe"]?.post?.requestBody?.content).toMatchObject({
      "application/x-www-form-urlencoded": {
        schema: {
          required: ["List-Unsubscribe"],
          properties: { "List-Unsubscribe": { const: "One-Click" } },
        },
      },
      "application/json": { schema: { required: ["token"] } },
    });
  });
});
