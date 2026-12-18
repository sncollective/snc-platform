import { afterEach, describe, expect, it, vi } from "vitest";
import type { Hono } from "hono";
import { z } from "zod";

import { makeTestConfig } from "./helpers/test-constants.js";

const CALLBACK_SECRET = "test-srs-callback-secret-that-is-at-least-32-chars-long";
const CALLBACK_PATH = "/api/streaming/callbacks/on-publish";
const RATE_LIMIT = 30;

const mockHandleSrsOnPublish = vi.fn();

const publishBody = {
  action: "on_publish",
  client_id: "liquidsoap-1",
  ip: "127.0.0.1",
  vhost: "__defaultVhost__",
  app: "live",
  stream: "snc-tv",
  param: "",
};

/** Build the real composed app with only external state and callback effects replaced. */
const setupApp = async (): Promise<Hono> => {
  vi.doMock("../src/config.js", () => ({
    config: makeTestConfig({
      SRS_CALLBACK_SECRET: CALLBACK_SECRET,
      TEST_CONTROL_PROFILE: "disabled",
    }),
    features: {
      subscription: false,
      merch: false,
      booking: false,
      emissions: false,
      federation: false,
    },
    parseOrigins: (raw: string) => raw.split(",").map((origin) => origin.trim()).filter(Boolean),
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
  vi.doMock("../src/services/streaming-callbacks.js", () => ({
    SrsOnPublishSchema: z.object({
      action: z.literal("on_publish"),
      client_id: z.string(),
      ip: z.string(),
      vhost: z.string(),
      app: z.string(),
      stream: z.string(),
      param: z.string().optional().default(""),
    }),
    SrsOnUnpublishSchema: z.object({ action: z.literal("on_unpublish") }).passthrough(),
    SrsOnForwardSchema: z.object({ action: z.literal("on_forward") }).passthrough(),
    handleSrsOnPublish: mockHandleSrsOnPublish,
    handleSrsOnUnpublish: vi.fn(),
    handleSrsOnForward: vi.fn(),
  }));

  const { app } = await import("../src/app.js");
  return app;
};

const post = async (app: Hono, secret: string, ip: string): Promise<Response> =>
  app.request(`${CALLBACK_PATH}?secret=${encodeURIComponent(secret)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: JSON.stringify(publishBody),
  });

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("composed app SRS callback rate limiting", () => {
  it("never throttles valid authenticated callbacks", async () => {
    const app = await setupApp();
    mockHandleSrsOnPublish.mockResolvedValue({ status: 200, body: { code: 0 } });

    for (let attempt = 0; attempt < RATE_LIMIT + 10; attempt++) {
      const response = await post(app, CALLBACK_SECRET, "203.0.113.40");
      expect(response.status).toBe(200);
    }

    expect(mockHandleSrsOnPublish).toHaveBeenCalledTimes(RATE_LIMIT + 10);
  });

  it("throttles invalid secrets without locking out the trusted caller", async () => {
    const app = await setupApp();
    mockHandleSrsOnPublish.mockResolvedValue({ status: 200, body: { code: 0 } });

    for (let attempt = 0; attempt < RATE_LIMIT; attempt++) {
      const response = await post(app, "wrong-secret", "203.0.113.41");
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ code: 1 });
    }

    const throttled = await post(app, "wrong-secret", "203.0.113.41");
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(await throttled.json()).toMatchObject({
      error: { code: "RATE_LIMIT_EXCEEDED" },
    });

    const trusted = await post(app, CALLBACK_SECRET, "203.0.113.41");
    expect(trusted.status).toBe(200);
    expect(mockHandleSrsOnPublish).toHaveBeenCalledTimes(1);
  });
});
