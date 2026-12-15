import { describe, it, expect, vi } from "vitest";

import { CURRENT_JOIN_CONSENT_TEXT_VERSION, CURRENT_NOTIFY_CONSENT_TEXT_VERSION } from "@snc/shared";

import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeMockUser } from "../helpers/auth-fixtures.js";

// ── Service Mocks ──

const mockSubscribe = vi.fn();
const mockUnsubscribe = vi.fn();

// ── Test Context ──

const ctx = setupRouteTest({
  defaultAuth: { user: makeMockUser(), roles: [] },
  mocks: () => {
    vi.doMock("../../src/services/notify-when-live.js", () => ({
      subscribeToChannel: mockSubscribe,
      unsubscribeFromChannel: mockUnsubscribe,
    }));
  },
  mountRoute: async (app) => {
    const { notifyRoutes } = await import("../../src/routes/notify.routes.js");
    app.route("/api/notify-when-live", notifyRoutes);
  },
  beforeEach: () => {
    mockSubscribe.mockResolvedValue({ ok: true, value: undefined });
    mockUnsubscribe.mockResolvedValue({ ok: true, value: undefined });
  },
});

const post = (body: unknown) =>
  ctx.app.request("/api/notify-when-live", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const validSubscribeBody = (channelId = "ch-1") => ({
  channelId,
  consent: true,
  consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
});

// ── Tests ──

describe("POST /api/notify-when-live", () => {
  it("subscribes an authenticated user with the current consent text version", async () => {
    const res = await post(validSubscribeBody());
    expect(res.status).toBe(200);
    expect(mockSubscribe).toHaveBeenCalledWith(
      ctx.auth.user!.id,
      "ch-1",
      expect.any(String),
      CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
    );
  });

  it("returns 401 when unauthenticated", async () => {
    ctx.auth.user = null;
    const res = await post(validSubscribeBody());
    expect(res.status).toBe(401);
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it("rejects without consent: true (validation)", async () => {
    const res = await post({ ...validSubscribeBody(), consent: false });
    expect(res.status).toBe(400);
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it("rejects a missing channelId", async () => {
    const res = await post({
      consent: true,
      consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
    });
    expect(res.status).toBe(400);
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it.each(["notify-email-contact-v0", "unregistered-consent-copy"])(
    "rejects stale or unknown consent text version %s",
    async (consentTextVersion) => {
      const res = await post({ ...validSubscribeBody(), consentTextVersion });
      const body = await res.json();

      expect(res.status).toBe(400);
      expect(body).toStrictEqual({
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: [{ path: ["consentTextVersion"], message: "Invalid value" }],
        },
      });
      expect(mockSubscribe).not.toHaveBeenCalled();
    },
  );

  it("rejects the registered join-surface consent text version", async () => {
    const res = await post({
      ...validSubscribeBody(),
      consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
    });
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toStrictEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: [{ path: ["consentTextVersion"], message: "Invalid value" }],
      },
    });
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it("rejects a missing consentTextVersion", async () => {
    const res = await post({ channelId: "ch-1", consent: true });

    expect(res.status).toBe(400);
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it("surfaces a NotFoundError from the service as 404", async () => {
    const { NotFoundError } = await import("@snc/shared");
    mockSubscribe.mockResolvedValue({ ok: false, error: new NotFoundError("Channel not found") });
    const res = await post(validSubscribeBody("missing"));
    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/notify-when-live/:channelId", () => {
  it("unsubscribes an authenticated user", async () => {
    const res = await ctx.app.request("/api/notify-when-live/ch-1", { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(mockUnsubscribe).toHaveBeenCalledWith(ctx.auth.user!.id, "ch-1");
  });

  it("returns 401 when unauthenticated", async () => {
    ctx.auth.user = null;
    const res = await ctx.app.request("/api/notify-when-live/ch-1", { method: "DELETE" });
    expect(res.status).toBe(401);
    expect(mockUnsubscribe).not.toHaveBeenCalled();
  });
});
