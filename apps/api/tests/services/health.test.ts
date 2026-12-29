import type { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  checkReadiness,
  DEFAULT_READINESS_TIMEOUT_MS,
} from "../../src/services/health.js";

const mockCheckReadiness = vi.fn();

const buildApp = async (): Promise<Hono> => {
  vi.doMock("../../src/services/health.js", () => ({
    checkReadiness: mockCheckReadiness,
  }));
  const { app } = await import("../../src/app.js");
  return app;
};

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
  vi.doUnmock("../../src/services/health.js");
});

describe("checkReadiness", () => {
  it("reports ok and clears its timer when the database probe succeeds", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await expect(checkReadiness(async () => undefined)).resolves.toStrictEqual({
      status: "ok",
      checks: { database: "ok" },
    });

    expect(clearTimeoutSpy).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports an unavailable database without exposing failure details", async () => {
    const internalDetail = "postgres://user:secret@db.internal:5432/platform";

    const result = await checkReadiness(async () => {
      throw new Error(internalDetail);
    });

    expect(result).toStrictEqual({ status: "unavailable", checks: { database: "error" } });
    expect(JSON.stringify(result)).not.toContain(internalDetail);
  });

  it("times out cleanly and consumes a late probe rejection", async () => {
    vi.useFakeTimers();
    let rejectProbe!: (error: Error) => void;
    const slowProbe = new Promise<never>((_, reject) => {
      rejectProbe = reject;
    });

    const readiness = checkReadiness(() => slowProbe);
    await vi.advanceTimersByTimeAsync(DEFAULT_READINESS_TIMEOUT_MS);

    await expect(readiness).resolves.toStrictEqual({
      status: "unavailable",
      checks: { database: "error" },
    });
    expect(vi.getTimerCount()).toBe(0);

    const unhandledRejection = vi.fn();
    process.on("unhandledRejection", unhandledRejection);
    try {
      rejectProbe(new Error("late private database failure"));
      vi.useRealTimers();
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(unhandledRejection).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", unhandledRejection);
      vi.useRealTimers();
    }
  });
});

describe("database readiness routes", () => {
  it("returns 200 and no-store at both aliases when PostgreSQL is ready", async () => {
    mockCheckReadiness.mockResolvedValue({ status: "ok", checks: { database: "ok" } });
    const app = await buildApp();

    for (const path of ["/health/ready", "/api/health/ready"]) {
      const response = await app.request(path);

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toStrictEqual({ status: "ok", checks: { database: "ok" } });
    }
    expect(mockCheckReadiness).toHaveBeenCalledTimes(2);
  });

  it("returns the exact sanitized 503 response and no-store at both aliases", async () => {
    mockCheckReadiness.mockResolvedValue({
      status: "unavailable",
      checks: { database: "error" },
    });
    const app = await buildApp();

    for (const path of ["/health/ready", "/api/health/ready"]) {
      const response = await app.request(path);

      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toStrictEqual({
        status: "unavailable",
        checks: { database: "error" },
      });
    }
    expect(mockCheckReadiness).toHaveBeenCalledTimes(2);
  });
});
