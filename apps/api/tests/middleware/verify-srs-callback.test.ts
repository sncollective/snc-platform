import { describe, it, expect, vi, afterEach } from "vitest";
import { Hono } from "hono";

import { makeTestConfig } from "../helpers/test-constants.js";

const TEST_CALLBACK_SECRET = "test-srs-callback-secret-that-is-at-least-32-chars-long";
const mockWarn = vi.fn();

/**
 * Loads the middleware against a fresh config that carries or omits the
 * secret, mounted ahead of a handler that answers 200.
 */
const loadMiddleware = async (srsCallbackSecret?: string): Promise<Hono> => {
  vi.resetModules();
  mockWarn.mockReset();
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: mockWarn },
  }));
  vi.doMock("../../src/config.js", () => ({
    config: makeTestConfig({ SRS_CALLBACK_SECRET: srsCallbackSecret }),
  }));

  const { verifySrsCallback } = await import(
    "../../src/middleware/verify-srs-callback.js"
  );
  const app = new Hono();
  app.use("*", verifySrsCallback);
  app.get("/callback", (c) => c.json({ code: 0 }));
  return app;
};

describe("verifySrsCallback", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("without a configured SRS_CALLBACK_SECRET", () => {
    it("warns at startup that callbacks are accepted in development only", async () => {
      vi.stubEnv("NODE_ENV", "development");

      await loadMiddleware();

      expect(mockWarn).toHaveBeenCalledTimes(1);
      expect(mockWarn).toHaveBeenCalledWith(
        expect.objectContaining({ event: "srs_callback_secret_missing" }),
        expect.stringContaining("development"),
      );
    });

    it("accepts a callback without a secret in development", async () => {
      vi.stubEnv("NODE_ENV", "development");

      const app = await loadMiddleware();

      const res = await app.request("/callback");
      expect(res.status).toBe(200);
    });

    it("refuses every callback in production", async () => {
      vi.stubEnv("NODE_ENV", "production");

      const app = await loadMiddleware();

      const res = await app.request("/callback?secret=anything");
      expect(res.status).toBe(403);
      expect(await res.json()).toStrictEqual({ code: 1 });
    });
  });

  it("stays quiet at startup when a secret is configured", async () => {
    vi.stubEnv("NODE_ENV", "development");

    await loadMiddleware(TEST_CALLBACK_SECRET);

    expect(mockWarn).not.toHaveBeenCalled();
  });
});
