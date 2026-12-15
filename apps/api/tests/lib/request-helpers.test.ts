import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";

import { errorHandler } from "../../src/middleware/error-handler.js";
import { getClientIp } from "../../src/lib/request-helpers.js";

// ── Direct callers ──

const app = new Hono();
app.get("/ip", (c) => c.json({ ip: getClientIp(c) }));

/** What `getClientIp` resolves for a request carrying `headers`. */
const clientIp = async (headers?: Record<string, string>): Promise<string | null> => {
  const res = await app.request("/ip", headers === undefined ? {} : { headers });
  return ((await res.json()) as { ip: string | null }).ip;
};

describe("getClientIp", () => {
  it("returns the rightmost non-empty x-forwarded-for value, never one the caller prepended", async () => {
    expect(
      await clientIp({
        "x-forwarded-for": "attacker-chosen, 203.0.113.7, 198.51.100.4",
      }),
    ).toBe("198.51.100.4");
    expect(await clientIp({ "x-forwarded-for": " 203.0.113.7 " })).toBe("203.0.113.7");
  });

  it("prefers a usable x-forwarded-for value over x-real-ip", async () => {
    expect(
      await clientIp({ "x-forwarded-for": "203.0.113.7", "x-real-ip": "192.0.2.9" }),
    ).toBe("203.0.113.7");
  });

  it("falls back to a trimmed x-real-ip only when x-forwarded-for has no usable value", async () => {
    expect(await clientIp({ "x-forwarded-for": " , ", "x-real-ip": " 192.0.2.9 " })).toBe(
      "192.0.2.9",
    );
    expect(await clientIp({ "x-real-ip": "192.0.2.9" })).toBe("192.0.2.9");
  });

  it("returns null when both headers are whitespace-only or absent", async () => {
    expect(await clientIp({ "x-forwarded-for": " , ,", "x-real-ip": "   " })).toBeNull();
    expect(await clientIp()).toBeNull();
  });
});

// ── Audit logging ──

const mockWarn = vi.fn();

describe("getClientIp in audit logging", () => {
  afterEach(() => {
    vi.resetModules();
  });

  it("logs the proxy-observed address on an auth failure, not the first forwarded value", async () => {
    vi.doMock("../../src/auth/auth.js", () => ({
      auth: { api: { getSession: vi.fn().mockResolvedValue(null) } },
    }));
    vi.doMock("../../src/logging/logger.js", () => ({
      rootLogger: { warn: mockWarn, info: vi.fn(), error: vi.fn(), debug: vi.fn() },
    }));
    const { requireAuth } = await import("../../src/middleware/require-auth.js");

    const protectedApp = new Hono();
    protectedApp.onError(errorHandler);
    protectedApp.get("/protected", requireAuth, (c) => c.text("ok"));

    const res = await protectedApp.request("/protected", {
      headers: { "x-forwarded-for": "spoofed-first-value, 203.0.113.7" },
    });

    expect(res.status).toBe(401);
    expect(mockWarn).toHaveBeenCalledWith(
      { event: "auth_failure", path: "/protected", method: "GET", ip: "203.0.113.7" },
      "Authentication failed — no valid session",
    );
  });
});
