import { describe, expect, it, vi } from "vitest";

import { PRIVACY_POLICY_VERSION } from "@snc/shared";

import { setupRouteTest } from "../helpers/route-test-factory.js";

// ── Service and Logger Mocks ──

const mockSubscribe = vi.fn();
const mockConfirm = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };

// ── Test Context ──

// A public router: no auth middleware is mocked in, because none may be in the way.
const ctx = setupRouteTest({
  mockAuth: false,
  mockRole: false,
  mocks: () => {
    vi.doMock("../../src/services/mailing-list.js", () => ({
      subscribeToMailingList: mockSubscribe,
      confirmMailingListSubscription: mockConfirm,
    }));
    vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: mockLogger }));
  },
  mountRoute: async (app) => {
    const { mailingListRoutes } = await import("../../src/routes/mailing-list.routes.js");
    app.route("/api/mailing-list", mailingListRoutes);
  },
  beforeEach: () => {
    mockSubscribe.mockResolvedValue({
      ok: true,
      value: { submitted: true, subscriberId: "sub-1", confirmationSent: true },
    });
    mockConfirm.mockResolvedValue({
      ok: true,
      value: { confirmed: true, transition: "activated" },
    });
    mockLogger.info.mockReset();
  },
});

// ── Request Helpers ──

const BODY = {
  name: "Jane Listener",
  email: "jane@example.com",
  consent: true,
  policyVersion: PRIVACY_POLICY_VERSION,
  consentTextVersion: "mailing-list-v1",
};
/** `sid` of the signed payload in `TOKEN`: the subscriber a verified link names. */
const SUBSCRIBER_ID = "sub-1";
const TOKEN = `eyJ2IjoxLCJzaWQiOiJzdWItMSJ9.${`sig-nature_${"x".repeat(32)}`}`;

// One client address per request by default, so no case spends another's rate-limit budget.
let requestIp = 0;
const nextIp = (): string => {
  requestIp += 1;
  return `203.0.113.${requestIp % 250 + 1}`;
};

const post = (path: string, body: unknown, clientIp?: string) =>
  ctx.app.request(`/api/mailing-list${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": clientIp ?? nextIp() },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

// ── Tests ──

describe("POST /api/mailing-list/subscribe", () => {
  it("answers 201 with the bare acknowledgement and hands the validated body to the service", async () => {
    const res = await post("/subscribe", BODY);

    expect(res.status).toBe(201);
    expect(await res.json()).toStrictEqual({ submitted: true });
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
    const [input, logger] = mockSubscribe.mock.calls[0]! as [typeof BODY, { info: unknown }];
    expect(input).toStrictEqual(BODY);
    expect(logger).toBe(mockLogger);
  });

  it("echoes nothing from the service outcome but `submitted`: no id, no send flag", async () => {
    const res = await post("/subscribe", BODY);

    expect(JSON.stringify(await res.json())).toBe('{"submitted":true}');
  });

  it("audits the request by subscriber id and outcome only: never the email, name or token", async () => {
    await post("/subscribe", BODY, "203.0.113.5");

    expect(mockLogger.info).toHaveBeenCalledWith(
      { event: "mailing_list_subscribe", subscriberId: "sub-1", confirmationSent: true, ip: "203.0.113.5" },
      "Mailing-list signup accepted",
    );
    expect(JSON.stringify(mockLogger.info.mock.calls)).not.toContain(BODY.email);
    expect(JSON.stringify(mockLogger.info.mock.calls)).not.toContain(BODY.name);
  });

  it.each([
    ["consent omitted", { ...BODY, consent: undefined }],
    ["consent false", { ...BODY, consent: false }],
    ["consent as the string true", { ...BODY, consent: "true" }],
    ["a stale policy version", { ...BODY, policyVersion: "2026-12-20" }],
    ["a policy version that is omitted", { ...BODY, policyVersion: undefined }],
    ["another surface's consent text version", { ...BODY, consentTextVersion: "join-email-contact-v1" }],
    ["an empty name", { ...BODY, name: "" }],
    ["an invalid email", { ...BODY, email: "not-an-email" }],
    ["an empty body", ""],
    ["a body that is not JSON", "{not json"],
    ["a body that is an array", [BODY]],
  ])("answers %s with 400 VALIDATION_ERROR before the service is consulted", async (_name, body) => {
    const res = await post("/subscribe", body);

    expect(res.status).toBe(400);
    const error = (await res.json()).error;
    expect(error.code).toBe("VALIDATION_ERROR");
    // The refusal names fields, never the submitted values.
    expect(JSON.stringify(error)).not.toContain(BODY.email);
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it("names the offending field in the documented error envelope", async () => {
    const res = await post("/subscribe", { ...BODY, consent: false });

    expect(await res.json()).toStrictEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: [{ path: ["consent"], message: "Invalid value" }],
      },
    });
  });

  it("returns the service's error envelope when the transaction fails", async () => {
    // Imported inside the test so the class shares the app's module registry.
    const { AppError } = await import("@snc/shared");
    mockSubscribe.mockResolvedValueOnce({
      ok: false,
      error: new AppError("INTERNAL_ERROR", "Signup could not be recorded", 500),
    });

    const res = await post("/subscribe", BODY);

    expect(res.status).toBe(500);
    expect(await res.json()).toStrictEqual({
      error: { code: "INTERNAL_ERROR", message: "Signup could not be recorded" },
    });
    expect(mockLogger.info).not.toHaveBeenCalled();
  });

  it("allows 5 signups a minute per client address, then answers 429", async () => {
    // Read from the route module the app was built from, so the test and the limiter agree.
    const { MAILING_LIST_SUBSCRIBE_RATE_LIMIT_MAX } = await import("../../src/routes/mailing-list.routes.js");
    expect(MAILING_LIST_SUBSCRIBE_RATE_LIMIT_MAX).toBe(5);
    const ip = "198.51.100.77";
    const send = () => post("/subscribe", BODY, ip);

    for (let attempt = 1; attempt <= MAILING_LIST_SUBSCRIBE_RATE_LIMIT_MAX; attempt++) {
      expect((await send()).status).toBe(201);
    }
    const refused = await send();

    expect(refused.status).toBe(429);
    expect(refused.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(await refused.json()).toMatchObject({ error: { code: "RATE_LIMIT_EXCEEDED" } });
    expect(mockSubscribe).toHaveBeenCalledTimes(MAILING_LIST_SUBSCRIBE_RATE_LIMIT_MAX);
  });

  it("is not reachable by GET: nothing here can be triggered by a link fetch", async () => {
    const res = await ctx.app.request(`/api/mailing-list/subscribe?email=${encodeURIComponent(BODY.email)}`, {
      headers: { "X-Forwarded-For": nextIp() },
    });

    expect(res.status).toBe(404);
    expect(mockSubscribe).not.toHaveBeenCalled();
  });
});

describe("POST /api/mailing-list/confirm", () => {
  it("confirms with the token, as the confirmation page posts it, and answers no-store", async () => {
    const res = await post("/confirm", { token: TOKEN });

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({ confirmed: true });
    expect(mockConfirm).toHaveBeenCalledWith(TOKEN, mockLogger);
  });

  it("echoes nothing from the service outcome but `confirmed`", async () => {
    const res = await post("/confirm", { token: TOKEN });

    expect(JSON.stringify(await res.json())).toBe('{"confirmed":true}');
  });

  it("answers a refused token with the service's uniform 400, without saying which check failed", async () => {
    // Imported inside the test so the class shares the app's module registry: errorHandler
    // maps an AppError by `instanceof`.
    const { InvalidMailingListConfirmTokenError } = await import("../../src/lib/mailing-list-confirm-token.js");
    mockConfirm.mockResolvedValueOnce({ ok: false, error: new InvalidMailingListConfirmTokenError("superseded", SUBSCRIBER_ID) });

    const res = await post("/confirm", { token: TOKEN });

    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid or expired confirmation link" },
    });
    // One refusal log per request, here: the reason is a fixed word, the subscriber id is an
    // id the error carries, and the token itself is never logged.
    expect(mockLogger.info).toHaveBeenCalledTimes(1);
    expect(mockLogger.info).toHaveBeenCalledWith(
      { event: "mailing_list_confirm_rejected", reason: "superseded", subscriberId: SUBSCRIBER_ID, ip: expect.any(String) },
      "Mailing-list confirmation token refused",
    );
    expect(JSON.stringify(mockLogger.info.mock.calls)).not.toContain(TOKEN);
  });

  it.each([
    ["an empty token", { token: "" }],
    ["a missing token", {}],
    ["a token over 2048 characters", { token: "a".repeat(2049) }],
    ["a body that is not JSON", "{not json"],
  ])("answers %s with 400 VALIDATION_ERROR before the service is consulted", async (_name, body) => {
    const res = await post("/confirm", body);

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it("allows 20 attempts a minute per client address, then answers 429", async () => {
    const { MAILING_LIST_CONFIRM_RATE_LIMIT_MAX } = await import("../../src/routes/mailing-list.routes.js");
    expect(MAILING_LIST_CONFIRM_RATE_LIMIT_MAX).toBe(20);
    const ip = "198.51.100.78";
    const send = () => post("/confirm", { token: TOKEN }, ip);

    for (let attempt = 1; attempt <= MAILING_LIST_CONFIRM_RATE_LIMIT_MAX; attempt++) {
      expect((await send()).status).toBe(200);
    }
    expect((await send()).status).toBe(429);
    expect(mockConfirm).toHaveBeenCalledTimes(MAILING_LIST_CONFIRM_RATE_LIMIT_MAX);
  });

  it("has no GET: a mail scanner fetching the confirmation link confirms nothing", async () => {
    const res = await ctx.app.request(`/api/mailing-list/confirm?token=${encodeURIComponent(TOKEN)}`, {
      headers: { "X-Forwarded-For": nextIp() },
    });

    expect(res.status).toBe(404);
    expect(mockConfirm).not.toHaveBeenCalled();
  });
});
