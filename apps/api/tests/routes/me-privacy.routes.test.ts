import { describe, expect, it, vi } from "vitest";

import { setupRouteTest } from "../helpers/route-test-factory.js";

const mockDelete = vi.fn();
const mockExport = vi.fn();
const mockInfo = vi.fn();

const ctx = setupRouteTest({
  mocks: () => {
    vi.doMock("../../src/services/account-deletion.js", () => ({ deleteAccount: mockDelete }));
    vi.doMock("../../src/services/account-export.js", () => ({ exportAccountData: mockExport }));
    vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: { info: mockInfo } }));
    vi.doMock("../../src/auth/auth.js", () => ({
      auth: {
        $context: Promise.resolve({
          authCookies: {
            sessionToken: {
              name: "__Secure-better-auth.session_token",
              attributes: { domain: "example.test", path: "/", sameSite: "lax", httpOnly: true },
            },
            sessionData: {
              name: "__Secure-better-auth.session_data",
              attributes: { path: "/", sameSite: "lax", httpOnly: true },
            },
          },
        }),
      },
    }));
  },
  mountRoute: async (app) => {
    const { meRoutes } = await import("../../src/routes/me.routes.js");
    app.route("/api/me", meRoutes);
  },
  beforeEach: () => {
    mockDelete.mockResolvedValue({ ok: true, value: { deleted: true, emailKeyedDeleted: true } });
    mockExport.mockResolvedValue({
      schemaVersion: "1.0",
      exportedAt: "2026-01-02T03:04:05.000Z",
      emailKeyedDataOmitted: false,
      account: { id: "user_test123" },
    });
  },
});

describe("POST /api/me/delete", () => {
  it("rejects a non-JSON cross-site form body before invoking erasure", async () => {
    const response = await ctx.app.request("/api/me/delete", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "confirmation=DELETE",
    });

    expect(response.status).toBe(400);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("expires both Better Auth cookies with Secure and Domain preserved and logs no PII", async () => {
    const response = await ctx.app.request("/api/me/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "DELETE", password: "not-logged" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });
    const cookies = response.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toContain("__Secure-better-auth.session_token=");
    expect(cookies[0]).toContain("Domain=example.test");
    expect(cookies.every((cookie) => cookie.includes("Secure"))).toBe(true);
    expect(mockInfo).toHaveBeenCalledWith({
      event: "user_account_deleted",
      userId: "user_test123",
      emailKeyedDeleted: true,
    }, "User deleted account");
    expect(JSON.stringify(mockInfo.mock.calls)).not.toContain("not-logged");
  });
});

describe("GET /api/me/export", () => {
  it("returns a no-store dated attachment and logs no IP or email", async () => {
    const response = await ctx.app.request("/api/me/export");

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="snc-data-export-2026-01-02.json"');
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mockInfo).toHaveBeenCalledWith({
      event: "user_data_exported",
      userId: "user_test123",
      emailKeyedDataOmitted: false,
    }, "User exported account data");
  });
});
