import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Hono } from "hono";

import {
  CHAT_REST_RATE_LIMIT_MAX,
  E2E_AUTH_RATE_LIMIT_MAX,
  E2E_SRS_CALLBACK_RATE_LIMIT_MAX,
  EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX,
  GENERAL_AUTH_RATE_LIMIT_MAX,
  getAuthStrictRateLimitMax,
  getScopedRateLimitMax,
  getSrsCallbackRateLimitMax,
  INVITE_LOOKUP_RATE_LIMIT_MAX,
  INVITE_MUTATION_RATE_LIMIT_MAX,
  OAUTH_CALLBACK_RATE_LIMIT_MAX,
  OAUTH_START_RATE_LIMIT_MAX,
  rateLimiter,
  SRS_CALLBACK_RATE_LIMIT_MAX,
  STRICT_AUTH_RATE_LIMIT_MAX,
  UPLOAD_RATE_LIMIT_MAX,
} from "../../src/middleware/rate-limit.js";
import { errorHandler } from "../../src/middleware/error-handler.js";

// ── Setup ──

const createTestApp = (options = { windowMs: 60_000, max: 3 }): Hono => {
  const app = new Hono();
  app.onError(errorHandler);
  app.use("*", rateLimiter(options));
  app.get("/test", (c) => c.json({ ok: true }));
  return app;
};

describe("getAuthStrictRateLimitMax", () => {
  it("keeps default/production auth endpoints at max 10", () => {
    expect(
      getAuthStrictRateLimitMax({ AUTH_RATE_LIMIT_PROFILE: "strict" }),
    ).toBe(STRICT_AUTH_RATE_LIMIT_MAX);
    expect(STRICT_AUTH_RATE_LIMIT_MAX).toBe(10);
  });

  it("relaxes auth endpoints only for the explicit e2e profile", () => {
    expect(
      getAuthStrictRateLimitMax({ AUTH_RATE_LIMIT_PROFILE: "e2e" }),
    ).toBe(E2E_AUTH_RATE_LIMIT_MAX);
    expect(E2E_AUTH_RATE_LIMIT_MAX).toBeGreaterThan(STRICT_AUTH_RATE_LIMIT_MAX);
  });
});

describe("getSrsCallbackRateLimitMax", () => {
  it("keeps default/production SRS callbacks bounded", () => {
    expect(
      getSrsCallbackRateLimitMax({ TEST_CONTROL_PROFILE: "disabled" }),
    ).toBe(SRS_CALLBACK_RATE_LIMIT_MAX);
    expect(SRS_CALLBACK_RATE_LIMIT_MAX).toBe(30);
  });

  it("relaxes SRS callbacks only for the explicit e2e test-control profile", () => {
    expect(
      getSrsCallbackRateLimitMax({ TEST_CONTROL_PROFILE: "e2e" }),
    ).toBe(E2E_SRS_CALLBACK_RATE_LIMIT_MAX);
    expect(E2E_SRS_CALLBACK_RATE_LIMIT_MAX).toBeGreaterThan(SRS_CALLBACK_RATE_LIMIT_MAX);
  });
});

describe("getScopedRateLimitMax", () => {
  const scopedCaps = [
    ["general auth", GENERAL_AUTH_RATE_LIMIT_MAX, 60],
    ["OAuth start", OAUTH_START_RATE_LIMIT_MAX, 10],
    ["OAuth callback", OAUTH_CALLBACK_RATE_LIMIT_MAX, 60],
    ["upload", UPLOAD_RATE_LIMIT_MAX, 300],
    ["chat REST", CHAT_REST_RATE_LIMIT_MAX, 120],
    ["invite lookup", INVITE_LOOKUP_RATE_LIMIT_MAX, 30],
    ["invite mutation", INVITE_MUTATION_RATE_LIMIT_MAX, 10],
    ["email unsubscribe", EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX, 30],
  ] as const;

  it.each(scopedCaps)("keeps the %s limiter at its documented strict cap", (_name, cap, strict) => {
    expect(cap).toBe(strict);
    expect(getScopedRateLimitMax({ AUTH_RATE_LIMIT_PROFILE: "strict" }, cap)).toBe(strict);
  });

  it.each(scopedCaps)("relaxes the %s limiter only under the explicit e2e profile", (_name, cap) => {
    expect(E2E_AUTH_RATE_LIMIT_MAX).toBe(1_000);
    expect(getScopedRateLimitMax({ AUTH_RATE_LIMIT_PROFILE: "e2e" }, cap)).toBe(
      E2E_AUTH_RATE_LIMIT_MAX,
    );
  });
});

describe("rateLimiter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows requests under the limit", async () => {
    const app = createTestApp();

    const res = await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });

    expect(res.status).toBe(200);
  });

  it("allows exactly max requests in the window", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 3 });

    for (let i = 0; i < 3; i++) {
      const res = await app.request("/test", {
        headers: { "x-forwarded-for": "1.2.3.4" },
      });
      expect(res.status).toBe(200);
    }
  });

  it("rejects requests exceeding the limit with 429", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 2 });

    // Use up the limit
    for (let i = 0; i < 2; i++) {
      await app.request("/test", {
        headers: { "x-forwarded-for": "1.2.3.4" },
      });
    }

    const res = await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });

    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error.code).toBe("RATE_LIMIT_EXCEEDED");
  });

  it("includes Retry-After header on 429 response", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 1 });

    await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });

    // Advance 30 seconds
    vi.advanceTimersByTime(30_000);

    const res = await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("30");
  });

  it("resets after the window expires", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 1 });

    await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });

    // Advance past the window
    vi.advanceTimersByTime(61_000);

    const res = await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });

    expect(res.status).toBe(200);
  });

  it("tracks clients independently by IP", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 1 });

    await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });

    // Different IP should still be allowed
    const res = await app.request("/test", {
      headers: { "x-forwarded-for": "5.6.7.8" },
    });

    expect(res.status).toBe(200);
  });

  it("uses x-real-ip when x-forwarded-for is absent", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 1 });

    await app.request("/test", {
      headers: { "x-real-ip": "10.0.0.1" },
    });

    const res = await app.request("/test", {
      headers: { "x-real-ip": "10.0.0.1" },
    });

    expect(res.status).toBe(429);
  });

  it("enforces the default strict auth cap at 10 requests", async () => {
    const app = createTestApp({
      windowMs: 60_000,
      max: getAuthStrictRateLimitMax({ AUTH_RATE_LIMIT_PROFILE: "strict" }),
    });

    for (let i = 0; i < STRICT_AUTH_RATE_LIMIT_MAX; i++) {
      const res = await app.request("/test", {
        headers: { "x-forwarded-for": "1.2.3.4" },
      });
      expect(res.status).toBe(200);
    }

    const res = await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });

    expect(res.status).toBe(429);
  });

  it("allows normal e2e auth setup cadence under the explicit e2e profile", async () => {
    const app = createTestApp({
      windowMs: 60_000,
      max: getAuthStrictRateLimitMax({ AUTH_RATE_LIMIT_PROFILE: "e2e" }),
    });

    for (let i = 0; i < STRICT_AUTH_RATE_LIMIT_MAX + 1; i++) {
      const res = await app.request("/test", {
        headers: { "x-forwarded-for": "1.2.3.4" },
      });
      expect(res.status).toBe(200);
    }
  });

  it("keys the bucket on the rightmost x-forwarded-for value a caller cannot choose", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 1 });

    // Both requests arrive through the same proxy hop. Keying on the first value
    // would hand the caller a fresh bucket per request.
    const first = await app.request("/test", {
      headers: { "x-forwarded-for": "attacker-a, 203.0.113.10" },
    });
    const second = await app.request("/test", {
      headers: { "x-forwarded-for": "attacker-b, 203.0.113.10" },
    });

    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
  });

  it("keeps independent buckets for distinct rightmost addresses", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 1 });

    const first = await app.request("/test", {
      headers: { "x-forwarded-for": "spoofed, 203.0.113.10" },
    });
    const second = await app.request("/test", {
      headers: { "x-forwarded-for": "spoofed, 203.0.113.11" },
    });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
  });

  it("ignores empty x-forwarded-for elements and trims the selected address", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 1 });

    const first = await app.request("/test", {
      headers: { "x-forwarded-for": " 203.0.113.10 , ," },
    });
    const second = await app.request("/test", {
      headers: { "x-forwarded-for": " ,203.0.113.10" },
    });

    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
  });

  it("falls back to a trimmed x-real-ip only when x-forwarded-for has no usable value", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 1 });

    const viaRealIp = await app.request("/test", {
      headers: { "x-forwarded-for": " , ,", "x-real-ip": " 10.0.0.1 " },
    });
    const sameRealIp = await app.request("/test", {
      headers: { "x-real-ip": "10.0.0.1" },
    });

    expect(viaRealIp.status).toBe(200);
    expect(sameRealIp.status).toBe(429);

    // A usable x-forwarded-for value takes precedence over x-real-ip.
    const forwarded = await app.request("/test", {
      headers: { "x-forwarded-for": "203.0.113.10", "x-real-ip": "10.0.0.1" },
    });

    expect(forwarded.status).toBe(200);
  });

  it("shares one fail-closed bucket between headerless requests", async () => {
    const app = createTestApp({ windowMs: 60_000, max: 1 });

    const first = await app.request("/test");
    const second = await app.request("/test");

    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
  });
});
