import { randomUUID } from "node:crypto";

import { Hono } from "hono";
import type { Context } from "hono";
import type { PinoLogger } from "hono-pino";
import { describeRoute, resolver } from "hono-openapi";
import { eq, and, asc, or, isNull, isNotNull, gte, inArray } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import {
  CreateProjectSchema,
  UpdateProjectSchema,
  ProjectsQuerySchema,
  ProjectEventsQuerySchema,
  ProjectResponseSchema,
  ProjectsResponseSchema,
  CalendarEventsResponseSchema,
  CREATOR_ROLE_PERMISSIONS,
  ForbiddenError,
  NotFoundError,
} from "@snc/shared";
import type { Project, Role } from "@snc/shared";

import { validator } from "../lib/validator.js";
import { db } from "../db/connection.js";
import { projects } from "../db/schema/project.schema.js";
import { calendarEvents } from "../db/schema/calendar.schema.js";
import { creatorProfiles } from "../db/schema/creator.schema.js";
import { requireAuth } from "../middleware/require-auth.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import {
  ERROR_400,
  ERROR_401,
  ERROR_403,
  ERROR_404,
} from "../lib/openapi-errors.js";
import { buildCursorCondition, buildPaginatedResponse, decodeCursor } from "../lib/cursor.js";
import { toEventResponse } from "../lib/calendar-helpers.js";
import { rootLogger } from "../logging/logger.js";
import type { Logger } from "../logging/logger.js";
import {
  checkCreatorPermission,
  getCreatorMemberships,
  requireCreatorPermission,
} from "../services/creator-team.js";
import { generateUniqueSlug } from "../services/slug.js";
import { toISO, toISOOrNull } from "../lib/response-helpers.js";
import { ProjectIdParam } from "./route-params.js";

// ── Private Types ──

type ProjectRow = typeof projects.$inferSelect;

// ── Private Helpers ──

const toProjectResponse = (row: ProjectRow): Project => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  description: row.description,
  creatorId: row.creatorId ?? null,
  createdBy: row.createdBy,
  completed: row.completed,
  completedAt: toISOOrNull(row.completedAt),
  createdAt: toISO(row.createdAt),
  updatedAt: toISO(row.updatedAt),
});

const findProjectByIdOrSlug = async (param: string): Promise<ProjectRow | undefined> => {
  // UUID pattern: 8-4-4-4-12 hex chars
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(param);

  if (isUuid) {
    const [row] = await db.select().from(projects).where(eq(projects.id, param));
    return row;
  }

  const [row] = await db.select().from(projects).where(eq(projects.slug, param));
  return row;
};

/** Request-scoped logger, or the root logger where no request logger is installed. */
const requestLogger = (c: Context<AuthEnv>): PinoLogger | Logger =>
  c.var?.logger ?? rootLogger;

/** Org roles hydrated for this request by `requireAuth`. */
const getRoles = (c: Context<AuthEnv>): Role[] => c.get("roles");

/**
 * Refuse a caller who holds no `stakeholder` org role. No private row's existence is at
 * stake on this path, so the refusal is a logged 403.
 */
const denyWithoutStakeholder = (c: Context<AuthEnv>): never => {
  requestLogger(c).warn(
    { event: "authz_denial", userId: c.get("user").id, requiredRoles: ["stakeholder"] },
    "Authorization denied — insufficient permissions",
  );
  throw new ForbiddenError("Insufficient permissions");
};

/**
 * Authorize a collection or create request before any project is read or written.
 *
 * A governance scope (`creatorId === null`) requires the `stakeholder` org role; a creator
 * scope requires `manageScheduling` on that creator, with the platform-admin bypass inside
 * `requireCreatorPermission`. Both refusals are 403: no project row is addressed.
 */
const requireProjectAccess = async (
  c: Context<AuthEnv>,
  creatorId: string | null,
): Promise<void> => {
  if (creatorId === null) {
    if (!getRoles(c).includes("stakeholder")) denyWithoutStakeholder(c);
    return;
  }
  await requireCreatorPermission(c.get("user").id, creatorId, "manageScheduling", getRoles(c));
};

/**
 * Authorize a request against a project row that has already been resolved.
 *
 * A refusal is the same 404 as a missing row, so an id or slug cannot be used to tell an
 * existing project the caller may not access from one that does not exist; only the
 * server-side log records that a row existed. Only an explicit authorization refusal takes
 * this path — database and service failures propagate unchanged.
 */
const requireExistingProjectAccess = async (
  c: Context<AuthEnv>,
  row: ProjectRow,
): Promise<void> => {
  const user = c.get("user");

  if (row.creatorId === null) {
    if (!getRoles(c).includes("stakeholder")) {
      requestLogger(c).warn(
        {
          event: "authz_denial",
          userId: user.id,
          projectId: row.id,
          requiredRoles: ["stakeholder"],
        },
        "Authorization denied — insufficient permissions",
      );
      throw new NotFoundError("Project not found");
    }
    return;
  }

  const allowed = await checkCreatorPermission(
    user.id,
    row.creatorId,
    "manageScheduling",
    getRoles(c),
  );
  if (!allowed) {
    requestLogger(c).warn(
      {
        event: "creator_authz_denial",
        userId: user.id,
        projectId: row.id,
        creatorId: row.creatorId,
        permission: "manageScheduling",
      },
      "Creator permission denied",
    );
    throw new NotFoundError("Project not found");
  }
};

/**
 * Visibility predicate for the unfiltered project list, applied in SQL before pagination.
 *
 * Governance projects are visible to stakeholders only. Creator projects are visible for
 * creators whose membership role grants `manageScheduling` and, without a membership
 * lookup, to org admins — who see no governance rows unless they are also stakeholders.
 *
 * Returns `undefined` when no row is restricted. A caller with neither governance access nor
 * any manageable creator is refused with 403 before any project query runs.
 */
const resolveListVisibility = async (c: Context<AuthEnv>): Promise<SQL | undefined> => {
  const stakeholder = getRoles(c).includes("stakeholder");

  if (getRoles(c).includes("admin")) {
    return stakeholder ? undefined : isNotNull(projects.creatorId);
  }

  const manageableCreatorIds = (await getCreatorMemberships(c.get("user").id))
    .filter((membership) => CREATOR_ROLE_PERMISSIONS[membership.role].manageScheduling)
    .map((membership) => membership.creatorId);

  if (manageableCreatorIds.length === 0) {
    if (stakeholder) return isNull(projects.creatorId);
    denyWithoutStakeholder(c);
  }

  const creatorRows = inArray(projects.creatorId, manageableCreatorIds);
  return stakeholder ? or(isNull(projects.creatorId), creatorRows) : creatorRows;
};

// ── Public API ──

/**
 * Project CRUD for co-op governance stakeholders and authorized creator-team members.
 *
 * Governance projects (`creatorId === null`) require the `stakeholder` org role; creator
 * projects require `manageScheduling` on the project's creator, with the platform-admin
 * bypass. An `admin` role alone does not imply `stakeholder`.
 */
export const projectRoutes = new Hono<AuthEnv>();

projectRoutes.use("*", requireAuth);
// No router-wide role guard. Each handler authorizes once the project's tenant is known:
// a blanket requireRole("stakeholder") 403'd creator members who hold no org role before
// their creator permission was ever checked.

// ── GET /projects — List projects ──

projectRoutes.get(
  "/",
  describeRoute({
    description: "List projects with optional filters",
    tags: ["projects"],
    responses: {
      200: {
        description: "Paginated list of projects",
        content: {
          "application/json": {
            schema: resolver(ProjectsResponseSchema),
          },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  validator("query", ProjectsQuerySchema),
  async (c) => {
    const { creatorId, completed, cursor, limit } =
      c.req.valid("query");

    const conditions: SQL[] = [];

    if (creatorId !== undefined) {
      await requireProjectAccess(c, creatorId);
      // Stakeholders keep governance projects alongside the creator's; everyone else
      // sees the creator's projects only.
      conditions.push(
        getRoles(c).includes("stakeholder")
          ? or(eq(projects.creatorId, creatorId), isNull(projects.creatorId))!
          : eq(projects.creatorId, creatorId),
      );
    } else {
      const visibility = await resolveListVisibility(c);
      if (visibility !== undefined) conditions.push(visibility);
    }
    if (completed !== undefined) {
      conditions.push(eq(projects.completed, completed));
    }

    if (cursor) {
      const decoded = decodeCursor(cursor, {
        timestampField: "createdAt",
        idField: "id",
      });
      conditions.push(
        buildCursorCondition(projects.createdAt, projects.id, decoded, "asc"),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await db
      .select()
      .from(projects)
      .where(whereClause)
      .orderBy(asc(projects.createdAt), asc(projects.id))
      .limit(limit + 1);

    const { items: rawItems, nextCursor } = buildPaginatedResponse(
      rows,
      limit,
      (last) => ({
        createdAt: last.createdAt.toISOString(),
        id: last.id,
      }),
    );

    return c.json({ items: rawItems.map(toProjectResponse), nextCursor });
  },
);

// ── GET /projects/:id — Get single project ──

projectRoutes.get(
  "/:id",
  describeRoute({
    description: "Get a single project by ID or slug",
    tags: ["projects"],
    responses: {
      200: {
        description: "Project detail",
        content: {
          "application/json": {
            schema: resolver(ProjectResponseSchema),
          },
        },
      },
      401: ERROR_401,
      404: ERROR_404,
    },
  }),
  validator("param", ProjectIdParam),
  async (c) => {
    const { id } = c.req.valid("param");

    const row = await findProjectByIdOrSlug(id);

    if (!row) {
      throw new NotFoundError("Project not found");
    }

    await requireExistingProjectAccess(c, row);

    return c.json({ project: toProjectResponse(row) });
  },
);

// ── POST /projects — Create project ──

projectRoutes.post(
  "/",
  describeRoute({
    description: "Create a new project",
    tags: ["projects"],
    responses: {
      201: {
        description: "Project created",
        content: {
          "application/json": {
            schema: resolver(ProjectResponseSchema),
          },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  validator("json", CreateProjectSchema),
  async (c) => {
    const data = c.req.valid("json");
    const user = c.get("user");

    await requireProjectAccess(c, data.creatorId);

    const id = randomUUID();
    const now = new Date();

    const slug = await generateUniqueSlug(data.name, {
      table: projects,
      slugColumn: projects.slug,
    });

    const [project] = await db
      .insert(projects)
      .values({
        id,
        name: data.name,
        slug,
        description: data.description,
        creatorId: data.creatorId,
        createdBy: user.id,
        completed: false,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return c.json({ project: toProjectResponse(project!) }, 201);
  },
);

// ── PATCH /projects/:id — Update project ──

projectRoutes.patch(
  "/:id",
  describeRoute({
    description: "Update a project",
    tags: ["projects"],
    responses: {
      200: {
        description: "Updated project",
        content: {
          "application/json": {
            schema: resolver(ProjectResponseSchema),
          },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      404: ERROR_404,
    },
  }),
  validator("param", ProjectIdParam),
  validator("json", UpdateProjectSchema),
  async (c) => {
    const { id } = c.req.valid("param");
    const data = c.req.valid("json");

    const existing = await findProjectByIdOrSlug(id);

    if (!existing) {
      throw new NotFoundError("Project not found");
    }

    await requireExistingProjectAccess(c, existing);

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (data.name !== undefined) {
      updates.name = data.name;
      updates.slug = await generateUniqueSlug(data.name, {
        table: projects,
        slugColumn: projects.slug,
        excludeId: existing.id,
        idColumn: projects.id,
      });
    }
    if (data.description !== undefined) updates.description = data.description;
    if (data.completed !== undefined) {
      updates.completed = data.completed;
      if (data.completed) {
        updates.completedAt = new Date();
      } else {
        updates.completedAt = null;
      }
    }

    const [updated] = await db
      .update(projects)
      .set(updates)
      .where(eq(projects.id, existing.id))
      .returning();

    return c.json({ project: toProjectResponse(updated!) });
  },
);

// ── DELETE /projects/:id — Hard delete project ──

projectRoutes.delete(
  "/:id",
  describeRoute({
    description: "Hard delete a project",
    tags: ["projects"],
    responses: {
      204: { description: "Project deleted" },
      401: ERROR_401,
      404: ERROR_404,
    },
  }),
  validator("param", ProjectIdParam),
  async (c) => {
    const { id } = c.req.valid("param");

    const existing = await findProjectByIdOrSlug(id);

    if (!existing) {
      throw new NotFoundError("Project not found");
    }

    await requireExistingProjectAccess(c, existing);

    await db.delete(projects).where(eq(projects.id, existing.id));

    return c.body(null, 204);
  },
);

// ── GET /projects/:id/events — Project timeline ──

projectRoutes.get(
  "/:id/events",
  describeRoute({
    description: "List calendar events for a project (timeline)",
    tags: ["projects"],
    responses: {
      200: {
        description: "Paginated list of project calendar events",
        content: {
          "application/json": {
            schema: resolver(CalendarEventsResponseSchema),
          },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      404: ERROR_404,
    },
  }),
  validator("param", ProjectIdParam),
  validator("query", ProjectEventsQuerySchema),
  async (c) => {
    const { id } = c.req.valid("param");
    const { limit, cursor } = c.req.valid("query");

    const project = await findProjectByIdOrSlug(id);

    if (!project) {
      throw new NotFoundError("Project not found");
    }

    await requireExistingProjectAccess(c, project);

    const now = new Date();

    const conditions = [
      eq(calendarEvents.projectId, project.id),
      isNull(calendarEvents.deletedAt),
      or(
        gte(calendarEvents.startAt, now),
        and(
          eq(calendarEvents.eventType, "task"),
          isNull(calendarEvents.completedAt),
        ),
      )!,
    ];

    if (cursor) {
      const decoded = decodeCursor(cursor, {
        timestampField: "startAt",
        idField: "id",
      });
      conditions.push(
        buildCursorCondition(calendarEvents.startAt, calendarEvents.id, decoded, "asc"),
      );
    }

    const rows = await db
      .select({
        event: calendarEvents,
        projectName: projects.name,
        creatorName: creatorProfiles.displayName,
      })
      .from(calendarEvents)
      .leftJoin(projects, eq(calendarEvents.projectId, projects.id))
      .leftJoin(creatorProfiles, eq(calendarEvents.creatorId, creatorProfiles.id))
      .where(
        and(...conditions),
      )
      .orderBy(asc(calendarEvents.startAt), asc(calendarEvents.id))
      .limit(limit + 1);

    const { items: rawItems, nextCursor } = buildPaginatedResponse(
      rows,
      limit,
      (last) => ({
        startAt: last.event.startAt.toISOString(),
        id: last.event.id,
      }),
    );

    const items = rawItems.map((row) =>
      toEventResponse(row.event, row.projectName ?? null, row.creatorName ?? null),
    );

    return c.json({ items, nextCursor });
  },
);
