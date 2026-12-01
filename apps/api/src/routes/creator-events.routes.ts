import { randomUUID } from "node:crypto";

import { Hono } from "hono";
import type { Context } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import { eq, and, gt, gte, lte, or, asc, isNull } from "drizzle-orm";

import {
  CreateCalendarEventSchema,
  UpdateCalendarEventSchema,
  CalendarEventsQuerySchema,
  CalendarEventResponseSchema,
  CalendarEventsResponseSchema,
  NotFoundError,
  AppError,
} from "@snc/shared";
import type { CalendarEventsQuery } from "@snc/shared";

import { validator } from "../lib/validator.js";
import { db } from "../db/connection.js";
import { calendarEvents } from "../db/schema/calendar.schema.js";
import { creatorProfiles } from "../db/schema/creator.schema.js";
import { projects } from "../db/schema/project.schema.js";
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
import { requireCreatorPermission } from "../services/creator-team.js";
import { CreatorIdParam, CreatorEventParams } from "./route-params.js";

// ── Private Types ──

type CalendarEventRow = typeof calendarEvents.$inferSelect;

const getRoles = (c: Context<AuthEnv>): string[] =>
  (c.get("roles") as string[] | undefined) ?? [];

const findCreator = async (creatorId: string): Promise<{ id: string; displayName: string } | undefined> => {
  const rows = await db
    .select({ id: creatorProfiles.id, displayName: creatorProfiles.displayName })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.id, creatorId));
  return rows[0];
};

const findActiveEvent = async (eventId: string, creatorId: string): Promise<CalendarEventRow | undefined> => {
  const rows = await db
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.id, eventId),
        eq(calendarEvents.creatorId, creatorId),
        isNull(calendarEvents.deletedAt),
      ),
    );
  return rows[0];
};

// ── Public API ──

/** Creator calendar event CRUD. */
export const creatorEventRoutes = new Hono<AuthEnv>();

creatorEventRoutes.use("*", requireAuth);
// Authorization is per-creator, not org-wide: each handler calls
// requireCreatorPermission(..., "manageScheduling", ...), which admits creator-team
// members (owner/editor) managing their own page and bypasses for org admins. A blanket
// requireRole("stakeholder","admin") here previously 403'd creator members who lacked an
// org role before their per-creator permission was ever checked.

// ── GET /:creatorId/events — List creator events ──

creatorEventRoutes.get(
  "/:creatorId/events",
  describeRoute({
    description:
      "List events for a creator with optional date range and event type filter",
    tags: ["creator-events"],
    responses: {
      200: {
        description: "Paginated list of creator calendar events",
        content: {
          "application/json": {
            schema: resolver(CalendarEventsResponseSchema),
          },
        },
      },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", CreatorIdParam),
  validator("query", CalendarEventsQuerySchema),
  async (c) => {
    const { creatorId } = c.req.valid("param" as never) as { creatorId: string };
    const { from, to, eventType, projectId, cursor, limit } =
      c.req.valid("query" as never) as CalendarEventsQuery;
    const user = c.get("user");
    const roles = getRoles(c);

    const creator = await findCreator(creatorId);
    if (!creator) {
      throw new NotFoundError("Creator not found");
    }

    // Gated on manageScheduling (not viewPrivate) to keep the whole creator-events router
    // uniform with the write handlers — this list backs the creator-manage calendar surface,
    // not public reads. Loosen to viewPrivate if a viewer-facing creator calendar is added.
    await requireCreatorPermission(user.id, creatorId, "manageScheduling", roles);

    const conditions = [
      isNull(calendarEvents.deletedAt),
      eq(calendarEvents.creatorId, creatorId),
    ];

    if (from && to) {
      // Event is visible if it overlaps the date range:
      // startAt <= to AND (endAt >= from OR (endAt IS NULL AND startAt >= from))
      conditions.push(lte(calendarEvents.startAt, new Date(to)));
      conditions.push(
        or(
          gte(calendarEvents.endAt, new Date(from)),
          and(isNull(calendarEvents.endAt), gte(calendarEvents.startAt, new Date(from))),
        )!,
      );
    } else if (from) {
      conditions.push(
        or(
          gte(calendarEvents.startAt, new Date(from)),
          gte(calendarEvents.endAt, new Date(from)),
        )!,
      );
    } else if (to) {
      conditions.push(lte(calendarEvents.startAt, new Date(to)));
    }
    if (eventType) {
      conditions.push(eq(calendarEvents.eventType, eventType));
    }
    if (projectId) {
      conditions.push(eq(calendarEvents.projectId, projectId));
    }

    if (cursor) {
      const decoded = decodeCursor(cursor, {
        timestampField: "startAt",
        idField: "id",
      });
      conditions.push(
        buildCursorCondition(
          calendarEvents.startAt,
          calendarEvents.id,
          decoded,
          "asc",
        ),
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
      .where(and(...conditions))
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

    return c.json({
      items: rawItems.map((row) => toEventResponse(row.event, row.projectName ?? null, row.creatorName ?? null)),
      nextCursor,
    });
  },
);

// ── POST /:creatorId/events — Create creator event ──

creatorEventRoutes.post(
  "/:creatorId/events",
  describeRoute({
    description: "Create a new event for a creator",
    tags: ["creator-events"],
    responses: {
      201: {
        description: "Creator calendar event created",
        content: {
          "application/json": {
            schema: resolver(CalendarEventResponseSchema),
          },
        },
      },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", CreatorIdParam),
  validator("json", CreateCalendarEventSchema),
  async (c) => {
    const { creatorId } = c.req.valid("param" as never) as { creatorId: string };
    const data = c.req.valid("json");
    const user = c.get("user");
    const roles = getRoles(c);

    const creator = await findCreator(creatorId);
    if (!creator) {
      throw new NotFoundError("Creator not found");
    }

    await requireCreatorPermission(user.id, creatorId, "manageScheduling", roles);

    const id = randomUUID();
    const now = new Date();

    const [event] = await db
      .insert(calendarEvents)
      .values({
        id,
        title: data.title,
        description: data.description,
        startAt: new Date(data.startAt),
        endAt: data.endAt ? new Date(data.endAt) : null,
        allDay: data.allDay,
        eventType: data.eventType,
        location: data.location,
        visibility: data.visibility,
        projectId: data.projectId ?? null,
        createdBy: user.id,
        creatorId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return c.json({ event: toEventResponse(event!, null, creator.displayName) }, 201);
  },
);

// ── PATCH /:creatorId/events/:eventId — Update creator event ──

creatorEventRoutes.patch(
  "/:creatorId/events/:eventId",
  describeRoute({
    description: "Update a creator calendar event",
    tags: ["creator-events"],
    responses: {
      200: {
        description: "Updated creator calendar event",
        content: {
          "application/json": {
            schema: resolver(CalendarEventResponseSchema),
          },
        },
      },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", CreatorEventParams),
  validator("json", UpdateCalendarEventSchema),
  async (c) => {
    const { creatorId, eventId } = c.req.valid("param" as never) as { creatorId: string; eventId: string };
    const data = c.req.valid("json");
    const user = c.get("user");
    const roles = getRoles(c);

    await requireCreatorPermission(user.id, creatorId, "manageScheduling", roles);

    const existing = await findActiveEvent(eventId, creatorId);
    if (!existing) {
      throw new NotFoundError("Event not found");
    }

    const updates: Partial<typeof calendarEvents.$inferInsert> = { updatedAt: new Date() };
    if (data.title !== undefined) updates.title = data.title;
    if (data.description !== undefined) updates.description = data.description;
    if (data.startAt !== undefined) updates.startAt = new Date(data.startAt);
    if (data.endAt !== undefined)
      updates.endAt = data.endAt ? new Date(data.endAt) : null;
    if (data.allDay !== undefined) updates.allDay = data.allDay;
    if (data.eventType !== undefined) updates.eventType = data.eventType;
    if (data.location !== undefined) updates.location = data.location;
    if (data.projectId !== undefined) updates.projectId = data.projectId;
    if (data.visibility !== undefined) updates.visibility = data.visibility;

    await db
      .update(calendarEvents)
      .set(updates)
      .where(eq(calendarEvents.id, eventId));

    const [row] = await db
      .select({
        event: calendarEvents,
        projectName: projects.name,
        creatorName: creatorProfiles.displayName,
      })
      .from(calendarEvents)
      .leftJoin(projects, eq(calendarEvents.projectId, projects.id))
      .leftJoin(creatorProfiles, eq(calendarEvents.creatorId, creatorProfiles.id))
      .where(eq(calendarEvents.id, eventId));

    return c.json({ event: toEventResponse(row!.event, row!.projectName ?? null, row!.creatorName ?? null) });
  },
);

// ── DELETE /:creatorId/events/:eventId — Soft-delete creator event ──

creatorEventRoutes.delete(
  "/:creatorId/events/:eventId",
  describeRoute({
    description: "Soft-delete a creator calendar event",
    tags: ["creator-events"],
    responses: {
      204: { description: "Event deleted" },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", CreatorEventParams),
  async (c) => {
    const { creatorId, eventId } = c.req.valid("param" as never) as { creatorId: string; eventId: string };
    const user = c.get("user");
    const roles = getRoles(c);

    await requireCreatorPermission(user.id, creatorId, "manageScheduling", roles);

    const existing = await findActiveEvent(eventId, creatorId);
    if (!existing) {
      throw new NotFoundError("Event not found");
    }

    await db
      .update(calendarEvents)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(calendarEvents.id, eventId));

    return c.body(null, 204);
  },
);

// ── PATCH /:creatorId/events/:eventId/complete — Toggle task completion ──

// Creator-scoped sibling of the global `/api/calendar/events/:id/complete`. The
// global route gates on the org `stakeholder` role, which a creator-team member
// managing their own page need not hold; this one authorizes via
// `manageScheduling` on the creator, matching the other creator-event handlers.
creatorEventRoutes.patch(
  "/:creatorId/events/:eventId/complete",
  describeRoute({
    description: "Toggle completion status of a creator task event",
    tags: ["creator-events"],
    responses: {
      200: {
        description: "Updated creator calendar event with toggled completion",
        content: {
          "application/json": {
            schema: resolver(CalendarEventResponseSchema),
          },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", CreatorEventParams),
  async (c) => {
    const { creatorId, eventId } = c.req.valid("param" as never) as { creatorId: string; eventId: string };
    const user = c.get("user");
    const roles = getRoles(c);

    await requireCreatorPermission(user.id, creatorId, "manageScheduling", roles);

    const existing = await findActiveEvent(eventId, creatorId);
    if (!existing) {
      throw new NotFoundError("Event not found");
    }

    if (existing.eventType !== "task") {
      throw new AppError("INVALID_EVENT_TYPE", "Only task events can be completed", 400);
    }

    const now = new Date();
    const newCompletedAt = existing.completedAt === null ? now : null;

    await db
      .update(calendarEvents)
      .set({ completedAt: newCompletedAt, updatedAt: now })
      .where(eq(calendarEvents.id, eventId));

    const [row] = await db
      .select({
        event: calendarEvents,
        projectName: projects.name,
        creatorName: creatorProfiles.displayName,
      })
      .from(calendarEvents)
      .leftJoin(projects, eq(calendarEvents.projectId, projects.id))
      .leftJoin(creatorProfiles, eq(calendarEvents.creatorId, creatorProfiles.id))
      .where(eq(calendarEvents.id, eventId));

    return c.json({ event: toEventResponse(row!.event, row!.projectName ?? null, row!.creatorName ?? null) });
  },
);
