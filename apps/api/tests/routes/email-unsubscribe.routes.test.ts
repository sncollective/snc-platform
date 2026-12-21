import { describe, expect, it, vi } from "vitest";

import { EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX } from "../../src/middleware/rate-limit.js";
import { setupRouteTest } from "../helpers/route-test-factory.js";

// ── Service and Logger Mocks ──

const mockUnsubscribe = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };

// ── Test Context ──

// A public route: no auth middleware is mocked in, because none may be in the way.
const ctx = setupRouteTest({
  mockAuth: false,
  mockRole: false,
  mocks: () => {
    vi.doMock("../../src/services/email-unsubscribe.js", () => ({
      unsubscribeFromAllEmails: mockUnsubscribe,
    }));
    vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: mockLogger }));
  },
  mountRoute: async (app) => {
    const { emailUnsubscribeRoutes } = await import("../../src/routes/email-unsubscribe.routes.js");
    app.route("/api/email", emailUnsubscribeRoutes);
  },
  beforeEach: () => {
    mockUnsubscribe.mockResolvedValue({ ok: true, value: { userId: "user-1", subscriberId: null, applied: true } });
    mockLogger.info.mockReset();
  },
});

// ── Request Helpers ──

// One client address per request by default, so no case spends another's rate-limit budget.
// Signed-token shape, so the GET route forwards it: a base64url payload and a 43-character signature.
const TOKEN = `eyJ2IjoxLCJ1aWQiOiJ1c2VyLTEifQ.${`sig-nature_${"x".repeat(32)}`}`;
const PAGE_URL = "http://localhost:3080/unsubscribe";
let requestIp = 0;

const nextIp = (): string => {
  requestIp += 1;
  return `203.0.113.${requestIp % 250 + 1}`;
};

interface RequestOptions {
  readonly clientIp?: string;
  readonly contentType?: string;
}

const postJson = (body: unknown, options: RequestOptions = {}) =>
  ctx.app.request("/api/email/unsubscribe", {
    method: "POST",
    headers: {
      "Content-Type": options.contentType ?? "application/json",
      "X-Forwarded-For": options.clientIp ?? nextIp(),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const postOneClick = (
  queryString = `?token=${TOKEN}`,
  body = "List-Unsubscribe=One-Click",
  clientIp?: string,
) =>
  ctx.app.request(`/api/email/unsubscribe${queryString}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Forwarded-For": clientIp ?? nextIp(),
    },
    body,
  });

const get = (queryString = "") =>
  ctx.app.request(`/api/email/unsubscribe${queryString}`, {
    headers: { "X-Forwarded-For": nextIp() },
  });

// ── Tests ──

describe("POST /api/email/unsubscribe", () => {
  it("unsubscribes from a JSON body with the token, as the web page posts it", async () => {
    const res = await postJson({ token: TOKEN });

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(mockUnsubscribe).toHaveBeenCalledWith(TOKEN, "web_unsubscribe");
  });

  it("unsubscribes from an RFC 8058 one-click request: the token in the query string", async () => {
    const res = await postOneClick();

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(mockUnsubscribe).toHaveBeenCalledWith(TOKEN, "one_click_unsubscribe");
  });

  it("ignores extra form fields and a charset parameter, as RFC 8058 says a receiver must", async () => {
    const res = await postOneClick(
      `?token=${TOKEN}`,
      "List-Unsubscribe=One-Click&User-Agent=Mail&List-Unsubscribe=One-Click",
    );
    expect(res.status).toBe(200);

    const withCharset = await ctx.app.request(`/api/email/unsubscribe?token=${TOKEN}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Forwarded-For": nextIp(),
      },
      body: "List-Unsubscribe=One-Click",
    });
    expect(withCharset.status).toBe(200);
    expect(mockUnsubscribe).toHaveBeenLastCalledWith(TOKEN, "one_click_unsubscribe");
  });

  it("takes the one-click token from the query string only: a body token is not one", async () => {
    const res = await postOneClick("", `List-Unsubscribe=One-Click&token=${TOKEN}`);

    expect(res.status).toBe(400);
    expect(mockUnsubscribe).not.toHaveBeenCalled();
  });

  it.each([
    ["a form body without List-Unsubscribe=One-Click", () => postOneClick(`?token=${TOKEN}`, "List-Unsubscribe=No")],
    ["an empty form body", () => postOneClick(`?token=${TOKEN}`, "")],
    ["a form body that is not a field list", () => postOneClick(`?token=${TOKEN}`, "List-Unsubscribe")],
    ["a one-click request with no token in the query string", () => postOneClick("")],
    ["a one-click request with an empty token", () => postOneClick("?token=")],
    ["a JSON body without a token", () => postJson({})],
    ["a JSON body with an empty token", () => postJson({ token: "" })],
    ["a JSON body that is not an object", () => postJson([TOKEN])],
    ["a JSON body that is not JSON", () => postJson("{not json")],
    ["a form body sent as JSON", () => postJson("List-Unsubscribe=One-Click")],
    ["a JSON body sent with no content type", () =>
      ctx.app.request(`/api/email/unsubscribe?token=${TOKEN}`, {
        method: "POST",
        headers: { "X-Forwarded-For": nextIp() },
        body: JSON.stringify({ token: TOKEN }),
      })],
    ["a JSON body sent as text/plain", () => postJson({ token: TOKEN }, { contentType: "text/plain" })],
    ["a multipart body", () =>
      ctx.app.request(`/api/email/unsubscribe?token=${TOKEN}`, {
        method: "POST",
        headers: { "Content-Type": "multipart/form-data; boundary=x", "X-Forwarded-For": nextIp() },
        body: "--x\r\nList-Unsubscribe=One-Click\r\n--x--",
      })],
    ["no body at all", () =>
      ctx.app.request("/api/email/unsubscribe", {
        method: "POST",
        headers: { "X-Forwarded-For": nextIp() },
      })],
  ])("answers %s with 400 VALIDATION_ERROR and touches nothing", async (_name, request) => {
    const res = await request();

    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    // The refusal names the field, never the submitted value.
    expect(JSON.stringify(body)).not.toContain(TOKEN);
    expect(mockUnsubscribe).not.toHaveBeenCalled();
  });

  it("names the offending field in the documented error envelope", async () => {
    const form = await postOneClick(`?token=${TOKEN}`, "List-Unsubscribe=No");
    expect(await form.json()).toStrictEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: [{ path: ["List-Unsubscribe"], message: "Invalid value" }],
      },
    });

    const json = await postJson({});
    expect(await json.json()).toStrictEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: [{ path: ["token"], message: "Invalid value" }],
      },
    });
  });

  it("answers a refused token with the service's 400 and does not say which check failed", async () => {
    // Imported inside the test so the class shares the app's module registry: errorHandler
    // maps an AppError by `instanceof`.
    const { InvalidUnsubscribeTokenError } = await import("../../src/lib/unsubscribe-token.js");
    mockUnsubscribe.mockResolvedValue({
      ok: false,
      error: new InvalidUnsubscribeTokenError("expired"),
    });

    const res = await postJson({ token: TOKEN });

    expect(res.status).toBe(400);
    expect(await res.json()).toStrictEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid or expired unsubscribe link" },
    });
  });

  it("answers 200 the same way when the service found nothing to change", async () => {
    mockUnsubscribe.mockResolvedValue({ ok: true, value: { userId: "user-1", subscriberId: null, applied: false } });

    const res = await postJson({ token: TOKEN });

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
  });

  it("audits the unsubscribe by user id and source, and never logs the token", async () => {
    await postOneClick(undefined, undefined, "203.0.113.5");

    expect(mockLogger.info).toHaveBeenCalledWith(
      { event: "email_unsubscribe", userId: "user-1", subscriberId: null, source: "one_click_unsubscribe", applied: true, ip: "203.0.113.5" },
      "Email unsubscribe",
    );
    expect(JSON.stringify(mockLogger.info.mock.calls)).not.toContain(TOKEN);
  });

  it("audits a refused token by its fixed reason, and never logs the token", async () => {
    const { InvalidUnsubscribeTokenError } = await import("../../src/lib/unsubscribe-token.js");
    mockUnsubscribe.mockResolvedValue({
      ok: false,
      error: new InvalidUnsubscribeTokenError("tampered"),
    });

    await postJson({ token: TOKEN }, { clientIp: "203.0.113.6" });

    expect(mockLogger.info).toHaveBeenCalledWith(
      { event: "email_unsubscribe_rejected", reason: "tampered", source: "web_unsubscribe", ip: "203.0.113.6" },
      "Unsubscribe token refused",
    );
    expect(JSON.stringify(mockLogger.info.mock.calls)).not.toContain(TOKEN);
  });
});

describe("GET /api/email/unsubscribe", () => {
  it("forwards a token to the confirmation page without unsubscribing", async () => {
    const res = await get(`?token=${TOKEN}`);

    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`${PAGE_URL}?token=${TOKEN}`);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(mockUnsubscribe).not.toHaveBeenCalled();
  });

  it("forwards to the page without a query when the token is missing", async () => {
    const res = await get();

    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(PAGE_URL);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(mockUnsubscribe).not.toHaveBeenCalled();
  });

  it.each([
    ["a header line break", `abc.def%0D%0ALocation:%20https://evil.example`],
    ["a path traversal", `../../admin`],
    ["a second query parameter", `abc.def&next=https://evil.example`],
    ["a fragment", `abc.def#x`],
    ["an empty value", ""],
    ["not base64url", `not+base64/=`],
    ["a wrong-length signature", `abc.signatureshorterthanfortythreecharacters`],
  ])("drops %s from the redirect rather than reflecting it", async (_name, token) => {
    const res = await get(`?token=${token}`);

    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(PAGE_URL);
    expect(res.headers.get("Location")).not.toContain("evil.example");
    expect(mockUnsubscribe).not.toHaveBeenCalled();
  });
});

describe("rate limit", () => {
  it(`allows ${EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX} requests a minute per client address, then answers 429`, async () => {
    const ip = "198.51.100.77";
    const send = () =>
      ctx.app.request("/api/email/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
        body: JSON.stringify({ token: TOKEN }),
      });

    for (let attempt = 1; attempt <= EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX; attempt++) {
      expect((await send()).status).toBe(200);
    }
    const refused = await send();

    expect(refused.status).toBe(429);
    expect(refused.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(await refused.json()).toMatchObject({ error: { code: "RATE_LIMIT_EXCEEDED" } });
    expect(mockUnsubscribe).toHaveBeenCalledTimes(EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX);
  });

  it("counts GET and POST against the same budget, so prefetching cannot be used to flood", async () => {
    const ip = "198.51.100.78";
    const headers = { "X-Forwarded-For": ip };

    for (let attempt = 1; attempt < EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX; attempt++) {
      expect((await ctx.app.request("/api/email/unsubscribe", { headers })).status).toBe(303);
    }
    // One request of budget left: the next one passes, the one after is refused.
    expect(
      (
        await ctx.app.request("/api/email/unsubscribe", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ token: TOKEN }),
        })
      ).status,
    ).toBe(200);
    expect((await ctx.app.request("/api/email/unsubscribe", { headers })).status).toBe(429);
  });
});
