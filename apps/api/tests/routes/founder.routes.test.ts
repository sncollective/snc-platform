import { describe, it, expect, vi } from "vitest";

import { setupRouteTest } from "../helpers/route-test-factory.js";

// ── Service Mocks ──

const mockGetFounderConfig = vi.fn();
const mockGetMyFounderStatus = vi.fn();
const mockUpdateMyFounderPreference = vi.fn();
const mockListAdminFounders = vi.fn();

const CONFIG = {
  enabled: true,
  minAmountCents: 100,
  maxAmountCents: 10_000_000,
  monthlyPresetsCents: [500, 1000, 2500],
  oneTimePresetsCents: [1000, 2500, 5000],
  preferenceOptions: [{ key: "other", label: "Other", description: "Tell us." }],
};

const json = (method: string, body?: unknown) => ({
  method,
  headers: { "Content-Type": "application/json" },
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

// ── Test Setup ──

const ctx = setupRouteTest({
  mockRole: true,
  mocks: () => {
    vi.doMock("../../src/services/founder-supporter.js", () => ({
      getFounderConfig: mockGetFounderConfig,
      getMyFounderStatus: mockGetMyFounderStatus,
      updateMyFounderPreference: mockUpdateMyFounderPreference,
      listAdminFounders: mockListAdminFounders,
    }));
  },
  mountRoute: async (app) => {
    const { founderConfigRoutes, meFounderRoutes, adminFounderRoutes } = await import("../../src/routes/founder.routes.js");
    app.route("/api/subscriptions", founderConfigRoutes);
    app.route("/api/me/founder", meFounderRoutes);
    app.route("/api/admin/founders", adminFounderRoutes);
  },
  beforeEach: () => {
    mockGetFounderConfig.mockReturnValue(CONFIG);
    mockGetMyFounderStatus.mockResolvedValue({
      ok: true,
      value: { isFounder: false, founderSince: null, preference: null, contributions: [], matchedContribution: null },
    });
    mockUpdateMyFounderPreference.mockResolvedValue({
      ok: true,
      value: { option: "artists_repertoire", otherText: null, isListed: true },
    });
    mockListAdminFounders.mockResolvedValue({
      ok: true,
      value: { totalFounders: 0, preferenceCounts: [], otherWriteIns: [], items: [], nextCursor: null },
    });
  },
});

// ── Tests ──

describe("GET /api/subscriptions/founder/config", () => {
  it("returns the Founder configuration, including when it is disabled", async () => {
    const res = await ctx.app.request("/api/subscriptions/founder/config");
    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual(CONFIG);

    mockGetFounderConfig.mockReturnValue({ ...CONFIG, enabled: false });
    const disabled = await ctx.app.request("/api/subscriptions/founder/config");
    expect(disabled.status).toBe(200);
    expect((await disabled.json()).enabled).toBe(false);
  });

  it("needs no session", async () => {
    ctx.auth.user = null;
    expect((await ctx.app.request("/api/subscriptions/founder/config")).status).toBe(200);
  });
});

describe("GET /api/me/founder", () => {
  it("returns 401 without a session", async () => {
    ctx.auth.user = null;

    const res = await ctx.app.request("/api/me/founder");

    expect(res.status).toBe(401);
    expect(mockGetMyFounderStatus).not.toHaveBeenCalled();
  });

  it("returns the caller's Founder status and passes the session id through", async () => {
    const user = ctx.auth.user!;
    const status = {
      isFounder: true,
      founderSince: "2026-12-21T00:00:00.000Z",
      preference: { option: "other", otherText: "Jazz", isListed: true },
      contributions: [],
      matchedContribution: { id: "fnd_1", cadence: "monthly", amountCents: 1500, currency: "usd", status: "active", stripeCheckoutSessionId: "cs_1", createdAt: "2026-12-21T00:00:00.000Z" },
    };
    mockGetMyFounderStatus.mockResolvedValue({ ok: true, value: status });

    const res = await ctx.app.request("/api/me/founder?sessionId=cs_1");
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toStrictEqual(status);
    expect(mockGetMyFounderStatus).toHaveBeenCalledWith(user.id, "cs_1");
  });

  it("omits the session id when none is given and refuses an empty one", async () => {
    await ctx.app.request("/api/me/founder");
    expect(mockGetMyFounderStatus).toHaveBeenCalledWith(ctx.auth.user!.id, undefined);

    const res = await ctx.app.request("/api/me/founder?sessionId=");
    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/me/founder/preference", () => {
  it("returns 401 without a session", async () => {
    ctx.auth.user = null;

    const res = await ctx.app.request("/api/me/founder/preference", json("PATCH", { option: "other", otherText: "Jazz" }));

    expect(res.status).toBe(401);
    expect(mockUpdateMyFounderPreference).not.toHaveBeenCalled();
  });

  it("stores a normalized preference and returns it in read shape", async () => {
    const res = await ctx.app.request("/api/me/founder/preference", json("PATCH", { option: "other", otherText: "  Jazz  " }));

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ preference: { option: "artists_repertoire", otherText: null, isListed: true } });
    expect(mockUpdateMyFounderPreference).toHaveBeenCalledWith(ctx.auth.user!.id, { option: "other", otherText: "Jazz" });
  });

  it("refuses an other option without text", async () => {
    const res = await ctx.app.request("/api/me/founder/preference", json("PATCH", { option: "other", otherText: "  " }));

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    expect(mockUpdateMyFounderPreference).not.toHaveBeenCalled();
  });

  it("answers 403 NOT_A_FOUNDER for a non-founder", async () => {
    const { AppError } = await import("@snc/shared");
    mockUpdateMyFounderPreference.mockResolvedValue({
      ok: false,
      error: new AppError("NOT_A_FOUNDER", "Only Founder supporters can update this preference", 403),
    });

    const res = await ctx.app.request("/api/me/founder/preference", json("PATCH", { option: "other", otherText: "Jazz" }));

    expect(res.status).toBe(403);
    expect(await res.json()).toStrictEqual({
      error: { code: "NOT_A_FOUNDER", message: "Only Founder supporters can update this preference" },
    });
  });
});

describe("GET /api/admin/founders", () => {
  it("returns 401 without a session", async () => {
    ctx.auth.user = null;

    const res = await ctx.app.request("/api/admin/founders");

    expect(res.status).toBe(401);
    expect(mockListAdminFounders).not.toHaveBeenCalled();
  });

  it("returns 403 for a signed-in non-admin", async () => {
    ctx.auth.roles = [];

    const res = await ctx.app.request("/api/admin/founders");

    expect(res.status).toBe(403);
    expect(mockListAdminFounders).not.toHaveBeenCalled();
  });

  it("returns the listing for an admin, with the validated query", async () => {
    ctx.auth.roles = ["admin"];
    const page = {
      totalFounders: 1,
      preferenceCounts: [{ key: "other", label: "Other", count: 1 }],
      otherWriteIns: [],
      items: [],
      nextCursor: "abc",
    };
    mockListAdminFounders.mockResolvedValue({ ok: true, value: page });

    const res = await ctx.app.request("/api/admin/founders?limit=10");
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toStrictEqual(page);
    expect(mockListAdminFounders).toHaveBeenCalledWith({ limit: 10 });
  });

  it("answers 400 for a malformed cursor or an out-of-range limit", async () => {
    const { ValidationError } = await import("@snc/shared");
    ctx.auth.roles = ["admin"];
    // The service throws ValidationError from the cursor decoder rather than returning it.
    mockListAdminFounders.mockRejectedValue(new ValidationError("Invalid cursor"));

    const badCursor = await ctx.app.request("/api/admin/founders?cursor=nope");
    expect(badCursor.status).toBe(400);
    expect(await badCursor.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });

    expect((await ctx.app.request("/api/admin/founders?limit=101")).status).toBe(400);
  });
});
