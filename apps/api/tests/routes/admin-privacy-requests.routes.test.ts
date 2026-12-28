import { describe, expect, it, vi } from "vitest";

import { setupRouteTest } from "../helpers/route-test-factory.js";

const mockList = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const REQUEST_ID = "0b0f6a1e-7c3d-4e2f-9a8b-1c2d3e4f5a6b";
const REQUEST = {
  id: REQUEST_ID,
  subjectHash: "a".repeat(64),
  hashVersion: 1,
  userId: null,
  requestType: "access",
  jurisdiction: "co_cpa",
  source: "email_admin",
  status: "received",
  receivedAt: "2026-01-01T00:00:00.000Z",
  dueAt: "2026-02-15T00:00:00.000Z",
  completedAt: null,
  appealedAt: null,
  appealDueAt: null,
  appealResolvedAt: null,
  resolutionSummary: null,
  handledByUserId: "user_test123",
  exportDayUtc: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const ctx = setupRouteTest({
  mocks: () => {
    vi.doMock("../../src/services/privacy-requests.js", () => ({
      listPrivacyRequests: mockList,
      createPrivacyRequest: mockCreate,
      updatePrivacyRequest: mockUpdate,
    }));
    vi.doMock("../../src/logging/logger.js", () => ({
      rootLogger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
    }));
  },
  mountRoute: async (app) => {
    const { adminPrivacyRequestRoutes } = await import("../../src/routes/admin-privacy-requests.routes.js");
    app.route("/api/admin/privacy-requests", adminPrivacyRequestRoutes);
  },
  beforeEach: () => {
    mockList.mockResolvedValue({ ok: true, value: { items: [REQUEST], nextCursor: null } });
    mockCreate.mockResolvedValue({ request: REQUEST });
    mockUpdate.mockResolvedValue({ ok: true, value: { request: REQUEST } });
  },
});

const BASE = "/api/admin/privacy-requests";
const post = async () => ctx.app.request(BASE, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ subjectEmail: "person@example.test", requestType: "access", jurisdiction: "co_cpa" }),
});
const patch = async () => ctx.app.request(`${BASE}/${REQUEST_ID}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ status: "in_progress" }),
});

describe("admin privacy request authorization", () => {
  it.each([
    ["GET", async () => ctx.app.request(BASE)],
    ["POST", post],
    ["PATCH", patch],
  ])("%s returns 401 without a session and 403 without admin", async (_method, request) => {
    ctx.auth.user = null;
    ctx.auth.session = null;
    expect((await request()).status).toBe(401);

    ctx.auth.user = (await import("../helpers/auth-fixtures.js")).makeMockUser();
    ctx.auth.session = (await import("../helpers/auth-fixtures.js")).makeMockSession();
    ctx.auth.roles = ["stakeholder"];
    expect((await request()).status).toBe(403);
    expect(mockList).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe("admin privacy request routes", () => {
  it("lists filters and validates input", async () => {
    ctx.auth.roles = ["admin"];
    const response = await ctx.app.request(`${BASE}?status=received&requestType=access&limit=10`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mockList).toHaveBeenCalledWith({ status: "received", requestType: "access", limit: 10 });

    expect((await ctx.app.request(`${BASE}?status=unknown`)).status).toBe(400);
  });

  it("creates and updates requests through the service", async () => {
    ctx.auth.roles = ["admin"];
    expect((await post()).status).toBe(200);
    expect(mockCreate).toHaveBeenCalledWith({
      subjectEmail: "person@example.test",
      requestType: "access",
      jurisdiction: "co_cpa",
    }, "user_test123");

    expect((await patch()).status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(REQUEST_ID, { status: "in_progress" }, "user_test123");
  });
});
