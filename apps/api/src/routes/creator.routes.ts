import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import { eq, and, desc, type SQL } from "drizzle-orm";

import {
  CreatorProfileResponseSchema,
  CreatorListQuerySchema,
  CreatorListResponseSchema,
  UpdateCreatorProfileSchema,
  NotFoundError,
  ValidationError,
} from "@snc/shared";

import { validator } from "../lib/validator.js";
import { db } from "../db/connection.js";
import { creatorProfiles } from "../db/schema/creator.schema.js";
import { requireAuth } from "../middleware/require-auth.js";
import { optionalAuth } from "../middleware/optional-auth.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { ERROR_400, ERROR_401, ERROR_403, ERROR_404 } from "../lib/openapi-errors.js";
import { buildCursorCondition, buildPaginatedResponse, decodeCursor } from "../lib/cursor.js";
import { requireCreatorPermission, getCreatorMemberships } from "../services/creator-team.js";
import { findCreatorChannelId } from "../services/channels.js";
import { getPressConfig } from "../services/press.js";
import { generateUniqueSlug } from "../services/slug.js";
import {
  batchGetContentCounts,
  batchGetSubscribedCreatorIds,
  batchGetSubscriberCounts,
  batchGetLastPublished,
} from "../services/creator-list.js";
import { findCreatorProfile, getContentCount, toProfileResponse } from "../lib/creator-helpers.js";
import { CreatorIdParam } from "./route-params.js";

// (no private helpers — getContentCount and toProfileResponse are in lib/creator-helpers.ts)

// ── Public API ──

/** Creator profile CRUD and discovery. */
export const creatorRoutes = new Hono<AuthEnv>();

// GET / — List creators
creatorRoutes.get(
  "/",
  describeRoute({
    description: "List creators with cursor-based pagination",
    tags: ["creators"],
    responses: {
      200: {
        description: "Paginated list of creators",
        content: {
          "application/json": { schema: resolver(CreatorListResponseSchema) },
        },
      },
      400: ERROR_400,
    },
  }),
  optionalAuth,
  validator("query", CreatorListQuerySchema),
  async (c) => {
    const { limit, cursor } = c.req.valid("query");

    // Active-only filter + optional cursor condition for keyset pagination
    const conditions: SQL[] = [eq(creatorProfiles.status, "active")];

    if (cursor) {
      const decoded = decodeCursor(cursor, {
        timestampField: "createdAt",
        idField: "id",
      });
      conditions.push(
        buildCursorCondition(
          creatorProfiles.createdAt,
          creatorProfiles.id,
          decoded,
          "desc",
        ),
      );
    }

    // Query with limit + 1 for next-page detection
    const rows = await db
      .select()
      .from(creatorProfiles)
      .where(and(...conditions))
      .orderBy(desc(creatorProfiles.createdAt), desc(creatorProfiles.id))
      .limit(limit + 1);

    const { items: rawRows, nextCursor } = buildPaginatedResponse(
      rows,
      limit,
      (last) => ({
        createdAt: last.createdAt.toISOString(),
        id: last.id,
      }),
    );

    // Batch-fetch content counts to avoid N+1 queries
    const countMap = await batchGetContentCounts(rawRows.map((r) => r.id));
    const items = rawRows.map((row) =>
      toProfileResponse(row, countMap.get(row.id) ?? 0),
    );

    // Enrich with canManage, subscription status, and KPIs
    const userId = (c.get("user") as { id: string } | undefined)?.id;
    const roles = (c.get("roles") ?? []) as string[];
    const isAdmin = roles.includes("admin");
    const isManageEligible = roles.includes("stakeholder") || isAdmin;
    const creatorIds = rawRows.map((r) => r.id);

    // Fetch all per-user / per-creator enrichment in one round-trip. The two
    // groups are independent (subscription+membership gated on userId; KPIs on
    // isManageEligible, no shared data), so they run concurrently rather than
    // in two sequential Promise.all blocks.
    const [subscribedIds, memberships, subscriberCounts, lastPublished] =
      await Promise.all([
        userId
          ? batchGetSubscribedCreatorIds(userId, creatorIds)
          : Promise.resolve(new Set<string>()),
        userId
          ? getCreatorMemberships(userId)
          : Promise.resolve([] as Array<{ creatorId: string; role: string }>),
        isManageEligible
          ? batchGetSubscriberCounts(creatorIds)
          : Promise.resolve(new Map<string, number>()),
        isManageEligible
          ? batchGetLastPublished(creatorIds)
          : Promise.resolve(new Map<string, string>()),
      ]);

    const memberCreatorIds = new Set(memberships.map((m) => m.creatorId));

    const enrichedItems = items.map((item) => {
      const canManage = isAdmin || memberCreatorIds.has(item.id);
      return {
        ...item,
        ...(userId ? { isSubscribed: subscribedIds.has(item.id) } : {}),
        ...(canManage ? { canManage: true } : {}),
        ...(isManageEligible
          ? {
              subscriberCount: subscriberCounts.get(item.id) ?? 0,
              lastPublishedAt: lastPublished.get(item.id) ?? null,
            }
          : {}),
      };
    });

    // Sort: subscribed creators first (stable sort preserves createdAt order within groups)
    if (userId) {
      enrichedItems.sort((a, b) => {
        const aSubscribed = subscribedIds.has(a.id) ? 1 : 0;
        const bSubscribed = subscribedIds.has(b.id) ? 1 : 0;
        return bSubscribed - aSubscribed;
      });
    }

    return c.json({ items: enrichedItems, nextCursor });
  },
);

// GET /:creatorId — Get creator profile
creatorRoutes.get(
  "/:creatorId",
  describeRoute({
    description: "Get a creator profile by ID",
    tags: ["creators"],
    responses: {
      200: {
        description: "Creator profile",
        content: {
          "application/json": {
            schema: resolver(CreatorProfileResponseSchema),
          },
        },
      },
      404: ERROR_404,
    },
  }),
  optionalAuth,
  validator("param", CreatorIdParam),
  async (c) => {
    const { creatorId } = c.req.valid("param");
    const profile = await findCreatorProfile(creatorId, { activeOnly: true });

    if (!profile) {
      throw new NotFoundError("Creator not found");
    }

    const [contentCount, pressConfig] = await Promise.all([
      getContentCount(profile.id),
      getPressConfig(profile.id),
    ]);
    if (!pressConfig.ok) throw pressConfig.error;
    const response = toProfileResponse(profile, contentCount, {
      hasPressKit: pressConfig.value.enabled,
    });
    return c.json(response);
  },
);

// PATCH /:creatorId — Update creator profile
creatorRoutes.patch(
  "/:creatorId",
  requireAuth,
  describeRoute({
    description: "Update a creator profile (owner/editor)",
    tags: ["creators"],
    responses: {
      200: {
        description: "Updated creator profile",
        content: {
          "application/json": {
            schema: resolver(CreatorProfileResponseSchema),
          },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  validator("param", CreatorIdParam),
  validator("json", UpdateCreatorProfileSchema),
  async (c) => {
    const { creatorId } = c.req.valid("param");
    const user = c.get("user");
    const body = c.req.valid("json");

    const profile = await findCreatorProfile(creatorId);
    if (!profile) {
      throw new NotFoundError("Creator profile not found");
    }

    await requireCreatorPermission(user.id, profile.id, "editProfile");

    // Regenerate handle when displayName changes and no explicit handle is provided
    let patchBody = body;
    if (patchBody.displayName && patchBody.displayName !== profile.displayName && !patchBody.handle) {
      const newHandle = await generateUniqueSlug(patchBody.displayName, {
        table: creatorProfiles,
        slugColumn: creatorProfiles.handle,
        excludeId: profile.id,
        idColumn: creatorProfiles.id,
        maxLength: 30,
        fallbackPrefix: "creator",
      });
      patchBody = { ...patchBody, handle: newHandle };
    }

    // Validate handle uniqueness before update
    if (patchBody.handle && patchBody.handle !== profile.handle) {
      const existing = await db
        .select({ id: creatorProfiles.id })
        .from(creatorProfiles)
        .where(eq(creatorProfiles.handle, patchBody.handle));
      if (existing.length > 0) {
        throw new ValidationError(`Handle '${patchBody.handle}' is already taken`);
      }
    }

    const [updated] = await db
      .update(creatorProfiles)
      .set({ ...patchBody, updatedAt: new Date() })
      .where(eq(creatorProfiles.id, profile.id))
      .returning();

    if (!updated) {
      throw new NotFoundError("Creator profile not found");
    }

    const contentCount = await getContentCount(profile.id);
    const response = toProfileResponse(updated, contentCount);
    return c.json(response);
  },
);

// GET /:creatorId/channel — Resolve creator's persistent channel id (team-members only)
creatorRoutes.get(
  "/:creatorId/channel",
  requireAuth,
  describeRoute({
    description: "Resolve a creator's persistent channel id. Returns null when not yet provisioned.",
    tags: ["creators"],
    responses: {
      200: {
        description: "Channel id (or null if unprovisioned)",
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["channelId"],
              properties: {
                channelId: { type: ["string", "null"] },
              },
            },
          },
        },
      },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", CreatorIdParam),
  async (c) => {
    const { creatorId } = c.req.valid("param");
    const user = c.get("user");
    const roles = c.get("roles") ?? [];

    // The manage UI routes by `handle ?? id`, so this param is usually a handle.
    // Resolve it to the canonical creator id (dual-mode, mirrors GET /:creatorId)
    // before the permission check + channel lookup — both match on the literal id.
    const profile = await findCreatorProfile(creatorId);
    if (!profile) {
      throw new NotFoundError("Creator not found");
    }

    await requireCreatorPermission(user.id, profile.id, "viewPrivate", roles as string[]);

    const channelId = await findCreatorChannelId(profile.id);
    return c.json({ channelId });
  },
);
