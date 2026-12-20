import { describe, it, expect, vi } from "vitest";

import { encodeCursor } from "../../src/lib/cursor.js";
import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeMockUser, makeMockSession } from "../helpers/auth-fixtures.js";
import { makeMockDbUser } from "../helpers/admin-fixtures.js";
import { chainablePromise } from "../helpers/db-mock-utils.js";

// ── Test UUIDs ──

const ADMIN_USER_UUID = "00000000-0000-4000-a000-000000000001";
const TARGET_USER_UUID = "00000000-0000-4000-a000-000000000099";
const NONEXISTENT_UUID = "00000000-0000-4000-a000-ffffffffffff";

// ── Mock DB Chains ──

const mockSelectWhere = vi.fn();
const mockSelectFrom = vi.fn();
const mockSelect = vi.fn();
const mockInsertOnConflictDoNothing = vi.fn();
const mockInsertValues = vi.fn();
const mockInsert = vi.fn();
const mockDeleteWhere = vi.fn();
const mockDelete = vi.fn();

const mockDb = {
  select: mockSelect,
  insert: mockInsert,
  delete: mockDelete,
};

// ── Helpers ──

/** Flatten a Drizzle SQL tree into a readable SQL fragment plus ordered bound params. */
function inspectSql(node: unknown): { sql: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];

  const visit = (chunk: unknown): void => {
    if (chunk === null || chunk === undefined) return;
    if (typeof chunk === "object") {
      if ("queryChunks" in chunk && Array.isArray((chunk as { queryChunks: unknown }).queryChunks)) {
        for (const child of (chunk as { queryChunks: unknown[] }).queryChunks) {
          visit(child);
        }
        return;
      }
      if ("value" in chunk && Array.isArray((chunk as { value: unknown }).value)) {
        parts.push(((chunk as { value: string[] }).value).join(""));
        return;
      }
      if ("value" in chunk && "encoder" in chunk) {
        params.push((chunk as { value: unknown }).value);
        parts.push(`$${params.length}`);
        return;
      }
      if ("name" in chunk) {
        parts.push(String((chunk as { name: unknown }).name));
        return;
      }
      if (chunk instanceof Date) {
        params.push(chunk);
        parts.push(`$${params.length}`);
        return;
      }
    } else if (typeof chunk === "string" || typeof chunk === "number" || typeof chunk === "boolean") {
      params.push(chunk);
      parts.push(`$${params.length}`);
    }
  };

  visit(node);
  return { sql: parts.join(""), params };
}

function setupUserListQuery(
  rows: ReturnType<typeof makeMockDbUser>[],
  roles: Array<{ userId: string; role: string }> = [],
) {
  const whereSpy = vi.fn();
  let callCount = 0;
  mockSelect.mockImplementation(() => {
    callCount++;
    if (callCount === 1) {
      return {
        from: () => {
          const chain: {
            where: (condition: unknown) => typeof chain;
            orderBy: () => { limit: () => Promise<typeof rows> };
          } = {
            where: (condition: unknown) => {
              whereSpy(condition);
              return chain;
            },
            orderBy: () => ({
              limit: vi.fn().mockResolvedValue(rows),
            }),
          };
          return chain;
        },
      };
    }
    return {
      from: () => ({
        where: vi.fn().mockResolvedValue(roles),
      }),
    };
  });
  return { whereSpy };
}

function setupSelectChain(results: unknown[]) {
  mockSelect.mockReturnValue({ from: mockSelectFrom });
  mockSelectFrom.mockImplementation(() =>
    chainablePromise(results, {
      where: mockSelectWhere,
      orderBy: vi.fn().mockImplementation(() => ({
        limit: vi.fn().mockResolvedValue(results),
      })),
    }),
  );
  mockSelectWhere.mockImplementation(() =>
    chainablePromise(results, {
      orderBy: vi.fn().mockImplementation(() => ({
        limit: vi.fn().mockResolvedValue(results),
      })),
    }),
  );
}

function setupInsertChain() {
  mockInsert.mockReturnValue({ values: mockInsertValues });
  mockInsertValues.mockReturnValue({
    onConflictDoNothing: mockInsertOnConflictDoNothing,
  });
  mockInsertOnConflictDoNothing.mockResolvedValue(undefined);
}

function setupDeleteChain() {
  mockDelete.mockReturnValue({ where: mockDeleteWhere });
  mockDeleteWhere.mockResolvedValue(undefined);
}

// ── Test Setup ──

const ctx = setupRouteTest({
  db: mockDb,
  defaultAuth: {
    user: makeMockUser({ id: ADMIN_USER_UUID }),
    session: makeMockSession({ userId: ADMIN_USER_UUID }),
    roles: ["admin"],
  },
  mocks: () => {
    vi.doMock("../../src/db/schema/user.schema.js", () => ({
      users: {
        id: { name: "id" },
        name: { name: "name" },
        email: { name: "email" },
        emailVerified: { name: "email_verified" },
        image: { name: "image" },
        createdAt: { name: "created_at" },
        updatedAt: { name: "updated_at" },
      },
      userRoles: {
        userId: { name: "user_id" },
        role: { name: "role" },
        createdAt: { name: "created_at" },
      },
      sessions: {},
      accounts: {},
      verifications: {},
    }));
  },
  mountRoute: async (app) => {
    const { adminRoutes } = await import("../../src/routes/admin.routes.js");
    app.route("/api/admin", adminRoutes);
  },
  beforeEach: () => {
    setupInsertChain();
    setupDeleteChain();
  },
});

// ── Tests ──

describe("admin routes", () => {
  // ── GET /api/admin/users ──

  describe("GET /api/admin/users", () => {
    it("returns paginated user list with roles", async () => {
      const dbUser = makeMockDbUser();

      // First call: paginated users query (select → from → where → orderBy → limit)
      // Second call: batch roles query (select → from → where with inArray)
      let callCount = 0;
      mockSelect.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // Users query
          return {
            from: () => {
              const chain: any = {
                where: vi.fn().mockImplementation(() => chain),
                orderBy: vi.fn().mockImplementation(() => ({
                  limit: vi.fn().mockResolvedValue([dbUser]),
                })),
              };
              return chain;
            },
          };
        }
        // Batch roles query (select userId + role, from userRoles, where inArray)
        return {
          from: () => ({
            where: vi
              .fn()
              .mockResolvedValue([
                { userId: dbUser.id, role: "stakeholder" },
              ]),
          }),
        };
      });

      const res = await ctx.app.request("/api/admin/users?limit=20");
      const body = (await res.json()) as {
        items: unknown[];
        nextCursor: string | null;
      };

      expect(res.status).toBe(200);
      expect(body.items).toHaveLength(1);
      expect(body.nextCursor).toBeNull();
    });

    it("returns empty list when no users", async () => {
      mockSelect.mockReturnValue({ from: mockSelectFrom });
      mockSelectFrom.mockImplementation(() => {
        const chain: any = {
          where: vi.fn().mockImplementation(() => chain),
          orderBy: vi.fn().mockImplementation(() => ({
            limit: vi.fn().mockResolvedValue([]),
          })),
        };
        return chain;
      });

      const res = await ctx.app.request("/api/admin/users");
      const body = (await res.json()) as {
        items: unknown[];
        nextCursor: string | null;
      };

      expect(res.status).toBe(200);
      expect(body.items).toHaveLength(0);
      expect(body.nextCursor).toBeNull();
    });

    it("filters users case-insensitively by name or email when q is provided", async () => {
      const dbUser = makeMockDbUser({ name: "Alice Admin", email: "alice@example.com" });
      const { whereSpy } = setupUserListQuery([dbUser], [
        { userId: dbUser.id, role: "admin" },
      ]);

      const res = await ctx.app.request("/api/admin/users?q=%20%20Alice%20%20");
      const body = (await res.json()) as {
        items: Array<{ id: string; name: string }>;
        nextCursor: string | null;
      };

      expect(res.status).toBe(200);
      expect(body.items).toHaveLength(1);
      expect(body.items[0]?.name).toBe("Alice Admin");
      expect(whereSpy).toHaveBeenCalledTimes(1);

      const { sql, params } = inspectSql(whereSpy.mock.calls[0]?.[0]);
      expect(sql).toMatch(/name\s+ilike\s+\$1/i);
      expect(sql).toMatch(/\bor\b/i);
      expect(sql).toMatch(/email\s+ilike\s+\$2/i);
      expect(params).toEqual(["%Alice%", "%Alice%"]);
    });

    it("escapes %, _, and \\ wildcards in q before passing to ilike", async () => {
      const { whereSpy } = setupUserListQuery([]);

      const res = await ctx.app.request(
        `/api/admin/users?q=${encodeURIComponent("50%_test\\user")}`,
      );

      expect(res.status).toBe(200);
      const { params } = inspectSql(whereSpy.mock.calls[0]?.[0]);
      expect(params).toEqual([
        "%50\\%\\_test\\\\user%",
        "%50\\%\\_test\\\\user%",
      ]);
    });

    it("ignores whitespace-only q so unfiltered listing is returned", async () => {
      const { whereSpy } = setupUserListQuery([]);

      const res = await ctx.app.request("/api/admin/users?q=%20%20%20");

      expect(res.status).toBe(200);
      expect(whereSpy).toHaveBeenCalledWith(undefined);
    });

    it("composes q search filter with cursor pagination via AND", async () => {
      const cursor = encodeCursor({
        createdAt: "2026-01-15T12:00:00.000Z",
        id: TARGET_USER_UUID,
      });
      const { whereSpy } = setupUserListQuery([]);

      const res = await ctx.app.request(
        `/api/admin/users?q=alice&cursor=${encodeURIComponent(cursor)}&limit=10`,
      );

      expect(res.status).toBe(200);
      const { sql, params } = inspectSql(whereSpy.mock.calls[0]?.[0]);
      expect(sql).toMatch(/name\s+ilike\s+\$1/i);
      expect(sql).toMatch(/email\s+ilike\s+\$2/i);
      expect(sql).toMatch(/\band\b/i);
      expect(sql).toMatch(/created_at/i);
      expect(params[0]).toBe("%alice%");
      expect(params[1]).toBe("%alice%");
      expect(params[2]).toEqual(new Date("2026-01-15T12:00:00.000Z"));
      expect(params[4]).toBe(TARGET_USER_UUID);
    });

    it("returns 403 for non-admin user", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/admin/users");

      expect(res.status).toBe(403);
    });

    it("returns 401 for unauthenticated request", async () => {
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/admin/users");

      expect(res.status).toBe(401);
    });
  });

  // ── POST /api/admin/users/:userId/roles ──

  describe("POST /api/admin/users/:userId/roles", () => {
    it("assigns role to user", async () => {
      const targetUser = makeMockDbUser({ id: TARGET_USER_UUID });

      let callCount = 0;
      mockSelect.mockImplementation(() => {
        callCount++;
        if (callCount <= 2) {
          // User exists check + getUserWithRoles user query
          return {
            from: () => ({
              where: vi.fn().mockResolvedValue([targetUser]),
            }),
          };
        }
        // getUserRoles query
        return {
          from: () => ({
            where: vi
              .fn()
              .mockResolvedValue([
                { userId: targetUser.id, role: "stakeholder" },
                { userId: targetUser.id, role: "admin" },
              ]),
          }),
        };
      });

      const res = await ctx.app.request(`/api/admin/users/${TARGET_USER_UUID}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "stakeholder" }),
      });

      expect(res.status).toBe(200);
      expect(mockInsert).toHaveBeenCalled();
    });

    it("returns 404 when user does not exist", async () => {
      mockSelect.mockReturnValue({
        from: () => ({
          where: vi.fn().mockResolvedValue([]),
        }),
      });

      const res = await ctx.app.request(`/api/admin/users/${NONEXISTENT_UUID}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "stakeholder" }),
      });

      expect(res.status).toBe(404);
    });

    it("returns 400 for invalid role", async () => {
      const res = await ctx.app.request(`/api/admin/users/${TARGET_USER_UUID}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "superadmin" }),
      });

      expect(res.status).toBe(400);
    });

    it("is idempotent when role already exists", async () => {
      const targetUser = makeMockDbUser({ id: TARGET_USER_UUID });

      let callCount = 0;
      mockSelect.mockImplementation(() => {
        callCount++;
        if (callCount <= 2) {
          return {
            from: () => ({
              where: vi.fn().mockResolvedValue([targetUser]),
            }),
          };
        }
        return {
          from: () => ({
            where: vi
              .fn()
              .mockResolvedValue([{ userId: targetUser.id, role: "stakeholder" }]),
          }),
        };
      });

      const res = await ctx.app.request(`/api/admin/users/${TARGET_USER_UUID}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "stakeholder" }),
      });

      expect(res.status).toBe(200);
      expect(mockInsertOnConflictDoNothing).toHaveBeenCalled();
    });

    it("returns 403 for non-admin user", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request(`/api/admin/users/${TARGET_USER_UUID}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "stakeholder" }),
      });

      expect(res.status).toBe(403);
    });

    it("returns 401 for unauthenticated request", async () => {
      ctx.auth.user = null;

      const res = await ctx.app.request(`/api/admin/users/${TARGET_USER_UUID}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "stakeholder" }),
      });

      expect(res.status).toBe(401);
    });
  });

  // ── DELETE /api/admin/users/:userId/roles ──

  describe("DELETE /api/admin/users/:userId/roles", () => {
    it("revokes role from user", async () => {
      const targetUser = makeMockDbUser({ id: TARGET_USER_UUID });

      let callCount = 0;
      mockSelect.mockImplementation(() => {
        callCount++;
        if (callCount <= 2) {
          return {
            from: () => ({
              where: vi.fn().mockResolvedValue([targetUser]),
            }),
          };
        }
        return {
          from: () => ({
            where: vi
              .fn()
              .mockResolvedValue([{ userId: targetUser.id, role: "stakeholder" }]),
          }),
        };
      });

      const res = await ctx.app.request(`/api/admin/users/${TARGET_USER_UUID}/roles`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "stakeholder" }),
      });

      expect(res.status).toBe(200);
      expect(mockDelete).toHaveBeenCalled();
    });

    it("prevents removing own admin role", async () => {
      const res = await ctx.app.request(
        `/api/admin/users/${ADMIN_USER_UUID}/roles`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "admin" }),
        },
      );

      expect(res.status).toBe(403);
      const body = (await res.json()) as { error: { message: string } };
      expect(body.error.message).toContain("own admin role");
    });

    it("returns 404 when user does not exist", async () => {
      mockSelect.mockReturnValue({
        from: () => ({
          where: vi.fn().mockResolvedValue([]),
        }),
      });

      const res = await ctx.app.request(`/api/admin/users/${NONEXISTENT_UUID}/roles`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "stakeholder" }),
      });

      expect(res.status).toBe(404);
    });

    it("returns 400 for invalid role", async () => {
      const res = await ctx.app.request(`/api/admin/users/${TARGET_USER_UUID}/roles`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "superadmin" }),
      });

      expect(res.status).toBe(400);
    });

    it("returns 403 for non-admin user", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request(`/api/admin/users/${TARGET_USER_UUID}/roles`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "stakeholder" }),
      });

      expect(res.status).toBe(403);
    });

    it("returns 401 for unauthenticated request", async () => {
      ctx.auth.user = null;

      const res = await ctx.app.request(`/api/admin/users/${TARGET_USER_UUID}/roles`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "stakeholder" }),
      });

      expect(res.status).toBe(401);
    });
  });
});
