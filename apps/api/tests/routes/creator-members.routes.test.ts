import { describe, it, expect, vi } from "vitest";

import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeMockUser } from "../helpers/auth-fixtures.js";
import { makeMockDbCreatorProfile, makeMockCreatorMember } from "../helpers/creator-fixtures.js";
import { chainablePromise } from "../helpers/db-mock-utils.js";

// ── Mock DB Chains ──

const mockSelectWhere = vi.fn();
const mockSelectFrom = vi.fn();
const mockSelect = vi.fn();

const mockInsertValues = vi.fn();
const mockInsert = vi.fn(() => ({ values: mockInsertValues }));

const mockUpdateWhere = vi.fn();
const mockUpdateSet = vi.fn(() => ({ where: mockUpdateWhere }));
const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));

const mockDeleteWhere = vi.fn();
const mockDelete = vi.fn(() => ({ where: mockDeleteWhere }));

const mockInnerJoinWhere = vi.fn();
const mockInnerJoin = vi.fn(() => ({ where: mockInnerJoinWhere }));

const mockDb = {
  select: mockSelect,
  insert: mockInsert,
  update: mockUpdate,
  delete: mockDelete,
};

// ── Creator Team Service Mock ──

const mockRequireCreatorPermission = vi.fn();
const mockGetCreatorMemberships = vi.fn();
const mockCheckCreatorPermission = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };

// ── Test Setup ──

const ctx = setupRouteTest({
  db: mockDb,
  defaultAuth: { roles: ["stakeholder"] },
  mocks: () => {
    vi.doMock("../../src/db/schema/creator.schema.js", () => ({
      creatorProfiles: {},
      creatorMembers: {},
    }));

    vi.doMock("../../src/db/schema/user.schema.js", () => ({
      users: {},
      userRoles: {},
    }));

    vi.doMock("../../src/services/creator-team.js", () => ({
      requireCreatorPermission: mockRequireCreatorPermission,
      getCreatorMemberships: mockGetCreatorMemberships,
      checkCreatorPermission: mockCheckCreatorPermission,
    }));

    vi.doMock("../../src/logging/logger.js", () => ({
      rootLogger: mockLogger,
    }));
  },
  mountRoute: async (app) => {
    const { creatorMemberRoutes } = await import(
      "../../src/routes/creator-members.routes.js"
    );
    app.route("/api/creators", creatorMemberRoutes);
  },
  beforeEach: () => {
    // Re-establish SELECT chain
    mockSelect.mockReturnValue({ from: mockSelectFrom });
    mockSelectFrom.mockImplementation(() => ({
      where: mockSelectWhere,
      orderBy: vi.fn(() => ({ limit: vi.fn().mockResolvedValue([]) })),
    }));
    mockSelectWhere.mockResolvedValue([]);

    // INSERT chain
    mockInsert.mockReturnValue({ values: mockInsertValues });
    mockInsertValues.mockResolvedValue([]);

    // UPDATE chain
    mockUpdate.mockReturnValue({ set: mockUpdateSet });
    mockUpdateSet.mockReturnValue({ where: mockUpdateWhere });
    mockUpdateWhere.mockImplementation(() =>
      chainablePromise(undefined, {}),
    );

    // DELETE chain
    mockDelete.mockReturnValue({ where: mockDeleteWhere });
    mockDeleteWhere.mockResolvedValue([]);

    // Creator team service defaults
    mockRequireCreatorPermission.mockResolvedValue(undefined);
    mockGetCreatorMemberships.mockResolvedValue([]);
    mockCheckCreatorPermission.mockResolvedValue(true);
  },
});

// ── Tests ──

describe("creator member routes", () => {
  // ── GET /api/creators/:id/members ──

  describe("GET /api/creators/:id/members", () => {
    it("returns members list for a member", async () => {
      const profile = makeMockDbCreatorProfile();
      const member = makeMockCreatorMember();
      const ownerUser = makeMockUser({ id: "user_test123", name: "Test Creator" });

      // findCreatorProfile
      mockSelectWhere.mockResolvedValueOnce([profile]);
      // membership check
      mockSelectWhere.mockResolvedValueOnce([{ role: "owner" }]);
      // list members with join
      mockInnerJoinWhere.mockResolvedValueOnce([
        {
          userId: member.userId,
          role: member.role,
          joinedAt: member.createdAt,
          displayName: ownerUser.name,
        },
      ]);
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ innerJoin: mockInnerJoin });

      const res = await ctx.app.request("/api/creators/user_test123/members");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body.members)).toBe(true);
    });

    it("returns 404 for unknown creator", async () => {
      mockSelectWhere.mockResolvedValueOnce([]);

      const res = await ctx.app.request("/api/creators/nonexistent/members");

      expect(res.status).toBe(404);
    });

    it("returns 403 for non-member", async () => {
      const profile = makeMockDbCreatorProfile();

      // findCreatorProfile
      mockSelectWhere.mockResolvedValueOnce([profile]);
      // membership check - not a member
      mockSelectWhere.mockResolvedValueOnce([]);

      const res = await ctx.app.request("/api/creators/user_test123/members");

      expect(res.status).toBe(403);
    });
  });

  // ── POST /api/creators/:id/members ──

  describe("POST /api/creators/:id/members", () => {
    it("adds a member as owner", async () => {
      const profile = makeMockDbCreatorProfile();

      // findCreatorProfile
      mockSelectWhere.mockResolvedValueOnce([profile]);
      // target user exists
      mockSelectWhere.mockResolvedValueOnce([{ id: "user_new", name: "New User" }]);
      // not already a member
      mockSelectWhere.mockResolvedValueOnce([]);
      // INSERT member
      mockInsertValues.mockResolvedValueOnce([]);
      // list updated members with join
      mockInnerJoinWhere.mockResolvedValueOnce([]);
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ innerJoin: mockInnerJoin });

      const res = await ctx.app.request("/api/creators/user_test123/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "user_new", role: "editor" }),
      });

      expect(res.status).toBe(201);
      expect(mockLogger.info).toHaveBeenCalledWith(
        {
          event: "creator_member_added",
          actorId: "user_test123",
          targetUserId: "user_new",
          creatorId: profile.id,
          role: "editor",
          ip: null,
        },
        "Creator member added",
      );
    });

    it("returns 403 for editor trying to add members", async () => {
      const profile = makeMockDbCreatorProfile();
      mockSelectWhere.mockResolvedValueOnce([profile]);

      const { ForbiddenError } = await import("@snc/shared");
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Missing creator permission: manageMembers"),
      );

      const res = await ctx.app.request("/api/creators/user_test123/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "user_other", role: "viewer" }),
      });

      expect(res.status).toBe(403);
    });

    it("returns 400 if user is already a member", async () => {
      const profile = makeMockDbCreatorProfile();

      mockSelectWhere.mockResolvedValueOnce([profile]);
      mockSelectWhere.mockResolvedValueOnce([{ id: "user_existing", name: "Existing" }]);
      mockSelectWhere.mockResolvedValueOnce([{ role: "editor" }]);

      const res = await ctx.app.request("/api/creators/user_test123/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "user_existing", role: "viewer" }),
      });

      expect(res.status).toBe(400);
    });
  });

  // ── PATCH /api/creators/:id/members/:userId ──

  describe("PATCH /api/creators/:id/members/:memberId", () => {
    it("updates member role as owner", async () => {
      const profile = makeMockDbCreatorProfile();

      mockSelectWhere.mockResolvedValueOnce([profile]);
      // member exists
      mockSelectWhere.mockResolvedValueOnce([{ role: "editor" }]);
      // after update, list members with join
      mockInnerJoinWhere.mockResolvedValueOnce([]);
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ innerJoin: mockInnerJoin });

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/user_editor",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "viewer" }),
        },
      );

      expect(res.status).toBe(200);
      expect(mockLogger.info).toHaveBeenCalledWith(
        {
          event: "creator_member_role_updated",
          actorId: "user_test123",
          targetUserId: "user_editor",
          creatorId: profile.id,
          previousRole: "editor",
          role: "viewer",
          ip: null,
        },
        "Creator member role updated",
      );
    });

    it("returns 403 for editor trying to update roles", async () => {
      const profile = makeMockDbCreatorProfile();
      mockSelectWhere.mockResolvedValueOnce([profile]);

      const { ForbiddenError } = await import("@snc/shared");
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Missing creator permission: manageMembers"),
      );

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/user_editor",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "viewer" }),
        },
      );

      expect(res.status).toBe(403);
    });

    it("refuses to demote the last owner and writes nothing", async () => {
      const profile = makeMockDbCreatorProfile();

      // Every select resolves from the same chain, so the request reaches the
      // role update whenever no guard stops it.
      mockSelectFrom.mockReturnValue({
        where: mockSelectWhere,
        innerJoin: mockInnerJoin,
      });
      mockInnerJoinWhere.mockResolvedValueOnce([]);
      // findCreatorProfile
      mockSelectWhere.mockResolvedValueOnce([profile]);
      // member exists and is an owner
      mockSelectWhere.mockResolvedValueOnce([{ role: "owner" }]);
      // owner rows of this creator: the member is the only one
      mockSelectWhere.mockResolvedValueOnce([{ userId: "user_test123" }]);

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/user_test123",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "editor" }),
        },
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body).toEqual({
        error: {
          code: "VALIDATION_ERROR",
          message: "Cannot demote the last owner of a creator",
        },
      });
      expect(mockUpdateWhere).not.toHaveBeenCalled();
    });

    it("demotes an owner when another owner remains", async () => {
      const profile = makeMockDbCreatorProfile();

      mockSelectFrom.mockReturnValue({
        where: mockSelectWhere,
        innerJoin: mockInnerJoin,
      });
      mockInnerJoinWhere.mockResolvedValueOnce([]);
      // findCreatorProfile
      mockSelectWhere.mockResolvedValueOnce([profile]);
      // member exists and is an owner
      mockSelectWhere.mockResolvedValueOnce([{ role: "owner" }]);
      // owner rows of this creator: two
      mockSelectWhere.mockResolvedValueOnce([
        { userId: "user_test123" },
        { userId: "user_other" },
      ]);

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/user_test123",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "editor" }),
        },
      );

      expect(res.status).toBe(200);
      expect(mockUpdateSet).toHaveBeenCalledWith({ role: "editor" });
    });

    it("lets the only owner keep the owner role", async () => {
      const profile = makeMockDbCreatorProfile();

      mockSelectFrom.mockReturnValue({
        where: mockSelectWhere,
        innerJoin: mockInnerJoin,
      });
      mockInnerJoinWhere.mockResolvedValueOnce([]);
      // findCreatorProfile
      mockSelectWhere.mockResolvedValueOnce([profile]);
      // member exists and is an owner
      mockSelectWhere.mockResolvedValueOnce([{ role: "owner" }]);

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/user_test123",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "owner" }),
        },
      );

      expect(res.status).toBe(200);
      expect(mockUpdateSet).toHaveBeenCalledWith({ role: "owner" });
    });
  });

  // ── GET /api/creators/:id/members/candidates ──

  describe("GET /api/creators/:id/members/candidates", () => {
    it("returns candidates for owner", async () => {
      const profile = makeMockDbCreatorProfile();

      // findCreatorProfile
      mockSelectWhere.mockResolvedValueOnce([profile]);
      // existing members
      mockSelectWhere.mockResolvedValueOnce([{ userId: "user_test123" }]);
      // eligible user IDs (from userRoles)
      mockSelectWhere.mockResolvedValueOnce([
        { userId: "user_candidate1" },
        { userId: "user_candidate2" },
      ]);
      // user rows
      mockSelectWhere.mockResolvedValueOnce([
        { id: "user_candidate1", name: "Alice", email: "alice@test.com" },
        { id: "user_candidate2", name: "Bob", email: "bob@test.com" },
      ]);
      // role rows
      mockSelectWhere.mockResolvedValueOnce([
        { userId: "user_candidate1", role: "stakeholder" },
        { userId: "user_candidate2", role: "admin" },
      ]);

      // Wire up from chains
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere }); // findCreatorProfile
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere }); // existing members
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere }); // eligible user IDs
      mockSelectFrom.mockReturnValueOnce({
        where: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([
          { id: "user_candidate1", name: "Alice", email: "alice@test.com" },
          { id: "user_candidate2", name: "Bob", email: "bob@test.com" },
        ]) }),
      }); // users
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere }); // roles

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/candidates",
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.candidates).toBeDefined();
      expect(Array.isArray(body.candidates)).toBe(true);
    });

    it("returns 404 for unknown creator", async () => {
      mockSelectWhere.mockResolvedValueOnce([]);

      const res = await ctx.app.request(
        "/api/creators/nonexistent/members/candidates",
      );

      expect(res.status).toBe(404);
    });

    it("returns 403 for non-owner", async () => {
      const profile = makeMockDbCreatorProfile();
      mockSelectWhere.mockResolvedValueOnce([profile]);

      const { ForbiddenError } = await import("@snc/shared");
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Missing creator permission: manageMembers"),
      );

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/candidates",
      );

      expect(res.status).toBe(403);
    });

    it("returns empty when no eligible users", async () => {
      const profile = makeMockDbCreatorProfile();

      // findCreatorProfile
      mockSelectWhere.mockResolvedValueOnce([profile]);
      // existing members
      mockSelectWhere.mockResolvedValueOnce([{ userId: "user_test123" }]);
      // eligible user IDs - empty
      mockSelectWhere.mockResolvedValueOnce([]);

      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/candidates",
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.candidates).toEqual([]);
    });
  });

  // ── DELETE /api/creators/:id/members/:memberId ──

  describe("DELETE /api/creators/:id/members/:memberId", () => {
    it("removes a non-owner member", async () => {
      const profile = makeMockDbCreatorProfile();

      mockSelectWhere.mockResolvedValueOnce([profile]);
      // member exists (editor)
      mockSelectWhere.mockResolvedValueOnce([{ role: "editor" }]);
      // after delete, list members
      mockInnerJoinWhere.mockResolvedValueOnce([]);
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ where: mockSelectWhere });
      mockSelectFrom.mockReturnValueOnce({ innerJoin: mockInnerJoin });

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/user_editor",
        { method: "DELETE" },
      );

      expect(res.status).toBe(200);
      expect(mockLogger.info).toHaveBeenCalledWith(
        {
          event: "creator_member_removed",
          actorId: "user_test123",
          targetUserId: "user_editor",
          creatorId: profile.id,
          previousRole: "editor",
          ip: null,
        },
        "Creator member removed",
      );
    });

    it("returns 400 when removing last owner", async () => {
      const profile = makeMockDbCreatorProfile();

      mockSelectWhere.mockResolvedValueOnce([profile]);
      // member is an owner
      mockSelectWhere.mockResolvedValueOnce([{ role: "owner" }]);
      // only 1 owner in the list
      mockSelectWhere.mockResolvedValueOnce([{ userId: "user_test123" }]);

      const res = await ctx.app.request(
        "/api/creators/user_test123/members/user_test123",
        { method: "DELETE" },
      );

      expect(res.status).toBe(400);
    });
  });
});
