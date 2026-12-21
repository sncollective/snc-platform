import { describe, expect, it, vi } from "vitest";

import { setupRouteTest } from "../helpers/route-test-factory.js";

// ── Service Mocks ──

const mockList = vi.fn();
const mockExport = vi.fn();
const mockUnsubscribe = vi.fn();
const mockDelete = vi.fn();

const SUBSCRIBER_ID = "0b0f6a1e-7c3d-4e2f-9a8b-1c2d3e4f5a6b";
const CSV = "name,email,confirmedAt,unsubscribeUrl\r\nJane,jane@example.com,2026-12-21T00:00:00.000Z,https://s-nc.org/unsubscribe?token=abc.def\r\n";

const PAGE = {
  items: [
    {
      id: SUBSCRIBER_ID,
      email: "jane@example.com",
      name: "Jane",
      status: "active",
      confirmedAt: "2026-12-21T00:00:00.000Z",
      unsubscribedAt: null,
      lastConfirmationSentAt: "2026-12-20T00:00:00.000Z",
      createdAt: "2026-12-20T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
    },
  ],
  nextCursor: null,
  counts: { active: 1, pending: 0, unsubscribed: 0, total: 1 },
};

// ── Test Context ──

const ctx = setupRouteTest({
  mocks: () => {
    vi.doMock("../../src/services/mailing-list.js", () => ({
      listMailingListSubscribers: mockList,
      exportActiveMailingListCsv: mockExport,
      adminUnsubscribeMailingListSubscriber: mockUnsubscribe,
      adminDeleteMailingListSubscriber: mockDelete,
    }));
  },
  mountRoute: async (app) => {
    const { mailingListAdminRoutes } = await import("../../src/routes/admin-mailing-list.routes.js");
    app.route("/api/admin/mailing-list", mailingListAdminRoutes);
  },
  beforeEach: () => {
    mockList.mockResolvedValue({ ok: true, value: PAGE });
    mockExport.mockResolvedValue({ ok: true, value: { csv: CSV, rowCount: 1 } });
    mockUnsubscribe.mockResolvedValue({ ok: true, value: { unsubscribed: true, changed: true } });
    mockDelete.mockResolvedValue({ ok: true, value: { deleted: true } });
  },
});

// ── Request Helpers ──

/** No trailing slash: Hono's strict routing serves the list at this exact path. */
const BASE = "/api/admin/mailing-list";

/** Every admin route, each as a request that must be refused for a caller without the role. */
const ADMIN_REQUESTS: ReadonlyArray<[string, string, () => Promise<Response>]> = [
  ["GET", "", async () => ctx.app.request(BASE)],
  ["GET", "/export", async () => ctx.app.request(`${BASE}/export`)],
  ["POST", "/:id/unsubscribe", async () => ctx.app.request(`${BASE}/${SUBSCRIBER_ID}/unsubscribe`, { method: "POST" })],
  ["DELETE", "/:id", async () => ctx.app.request(`${BASE}/${SUBSCRIBER_ID}`, { method: "DELETE" })],
];

const asRole = (...roles: string[]) => {
  ctx.auth.roles = roles;
};

// ── Tests ──

describe("role refusal", () => {
  it.each(ADMIN_REQUESTS)("%s %s answers 401 without a session", async (method, path, request) => {
    ctx.auth.user = null;
    ctx.auth.session = null;

    const res = await request();

    expect(res.status, `${method} ${path}`).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
  });

  it.each([
    ["no roles", []],
    ["a plain member role", ["member"]],
    ["the stakeholder role", ["stakeholder"]],
  ])("%s is refused with 403 on every admin route", async (_name, roles) => {
    for (const [method, path, request] of ADMIN_REQUESTS) {
      asRole(...roles);

      const res = await request();

      expect(res.status, `${method} ${path}`).toBe(403);
      expect(await res.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
    }
    expect(mockList).not.toHaveBeenCalled();
    expect(mockExport).not.toHaveBeenCalled();
    expect(mockUnsubscribe).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });
});

describe("GET /api/admin/mailing-list (list)", () => {
  it("returns the page with counts for an admin, as a per-request response", async () => {
    asRole("admin");

    const res = await ctx.app.request(`${BASE}?status=unsubscribed&limit=10`);

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual(PAGE);
    expect(mockList).toHaveBeenCalledWith({ status: "unsubscribed", limit: 10 });
  });

  it("passes the default query through as active, 50 per page", async () => {
    asRole("admin");

    const res = await ctx.app.request(BASE);

    expect(res.status).toBe(200);
    expect(mockList).toHaveBeenCalledWith({ status: "active", limit: 50 });
  });

  it.each([
    ["an unknown status", "?status=deleted"],
    ["a limit over 100", "?limit=101"],
    ["a non-numeric limit", "?limit=many"],
  ])("answers 400 for %s", async (_name, query) => {
    asRole("admin");

    const res = await ctx.app.request(`${BASE}${query}`);

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
    expect(mockList).not.toHaveBeenCalled();
  });

  it("surfaces a malformed cursor as the service's 400", async () => {
    asRole("admin");
    const { ValidationError } = await import("@snc/shared");
    vi.mocked(mockList).mockImplementationOnce(() => {
      throw new ValidationError("Invalid cursor");
    });

    const res = await ctx.app.request(`${BASE}?cursor=%22%7Bnot%22`);

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "VALIDATION_ERROR", message: "Invalid cursor" } });
  });
});

describe("GET /api/admin/mailing-list/export", () => {
  it("serves the CSV as an attachment that must not be cached", async () => {
    asRole("admin");

    const res = await ctx.app.request(`${BASE}/export`);

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="snc-mailing-list.csv"');
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.text()).toBe(CSV);
    expect(mockExport).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/admin/mailing-list/:id/unsubscribe", () => {
  it("unsubscribes the subscriber and reports it", async () => {
    asRole("admin");

    const res = await ctx.app.request(`${BASE}/${SUBSCRIBER_ID}/unsubscribe`, { method: "POST" });

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(mockUnsubscribe).toHaveBeenCalledWith(SUBSCRIBER_ID);
  });

  it("answers 404 with the documented envelope for an unknown subscriber", async () => {
    asRole("admin");
    const { NotFoundError } = await import("@snc/shared");
    vi.mocked(mockUnsubscribe).mockResolvedValueOnce({
      ok: false,
      error: new NotFoundError("Mailing-list subscriber not found"),
    });

    const res = await ctx.app.request(`${BASE}/${SUBSCRIBER_ID}/unsubscribe`, { method: "POST" });

    expect(res.status).toBe(404);
    expect(await res.json()).toStrictEqual({
      error: { code: "NOT_FOUND", message: "Mailing-list subscriber not found" },
    });
  });

  it("answers 400 for an id that is not a UUID, before the service", async () => {
    asRole("admin");

    const res = await ctx.app.request(`${BASE}/not-a-uuid/unsubscribe`, { method: "POST" });

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
    expect(mockUnsubscribe).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/admin/mailing-list/:id", () => {
  it("deletes the subscriber and reports it", async () => {
    asRole("admin");

    const res = await ctx.app.request(`${BASE}/${SUBSCRIBER_ID}`, { method: "DELETE" });

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ deleted: true });
    expect(mockDelete).toHaveBeenCalledWith(SUBSCRIBER_ID);
  });

  it("answers 404 with the documented envelope for an unknown subscriber", async () => {
    asRole("admin");
    const { NotFoundError } = await import("@snc/shared");
    vi.mocked(mockDelete).mockResolvedValueOnce({
      ok: false,
      error: new NotFoundError("Mailing-list subscriber not found"),
    });

    const res = await ctx.app.request(`${BASE}/${SUBSCRIBER_ID}`, { method: "DELETE" });

    expect(res.status).toBe(404);
    expect(await res.json()).toStrictEqual({
      error: { code: "NOT_FOUND", message: "Mailing-list subscriber not found" },
    });
  });
});
