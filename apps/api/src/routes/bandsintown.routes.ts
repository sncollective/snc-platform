import { Hono } from "hono";
import type { Context } from "hono";
import { describeRoute, resolver } from "hono-openapi";

import {
  BandsintownConfigResponseSchema,
  BandsintownPublicShowsResponseSchema,
  NotFoundError,
  UpsertBandsintownConfigSchema,
} from "@snc/shared";

import { findCreatorProfile } from "../lib/creator-helpers.js";
import {
  ERROR_400,
  ERROR_401,
  ERROR_403,
  ERROR_404,
  ERROR_409,
  ERROR_429,
  ERROR_502,
} from "../lib/openapi-errors.js";
import { validator } from "../lib/validator.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { optionalAuth } from "../middleware/optional-auth.js";
import { rateLimiter } from "../middleware/rate-limit.js";
import { requireAuth } from "../middleware/require-auth.js";
import {
  BandsintownSyncCooldownError,
  disconnectBandsintown,
  getBandsintownConfig,
  listCreatorUpcomingShows,
  syncCreatorBandsintown,
  upsertBandsintownConfig,
} from "../services/bandsintown.js";
import { requireCreatorPermission } from "../services/creator-team.js";
import { CreatorIdParam } from "./route-params.js";

// ── Private Helpers ──

// Secondary limits on top of auth: each save and each manual sync is an upstream request.
const bandsintownSaveRateLimiter = rateLimiter({ windowMs: 60_000, max: 10 });
const bandsintownSyncRateLimiter = rateLimiter({ windowMs: 60_000, max: 5 });

/**
 * Resolve the creator for a manage route and admit only callers holding `manageScheduling`.
 * Like the press and creator-event manage routes this is not `activeOnly`, so a team can
 * connect an artist before the creator profile goes live.
 */
const requireBandsintownManager = async (c: Context<AuthEnv>): Promise<{ id: string }> => {
  const profile = await findCreatorProfile(c.req.param("creatorId") ?? "");
  if (!profile) throw new NotFoundError("Creator not found");
  const user = c.get("user");
  await requireCreatorPermission(user.id, profile.id, "manageScheduling", c.get("roles") ?? []);
  return profile;
};

// ── Public API ──

/** Creator Bandsintown connection: public cached shows, plus manage, sync and disconnect for managers. */
export const bandsintownRoutes = new Hono<AuthEnv>();

// GET /:creatorId/shows — Public cached upcoming shows for an active creator
bandsintownRoutes.get(
  "/:creatorId/shows",
  optionalAuth,
  describeRoute({
    description: "List a creator's upcoming shows cached from Bandsintown (active creators only; no upstream request)",
    tags: ["bandsintown"],
    responses: {
      200: {
        description: "Upcoming shows with the artist page link and last sync time",
        content: { "application/json": { schema: resolver(BandsintownPublicShowsResponseSchema) } },
      },
      404: ERROR_404,
    },
  }),
  validator("param", CreatorIdParam),
  async (c) => {
    const profile = await findCreatorProfile(c.req.valid("param").creatorId, { activeOnly: true });
    if (!profile) throw new NotFoundError("Creator not found");

    const result = await listCreatorUpcomingShows(profile.id);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

// GET /:creatorId/bandsintown — Read the connection for a manager
bandsintownRoutes.get(
  "/:creatorId/bandsintown",
  requireAuth,
  describeRoute({
    description: "Read a creator's Bandsintown connection (never includes the API key)",
    tags: ["bandsintown"],
    responses: {
      200: {
        description: "Bandsintown connection status",
        content: { "application/json": { schema: resolver(BandsintownConfigResponseSchema) } },
      },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", CreatorIdParam),
  async (c) => {
    const profile = await requireBandsintownManager(c);
    const result = await getBandsintownConfig(profile.id);
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    return c.json(result.value);
  },
);

// PUT /:creatorId/bandsintown — Validate and save the connection, syncing shows
bandsintownRoutes.put(
  "/:creatorId/bandsintown",
  bandsintownSaveRateLimiter,
  requireAuth,
  describeRoute({
    description: "Validate an artist against Bandsintown and save the connection, syncing its upcoming shows",
    tags: ["bandsintown"],
    responses: {
      200: {
        description: "Saved Bandsintown connection",
        content: { "application/json": { schema: resolver(BandsintownConfigResponseSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
      409: ERROR_409,
      429: ERROR_429,
      502: ERROR_502,
    },
  }),
  validator("param", CreatorIdParam),
  validator("json", UpsertBandsintownConfigSchema),
  async (c) => {
    const profile = await requireBandsintownManager(c);
    const result = await upsertBandsintownConfig(profile.id, c.req.valid("json"));
    if (!result.ok) throw result.error;
    c.header("Cache-Control", "no-store");
    return c.json(result.value);
  },
);

// POST /:creatorId/bandsintown/sync — Manual sync with a database-enforced cooldown
bandsintownRoutes.post(
  "/:creatorId/bandsintown/sync",
  bandsintownSyncRateLimiter,
  requireAuth,
  describeRoute({
    description: "Sync a creator's upcoming shows from Bandsintown now (cooldown applies)",
    tags: ["bandsintown"],
    responses: {
      200: {
        description: "Refreshed Bandsintown connection",
        content: { "application/json": { schema: resolver(BandsintownConfigResponseSchema) } },
      },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
      409: ERROR_409,
      429: ERROR_429,
      502: ERROR_502,
    },
  }),
  validator("param", CreatorIdParam),
  async (c) => {
    const profile = await requireBandsintownManager(c);
    const result = await syncCreatorBandsintown(profile.id);
    if (!result.ok) {
      // Headers set before the throw survive the error handler's response.
      if (result.error instanceof BandsintownSyncCooldownError) {
        c.header("Retry-After", String(result.error.details.retryAfterSeconds));
      }
      throw result.error;
    }
    c.header("Cache-Control", "no-store");
    return c.json(result.value);
  },
);

// DELETE /:creatorId/bandsintown — Disconnect and clear cached shows
bandsintownRoutes.delete(
  "/:creatorId/bandsintown",
  requireAuth,
  describeRoute({
    description: "Disconnect a creator from Bandsintown and clear its cached shows",
    tags: ["bandsintown"],
    responses: {
      204: { description: "Disconnected" },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", CreatorIdParam),
  async (c) => {
    const profile = await requireBandsintownManager(c);
    const result = await disconnectBandsintown(profile.id);
    if (!result.ok) throw result.error;
    return c.body(null, 204);
  },
);
