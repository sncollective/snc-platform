import { describe, it, expect, vi } from "vitest";
import type { Context } from "hono";
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";

import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeMockUser } from "../helpers/auth-fixtures.js";
import {
  makeMockCalendarEvent,
  makeMockProject,
} from "../helpers/calendar-fixtures.js";
import { chainablePromise } from "../helpers/db-mock-utils.js";

// ── Constants ──

const USER_ID = "user_test123";
const PROJECT_ID = "00000000-0000-4000-a000-000000000041";
const MISSING_ID = "00000000-0000-4000-a000-ffffffffffff";
const JSON_HEADERS = { "Content-Type": "application/json" };

// Values a refusal must keep out of every log line.
const GOVERNANCE_SLUG = "governance-row-slug";
const GOVERNANCE_NAME = "Governance Row Name";
const CREATOR_SLUG = "creator-row-slug";
const CREATOR_NAME = "Creator Row Name";
const SUBMITTED_NAME = "Submitted Body Name";

const MISSING_PROJECT_BODY = {
  error: { code: "NOT_FOUND", message: "Project not found" },
};

// ── Mock DB Chains ──

// SELECT: db.select().from(table).where(...).orderBy(...).limit(...)
// Also: db.select().from(table).leftJoin(...).where(...).orderBy(...).limit(...)
const mockLimit = vi.fn();
const mockOrderBy = vi.fn();
const mockSelectWhere = vi.fn();
const mockLeftJoin = vi.fn();
const mockSelectFrom = vi.fn();
const mockSelect = vi.fn();

// INSERT: db.insert(table).values({}).returning()
const mockInsertReturning = vi.fn();
const mockInsertValues = vi.fn();
const mockInsert = vi.fn();

// UPDATE: db.update(table).set({}).where(...).returning()
const mockUpdateReturning = vi.fn();
const mockUpdateWhere = vi.fn();
const mockUpdateSet = vi.fn();
const mockUpdate = vi.fn();

// DELETE: db.delete(table).where(...)
const mockDeleteWhere = vi.fn();
const mockDelete = vi.fn();

const mockDb = {
  select: mockSelect,
  insert: mockInsert,
  update: mockUpdate,
  delete: mockDelete,
};

// ── Service mocks ──

const mockRequireCreatorPermission = vi.fn();
const mockCheckCreatorPermission = vi.fn();
const mockGetCreatorMemberships = vi.fn();

// ── Mock Request Logger ──

/** Stands in for the request logger hono-pino installs on every request. */
const mockRequestLogger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

type RequestLoggerEnv = { Variables: { logger: typeof mockRequestLogger } };

/**
 * Everything the request logged at every level, as text, for asserting what never reaches a
 * log line.
 */
const loggedText = (): string =>
  JSON.stringify(Object.values(mockRequestLogger).map((level) => level.mock.calls));

// ── Fixtures ──

const governanceProject = (): ReturnType<typeof makeMockProject> =>
  makeMockProject({ id: PROJECT_ID, slug: GOVERNANCE_SLUG, name: GOVERNANCE_NAME });

const creatorProject = (): ReturnType<typeof makeMockProject> =>
  makeMockProject({
    id: PROJECT_ID,
    creatorId: "creator_1",
    slug: CREATOR_SLUG,
    name: CREATOR_NAME,
  });

// ── Test Setup ──

const ctx = setupRouteTest({
  db: mockDb,
  // The router mounts no role middleware: authorization is decided inside each handler.
  mockRole: false,
  defaultAuth: {
    user: makeMockUser(),
    roles: ["stakeholder"],
  },
  mocks: () => {
    vi.doMock("../../src/db/schema/project.schema.js", () => ({
      projects: {
        id: {},
        name: {},
        slug: {},
        description: {},
        creatorId: {},
        createdBy: {},
        completed: {},
        completedAt: {},
        createdAt: {},
        updatedAt: {},
      },
    }));

    vi.doMock("../../src/db/schema/calendar.schema.js", () => ({
      calendarEvents: {
        id: {},
        title: {},
        description: {},
        startAt: {},
        endAt: {},
        allDay: {},
        eventType: {},
        location: {},
        createdBy: {},
        creatorId: {},
        projectId: {},
        deletedAt: {},
        completedAt: {},
        createdAt: {},
        updatedAt: {},
      },
      calendarFeedTokens: {
        id: {},
        userId: {},
        token: {},
        createdAt: {},
      },
      customEventTypes: {
        id: {},
        label: {},
        slug: {},
        createdBy: {},
        createdAt: {},
      },
    }));

    vi.doMock("../../src/db/schema/creator.schema.js", () => ({
      creatorProfiles: { id: {}, displayName: {} },
      creatorMembers: {},
    }));

    vi.doMock("../../src/db/schema/user.schema.js", () => ({
      users: {
        id: {},
        name: {},
        email: {},
        emailVerified: {},
        image: {},
        createdAt: {},
        updatedAt: {},
      },
      sessions: {},
      accounts: {},
      verifications: {},
      userRoles: {},
    }));

    vi.doMock("../../src/services/creator-team.js", () => ({
      requireCreatorPermission: mockRequireCreatorPermission,
      checkCreatorPermission: mockCheckCreatorPermission,
      getCreatorMemberships: mockGetCreatorMemberships,
    }));
  },
  mountRoute: async (app) => {
    app.use("*", async (c: Context<RequestLoggerEnv>, next) => {
      c.set("logger", mockRequestLogger);
      await next();
    });
    const { projectRoutes } = await import(
      "../../src/routes/project.routes.js"
    );
    app.route("/api/projects", projectRoutes);
  },
  beforeEach: () => {
    // SELECT chain with leftJoin support
    // mockSelectWhere uses chainablePromise so it is both directly awaitable
    // (resolves to []) and supports further .orderBy().limit() chaining.
    mockSelect.mockReturnValue({ from: mockSelectFrom });
    mockSelectFrom.mockReturnValue({ leftJoin: mockLeftJoin, where: mockSelectWhere });
    mockLeftJoin.mockReturnValue({ leftJoin: mockLeftJoin, where: mockSelectWhere });
    mockSelectWhere.mockImplementation(() =>
      chainablePromise([], { orderBy: mockOrderBy }),
    );
    mockOrderBy.mockReturnValue({ limit: mockLimit });
    mockLimit.mockResolvedValue([]);

    // INSERT chain
    mockInsert.mockReturnValue({ values: mockInsertValues });
    mockInsertValues.mockReturnValue({ returning: mockInsertReturning });
    mockInsertReturning.mockResolvedValue([]);

    // UPDATE chain
    mockUpdate.mockReturnValue({ set: mockUpdateSet });
    mockUpdateSet.mockReturnValue({ where: mockUpdateWhere });
    mockUpdateWhere.mockImplementation(() =>
      chainablePromise(undefined, { returning: mockUpdateReturning }),
    );
    mockUpdateReturning.mockResolvedValue([]);

    // DELETE chain
    mockDelete.mockReturnValue({ where: mockDeleteWhere });
    mockDeleteWhere.mockResolvedValue(undefined);

    // Creator permissions: allowed by default, no creator memberships
    mockRequireCreatorPermission.mockResolvedValue(undefined);
    mockCheckCreatorPermission.mockResolvedValue(true);
    mockGetCreatorMemberships.mockResolvedValue([]);
  },
});

// ── Assertions ──

/** A refused existing row answers exactly as a missing row does. */
const expectMissingProject = async (res: Response): Promise<void> => {
  expect(res.status).toBe(404);
  expect(await res.json()).toStrictEqual(MISSING_PROJECT_BODY);
};

/** Nothing only a project row or the request would know reached a log line. */
const expectNothingPrivateLogged = (...rowValues: string[]): void => {
  const text = loggedText();
  for (const value of [...rowValues, "/api/projects", SUBMITTED_NAME]) {
    expect(text).not.toContain(value);
  }
};

/** A refused row request resolved the project and touched nothing else. */
const expectOnlyProjectLookup = (): void => {
  expect(mockSelectWhere).toHaveBeenCalledTimes(1);
  expect(mockLimit).not.toHaveBeenCalled();
  expect(mockInsert).not.toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(mockDelete).not.toHaveBeenCalled();
};

/** A refused create request generated no slug and wrote nothing. */
const expectNothingWritten = (): void => {
  expect(mockSelect).not.toHaveBeenCalled();
  expect(mockInsert).not.toHaveBeenCalled();
};

// ── Row-Addressed Routes ──

/** `app.request()` settles synchronously or not depending on the handler; tests await it. */
type HonoResponse = Response | Promise<Response>;

interface RowRoute {
  /** Human name used in test titles. */
  readonly name: string;
  /** Status an authorized caller receives. */
  readonly allowedStatus: number;
  readonly request: (id: string) => HonoResponse;
  /** Results an authorized request needs beyond the project lookup. */
  readonly allow: () => void;
}

const ROW_ROUTES: readonly RowRoute[] = [
  {
    name: "GET detail",
    allowedStatus: 200,
    request: (id) => ctx.app.request(`/api/projects/${id}`),
    allow: () => undefined,
  },
  {
    name: "PATCH",
    allowedStatus: 200,
    request: (id) =>
      ctx.app.request(`/api/projects/${id}`, {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ name: SUBMITTED_NAME }),
      }),
    allow: () => {
      mockUpdateReturning.mockResolvedValue([
        makeMockProject({ creatorId: "creator_1", name: SUBMITTED_NAME }),
      ]);
    },
  },
  {
    name: "DELETE",
    allowedStatus: 204,
    request: (id) => ctx.app.request(`/api/projects/${id}`, { method: "DELETE" }),
    allow: () => undefined,
  },
  {
    name: "GET events",
    allowedStatus: 200,
    request: (id) => ctx.app.request(`/api/projects/${id}/events`),
    allow: () => {
      mockLimit.mockResolvedValue([
        { event: makeMockCalendarEvent({ projectId: PROJECT_ID }), projectName: CREATOR_NAME },
      ]);
    },
  },
];

// ── Tests ──

describe("project routes", () => {
  // ── GET /api/projects ──

  describe("GET /api/projects", () => {
    it("returns paginated list of projects", async () => {
      const project = makeMockProject();
      mockLimit.mockResolvedValue([project]);

      const res = await ctx.app.request("/api/projects");
      const body = (await res.json()) as { items: unknown[]; nextCursor: string | null };

      expect(res.status).toBe(200);
      expect(body.items).toHaveLength(1);
      expect((body.items[0] as { id: string }).id).toBe(project.id);
      expect(body.nextCursor).toBeNull();
    });

    it("returns empty array when no projects", async () => {
      const res = await ctx.app.request("/api/projects");
      const body = (await res.json()) as { items: unknown[] };

      expect(res.status).toBe(200);
      expect(body.items).toHaveLength(0);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/projects");

      expect(res.status).toBe(401);
    });

    it("returns 403, before any project query, for a caller with no governance access and no manageable creator", async () => {
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/projects");

      expect(res.status).toBe(403);
      expect(mockGetCreatorMemberships).toHaveBeenCalledTimes(1);
      expect(mockGetCreatorMemberships).toHaveBeenCalledWith(USER_ID);
      expect(mockSelect).not.toHaveBeenCalled();
      expect(mockRequestLogger.warn).toHaveBeenCalledWith(
        { event: "authz_denial", userId: USER_ID, requiredRoles: ["stakeholder"] },
        "Authorization denied — insufficient permissions",
      );
    });

    describe("unfiltered list scope", () => {
      // The list handler joins its conditions with `and`, so each expected WHERE clause is
      // the visibility predicate wrapped the same way.
      it("applies no visibility predicate to an admin who is also a stakeholder", async () => {
        const { projects } = await import("../../src/db/schema/project.schema.js");
        ctx.auth.roles = ["admin", "stakeholder"];

        const res = await ctx.app.request("/api/projects");

        expect(res.status).toBe(200);
        expect(mockGetCreatorMemberships).not.toHaveBeenCalled();
        expect(mockSelectWhere).toHaveBeenCalledTimes(1);
        expect(mockSelectWhere).toHaveBeenCalledWith(undefined);
      });

      it("limits an admin who is not a stakeholder to creator projects, without a membership lookup", async () => {
        const { projects } = await import("../../src/db/schema/project.schema.js");
        ctx.auth.roles = ["admin"];

        const res = await ctx.app.request("/api/projects");

        expect(res.status).toBe(200);
        expect(mockGetCreatorMemberships).not.toHaveBeenCalled();
        expect(mockSelectWhere).toHaveBeenCalledTimes(1);
        expect(mockSelectWhere).toHaveBeenCalledWith(and(isNotNull(projects.creatorId)));
      });

      it("shows a stakeholder governance projects and the creators they can manage", async () => {
        const { projects } = await import("../../src/db/schema/project.schema.js");
        ctx.auth.roles = ["stakeholder"];
        mockGetCreatorMemberships.mockResolvedValue([
          { creatorId: "creator_owner", role: "owner" },
          { creatorId: "creator_editor", role: "editor" },
          { creatorId: "creator_viewer", role: "viewer" },
        ]);

        const res = await ctx.app.request("/api/projects");

        expect(res.status).toBe(200);
        expect(mockGetCreatorMemberships).toHaveBeenCalledTimes(1);
        expect(mockSelectWhere).toHaveBeenCalledTimes(1);
        expect(mockSelectWhere).toHaveBeenCalledWith(
          and(
            or(
              isNull(projects.creatorId),
              inArray(projects.creatorId, ["creator_owner", "creator_editor"]),
            ),
          ),
        );
      });

      it("shows a stakeholder with no manageable creator governance projects only", async () => {
        const { projects } = await import("../../src/db/schema/project.schema.js");
        ctx.auth.roles = ["stakeholder"];
        mockGetCreatorMemberships.mockResolvedValue([
          { creatorId: "creator_viewer", role: "viewer" },
        ]);

        const res = await ctx.app.request("/api/projects");

        expect(res.status).toBe(200);
        expect(mockGetCreatorMemberships).toHaveBeenCalledTimes(1);
        expect(mockSelectWhere).toHaveBeenCalledTimes(1);
        // No empty-ID `inArray`: governance rows alone.
        expect(mockSelectWhere).toHaveBeenCalledWith(and(isNull(projects.creatorId)));
      });

      it("shows a creator member with no org role only the creators they can manage", async () => {
        const { projects } = await import("../../src/db/schema/project.schema.js");
        ctx.auth.roles = [];
        mockGetCreatorMemberships.mockResolvedValue([
          { creatorId: "creator_owner", role: "owner" },
          { creatorId: "creator_viewer", role: "viewer" },
        ]);

        const res = await ctx.app.request("/api/projects");

        expect(res.status).toBe(200);
        expect(mockGetCreatorMemberships).toHaveBeenCalledTimes(1);
        expect(mockSelectWhere).toHaveBeenCalledTimes(1);
        expect(mockSelectWhere).toHaveBeenCalledWith(
          and(inArray(projects.creatorId, ["creator_owner"])),
        );
      });

      it("selects manageable creators by their matrix entry, not by role name", async () => {
        const { projects } = await import("../../src/db/schema/project.schema.js");
        const { CREATOR_ROLE_PERMISSIONS } = await import("@snc/shared");
        ctx.auth.roles = [];
        mockGetCreatorMemberships.mockResolvedValue([
          { creatorId: "creator_viewer", role: "viewer" },
        ]);
        // The matrix is a readonly `as const` object; this test alone lends `viewer` the
        // permission, so the selection must follow the matrix rather than a role allowlist.
        const viewerEntry = CREATOR_ROLE_PERMISSIONS.viewer as { manageScheduling: boolean };
        const original = viewerEntry.manageScheduling;
        viewerEntry.manageScheduling = true;

        try {
          const res = await ctx.app.request("/api/projects");

          expect(res.status).toBe(200);
          expect(mockSelectWhere).toHaveBeenCalledWith(
            and(inArray(projects.creatorId, ["creator_viewer"])),
          );
        } finally {
          viewerEntry.manageScheduling = original;
        }
      });
    });

    describe("creator-filtered list", () => {
      it("lets a creator member with no org role list their creator's projects, without governance rows", async () => {
        const { projects } = await import("../../src/db/schema/project.schema.js");
        ctx.auth.roles = [];

        const res = await ctx.app.request("/api/projects?creatorId=creator_1");

        expect(res.status).toBe(200);
        expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
          USER_ID,
          "creator_1",
          "manageScheduling",
          [],
        );
        expect(mockGetCreatorMemberships).not.toHaveBeenCalled();
        expect(mockSelectWhere).toHaveBeenCalledTimes(1);
        expect(mockSelectWhere).toHaveBeenCalledWith(and(eq(projects.creatorId, "creator_1")));
      });

      it("keeps governance projects in a stakeholder's creator-filtered list", async () => {
        const { projects } = await import("../../src/db/schema/project.schema.js");
        ctx.auth.roles = ["stakeholder"];

        const res = await ctx.app.request("/api/projects?creatorId=creator_1");

        expect(res.status).toBe(200);
        expect(mockSelectWhere).toHaveBeenCalledWith(
          and(or(eq(projects.creatorId, "creator_1"), isNull(projects.creatorId))),
        );
      });

      it("returns 403, without querying projects, when the creator permission is rejected", async () => {
        const { ForbiddenError } = await import("@snc/shared");
        ctx.auth.roles = [];
        mockRequireCreatorPermission.mockRejectedValueOnce(
          new ForbiddenError("Insufficient permissions"),
        );

        const res = await ctx.app.request("/api/projects?creatorId=creator_1");

        expect(res.status).toBe(403);
        expect(mockSelect).not.toHaveBeenCalled();
      });

      it("does not let the stakeholder role stand in for a rejected creator permission", async () => {
        const { ForbiddenError } = await import("@snc/shared");
        ctx.auth.roles = ["stakeholder"];
        mockRequireCreatorPermission.mockRejectedValueOnce(
          new ForbiddenError("Insufficient permissions"),
        );

        const res = await ctx.app.request("/api/projects?creatorId=creator_1");

        expect(res.status).toBe(403);
        expect(mockSelect).not.toHaveBeenCalled();
      });
    });
  });

  // ── GET /api/projects/:id ──

  describe("GET /api/projects/:id", () => {
    it("returns single project", async () => {
      const project = makeMockProject();
      mockSelectWhere.mockResolvedValue([project]);

      const res = await ctx.app.request(`/api/projects/${PROJECT_ID}`);
      const body = (await res.json()) as { project: { id: string } };

      expect(res.status).toBe(200);
      expect(body.project.id).toBe(project.id);
      expect(mockCheckCreatorPermission).not.toHaveBeenCalled();
    });
  });

  // ── POST /api/projects ──

  describe("POST /api/projects", () => {
    const create = async (body: Record<string, unknown>): Promise<Response> =>
      ctx.app.request("/api/projects", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      });

    it("creates project and returns 201", async () => {
      const project = makeMockProject();
      mockInsertReturning.mockResolvedValue([project]);

      const res = await create({ name: "New Album" });
      const body = (await res.json()) as { project: { id: string; name: string } };

      expect(res.status).toBe(201);
      expect(body.project.id).toBe(project.id);
      expect(body.project.name).toBe("New Album");
    });

    it("lets a creator member with manageScheduling and no org role create a project for their creator", async () => {
      const project = makeMockProject({ creatorId: "creator_1" });
      mockInsertReturning.mockResolvedValue([project]);
      ctx.auth.roles = [];

      const res = await create({ name: "Creator Album", creatorId: "creator_1" });
      const body = (await res.json()) as { project: { id: string; creatorId: string | null } };

      expect(res.status).toBe(201);
      expect(body.project.id).toBe(project.id);
      expect(body.project.creatorId).toBe("creator_1");
      expect(mockInsertValues).toHaveBeenCalledWith(
        expect.objectContaining({ creatorId: "creator_1", createdBy: USER_ID }),
      );
      expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
        USER_ID,
        "creator_1",
        "manageScheduling",
        [],
      );
    });

    it("returns the documented error envelope without echoing invalid input", async () => {
      const res = await create({ name: 42, privateNote: "submitted-secret" });
      const body = await res.json();

      expect(res.status).toBe(400);
      expect(body).toStrictEqual({
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: [{ path: ["name"], message: "Invalid type" }],
        },
      });
      expect(JSON.stringify(body)).not.toContain("submitted-secret");
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;

      const res = await create({ name: "New Album" });

      expect(res.status).toBe(401);
    });

    it("refuses governance creation without the stakeholder role, before generating a slug", async () => {
      ctx.auth.roles = [];

      const res = await create({ name: "New Album" });

      expect(res.status).toBe(403);
      expect(await res.json()).toStrictEqual({
        error: { code: "FORBIDDEN", message: "Insufficient permissions" },
      });
      expect(mockRequestLogger.warn).toHaveBeenCalledWith(
        { event: "authz_denial", userId: USER_ID, requiredRoles: ["stakeholder"] },
        "Authorization denied — insufficient permissions",
      );
      expectNothingWritten();
    });

    it("refuses creator creation when manageScheduling is rejected, before generating a slug", async () => {
      const { ForbiddenError } = await import("@snc/shared");
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Insufficient permissions"),
      );

      const res = await create({ name: "Creator Album", creatorId: "creator_1" });

      expect(res.status).toBe(403);
      expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
        USER_ID,
        "creator_1",
        "manageScheduling",
        ["stakeholder"],
      );
      expectNothingWritten();
    });

    it("does not let the stakeholder role stand in for a rejected creator permission on create", async () => {
      const { ForbiddenError } = await import("@snc/shared");
      ctx.auth.roles = ["stakeholder"];
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Insufficient permissions"),
      );

      const res = await create({ name: "Creator Album", creatorId: "creator_1" });

      expect(res.status).toBe(403);
      expectNothingWritten();
    });

    it("refuses an admin who is not a stakeholder governance creation", async () => {
      ctx.auth.roles = ["admin"];

      const res = await create({ name: "New Album" });

      expect(res.status).toBe(403);
      expect(mockRequestLogger.warn).toHaveBeenCalledWith(
        { event: "authz_denial", userId: USER_ID, requiredRoles: ["stakeholder"] },
        "Authorization denied — insufficient permissions",
      );
      expectNothingWritten();
    });

    it("does not treat an empty creator id as governance scope", async () => {
      const { ForbiddenError } = await import("@snc/shared");
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Insufficient permissions"),
      );

      const res = await create({ name: "Orphan Album", creatorId: "" });

      expect(res.status).toBe(403);
      expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
        USER_ID,
        "",
        "manageScheduling",
        ["stakeholder"],
      );
      expectNothingWritten();
    });
  });

  // ── PATCH /api/projects/:id ──

  describe("PATCH /api/projects/:id", () => {
    it("updates project name", async () => {
      const project = makeMockProject();
      const updated = makeMockProject({ name: "Updated Name" });

      mockSelectWhere.mockResolvedValueOnce([project]);
      mockUpdateReturning.mockResolvedValue([updated]);

      const res = await ctx.app.request(`/api/projects/${PROJECT_ID}`, {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ name: "Updated Name" }),
      });
      const body = (await res.json()) as { project: { name: string } };

      expect(res.status).toBe(200);
      expect(body.project.name).toBe("Updated Name");
    });

    it("marks project as completed and sets completedAt", async () => {
      const project = makeMockProject();
      const completed = makeMockProject({
        completed: true,
        completedAt: new Date("2026-03-19T12:00:00.000Z"),
      });

      mockSelectWhere.mockResolvedValueOnce([project]);
      mockUpdateReturning.mockResolvedValue([completed]);

      const res = await ctx.app.request(`/api/projects/${PROJECT_ID}`, {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ completed: true }),
      });
      const body = (await res.json()) as { project: { completed: boolean; completedAt: string | null } };

      expect(res.status).toBe(200);
      expect(body.project.completed).toBe(true);
      expect(body.project.completedAt).toBeTruthy();
    });

    it("reopens project and clears completedAt", async () => {
      const completed = makeMockProject({
        completed: true,
        completedAt: new Date("2026-03-19T12:00:00.000Z"),
      });
      const reopened = makeMockProject({ completed: false, completedAt: null });

      mockSelectWhere.mockResolvedValueOnce([completed]);
      mockUpdateReturning.mockResolvedValue([reopened]);

      const res = await ctx.app.request(`/api/projects/${PROJECT_ID}`, {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ completed: false }),
      });
      const body = (await res.json()) as { project: { completed: boolean; completedAt: string | null } };

      expect(res.status).toBe(200);
      expect(body.project.completed).toBe(false);
      expect(body.project.completedAt).toBeNull();
    });
  });

  // ── DELETE /api/projects/:id ──

  describe("DELETE /api/projects/:id", () => {
    it("deletes project and returns 204", async () => {
      mockSelectWhere.mockResolvedValueOnce([makeMockProject()]);

      const res = await ctx.app.request(`/api/projects/${PROJECT_ID}`, {
        method: "DELETE",
      });

      expect(res.status).toBe(204);
      expect(mockDeleteWhere).toHaveBeenCalledTimes(1);
    });
  });

  // ── GET /api/projects/:id/events ──

  describe("GET /api/projects/:id/events", () => {
    it("returns project timeline events", async () => {
      const project = makeMockProject();
      const event = makeMockCalendarEvent({ projectId: project.id });

      // Project lookup
      mockSelectWhere.mockResolvedValueOnce([project]);
      // Events query via leftJoin
      mockLimit.mockResolvedValueOnce([{ event, projectName: project.name }]);

      const res = await ctx.app.request(`/api/projects/${PROJECT_ID}/events`);
      const body = (await res.json()) as { items: unknown[]; nextCursor: string | null };

      expect(res.status).toBe(200);
      expect(body.items).toHaveLength(1);
      expect((body.items[0] as { id: string }).id).toBe(event.id);
    });

    it("includes completedAt in event response", async () => {
      const project = makeMockProject();
      const event = makeMockCalendarEvent({ projectId: project.id, completedAt: null });

      mockSelectWhere.mockResolvedValueOnce([project]);
      mockLimit.mockResolvedValueOnce([{ event, projectName: project.name }]);

      const res = await ctx.app.request(`/api/projects/${PROJECT_ID}/events`);
      const body = (await res.json()) as { items: Array<{ completedAt: string | null }> };

      expect(res.status).toBe(200);
      expect(body.items[0]!.completedAt).toBeNull();
    });
  });

  // ── Row-addressed authorization ──

  describe.each(ROW_ROUTES)("$name", (route) => {
    it("lets a creator member with manageScheduling and no org role through", async () => {
      ctx.auth.roles = [];
      mockSelectWhere.mockResolvedValueOnce([creatorProject()]);
      route.allow();

      const res = await route.request(PROJECT_ID);

      expect(res.status).toBe(route.allowedStatus);
      expect(mockCheckCreatorPermission).toHaveBeenCalledWith(
        USER_ID,
        "creator_1",
        "manageScheduling",
        [],
      );
      expect(mockRequireCreatorPermission).not.toHaveBeenCalled();
    });

    it("answers an existing governance row like a missing one when the caller is not a stakeholder", async () => {
      ctx.auth.roles = [];
      mockSelectWhere.mockResolvedValueOnce([governanceProject()]);

      const res = await route.request(PROJECT_ID);

      await expectMissingProject(res);
      expect(mockRequestLogger.warn).toHaveBeenCalledWith(
        {
          event: "authz_denial",
          userId: USER_ID,
          projectId: PROJECT_ID,
          requiredRoles: ["stakeholder"],
        },
        "Authorization denied — insufficient permissions",
      );
      expectNothingPrivateLogged(GOVERNANCE_SLUG, GOVERNANCE_NAME);
      expectOnlyProjectLookup();
    });

    it("answers an existing governance row like a missing one for an admin who is not a stakeholder", async () => {
      ctx.auth.roles = ["admin"];
      mockSelectWhere.mockResolvedValueOnce([governanceProject()]);

      const res = await route.request(PROJECT_ID);

      await expectMissingProject(res);
      expect(mockRequestLogger.warn).toHaveBeenCalledWith(
        {
          event: "authz_denial",
          userId: USER_ID,
          projectId: PROJECT_ID,
          requiredRoles: ["stakeholder"],
        },
        "Authorization denied — insufficient permissions",
      );
      expectOnlyProjectLookup();
    });

    it("answers an existing creator row like a missing one when manageScheduling is not granted", async () => {
      ctx.auth.roles = [];
      mockSelectWhere.mockResolvedValueOnce([creatorProject()]);
      mockCheckCreatorPermission.mockResolvedValue(false);

      const res = await route.request(PROJECT_ID);

      await expectMissingProject(res);
      expect(mockCheckCreatorPermission).toHaveBeenCalledWith(
        USER_ID,
        "creator_1",
        "manageScheduling",
        [],
      );
      expect(mockRequestLogger.warn).toHaveBeenCalledWith(
        {
          event: "creator_authz_denial",
          userId: USER_ID,
          projectId: PROJECT_ID,
          creatorId: "creator_1",
          permission: "manageScheduling",
        },
        "Creator permission denied",
      );
      expectNothingPrivateLogged(CREATOR_SLUG, CREATOR_NAME);
      expectOnlyProjectLookup();
    });

    it("does not let the stakeholder role stand in for manageScheduling on a creator row", async () => {
      ctx.auth.roles = ["stakeholder"];
      mockSelectWhere.mockResolvedValueOnce([creatorProject()]);
      mockCheckCreatorPermission.mockResolvedValue(false);

      const res = await route.request(PROJECT_ID);

      await expectMissingProject(res);
      expect(mockRequestLogger.warn).toHaveBeenCalledWith(
        {
          event: "creator_authz_denial",
          userId: USER_ID,
          projectId: PROJECT_ID,
          creatorId: "creator_1",
          permission: "manageScheduling",
        },
        "Creator permission denied",
      );
      expectOnlyProjectLookup();
    });

    it("answers a missing project with the same 404 and no denial log", async () => {
      mockSelectWhere.mockResolvedValueOnce([]);

      const res = await route.request(MISSING_ID);

      await expectMissingProject(res);
      expect(mockRequestLogger.warn).not.toHaveBeenCalled();
      expect(mockCheckCreatorPermission).not.toHaveBeenCalled();
      expectOnlyProjectLookup();
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;

      const res = await route.request(PROJECT_ID);

      expect(res.status).toBe(401);
      expect(mockSelect).not.toHaveBeenCalled();
    });
  });

  describe("project identifiers", () => {
    it("resolves project detail and timeline by slug for an authorized caller", async () => {
      const project = creatorProject();
      const event = makeMockCalendarEvent({ projectId: project.id });
      ctx.auth.roles = [];

      mockSelectWhere.mockResolvedValueOnce([project]);
      const detail = await ctx.app.request(`/api/projects/${CREATOR_SLUG}`);
      expect(detail.status).toBe(200);
      const detailBody = (await detail.json()) as { project: { id: string; slug: string } };
      expect(detailBody.project.id).toBe(project.id);
      expect(detailBody.project.slug).toBe(CREATOR_SLUG);

      mockSelectWhere.mockResolvedValueOnce([project]);
      mockLimit.mockResolvedValueOnce([{ event, projectName: project.name }]);
      const timeline = await ctx.app.request(`/api/projects/${CREATOR_SLUG}/events`);
      expect(timeline.status).toBe(200);
      const timelineBody = (await timeline.json()) as { items: Array<{ id: string }> };
      expect(timelineBody.items).toHaveLength(1);
      expect(timelineBody.items[0]!.id).toBe(event.id);
    });

    it("answers an unauthorized existing slug identically to an unknown slug with 404", async () => {
      ctx.auth.roles = [];

      mockSelectWhere.mockResolvedValueOnce([governanceProject()]);
      const existingSlug = await ctx.app.request(`/api/projects/${GOVERNANCE_SLUG}`);

      mockSelectWhere.mockResolvedValueOnce([]);
      const unknownSlug = await ctx.app.request("/api/projects/no-such-project-slug");

      await expectMissingProject(existingSlug);
      await expectMissingProject(unknownSlug);
      expectNothingPrivateLogged(GOVERNANCE_SLUG, GOVERNANCE_NAME);
    });
  });
});
