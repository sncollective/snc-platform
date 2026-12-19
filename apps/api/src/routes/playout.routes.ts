import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import { z } from "zod";

import {
  CreatePlayoutItemSchema,
  UpdatePlayoutItemSchema,
  EditorialModeSchema,
  BroadcastFeaturedLiveCreatorResponseSchema,
  UpdateFeaturedLiveCreatorSchema,
} from "@snc/shared";

import { validator } from "../lib/validator.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";
import {
  listPlayoutItems,
  getPlayoutItem,
  createPlayoutItem,
  updatePlayoutItem,
  deletePlayoutItem,
  retryPlayoutIngest,
} from "../services/playout.js";
import {
  setMode as editorialSetMode,
  armQueue as editorialArmQueue,
  takeQueue as editorialTakeQueue,
  setManualTier as editorialSetManualTier,
} from "../services/editorial-control.js";
import { createLiquidsoapClient, createStubLiquidsoapClient } from "../services/liquidsoap-client.js";
import { config } from "../config.js";
import { ERROR_400, ERROR_401, ERROR_403, ERROR_404, ERROR_409, ERROR_502 } from "../lib/openapi-errors.js";
import {
  getBroadcastFeaturedLiveCreator,
  setBroadcastFeaturedLiveCreator,
} from "../services/broadcast-carry.js";

// ── Liquidsoap client singleton (shared with playout-channels.init.ts pattern) ──
// Note: creator-scoped access to editorial routes arrives with the creator-enablement story.
// For now all editorial control routes are admin-only.
const getLiquidsoapClient = () =>
  config.LIQUIDSOAP_API_URL ? createLiquidsoapClient() : createStubLiquidsoapClient();

/** Playout item ID param (text, not UUID) */
const PlayoutIdParam = z.object({ id: z.string().min(1) });

/** Playout item management and Liquidsoap control. */
export const playoutRoutes = new Hono<AuthEnv>();

// Playout item routes require admin role.
// Note: paths under /channels/* live in playoutChannelRoutes (same /api/playout mount)
// and manage their own auth — track-event uses shared-secret auth, not session auth.
// Queue controls (status, skip, insert) are channel-named there too. No route may act
// on a channel the caller did not name: with several active playout channels nothing
// can resolve a "default" one.
playoutRoutes.use("/items", requireAuth, requireRole("admin"));
playoutRoutes.use("/items/*", requireAuth, requireRole("admin"));

playoutRoutes.get(
  "/broadcast/featured-live-creator",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Get the S/NC TV opt-in carry selection, active creators, and live carry lock.",
    tags: ["playout"],
    responses: {
      200: {
        description: "Broadcast featured-creator state",
        content: {
          "application/json": {
            schema: resolver(BroadcastFeaturedLiveCreatorResponseSchema),
          },
        },
      },
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  async (c) => c.json(await getBroadcastFeaturedLiveCreator()),
);

playoutRoutes.patch(
  "/broadcast/featured-live-creator",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Select or clear the S/NC TV carry target; force-clear confirms SRS disconnection first.",
    tags: ["playout"],
    responses: {
      200: {
        description: "Updated broadcast featured-creator state",
        content: {
          "application/json": {
            schema: resolver(BroadcastFeaturedLiveCreatorResponseSchema),
          },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
      409: ERROR_409,
      502: ERROR_502,
    },
  }),
  validator("json", UpdateFeaturedLiveCreatorSchema),
  async (c) => {
    const { creatorId, force } = c.req.valid("json");
    const result = await setBroadcastFeaturedLiveCreator(
      creatorId,
      force === undefined ? undefined : { force },
    );
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

// GET /items — list all playout items
playoutRoutes.get(
  "/items",
  describeRoute({
    description: "List all playout items for the broadcast queue.",
    tags: ["playout"],
    responses: {
      200: { description: "Playout items" },
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  async (c) => {
    const result = await listPlayoutItems();
    if (!result.ok) throw result.error;
    return c.json({ items: result.value });
  },
);

// GET /items/:id — get a single playout item
playoutRoutes.get(
  "/items/:id",
  describeRoute({
    description: "Get a single playout item by ID.",
    tags: ["playout"],
    responses: {
      200: { description: "Playout item" },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", PlayoutIdParam),
  async (c) => {
    const { id } = c.req.valid("param");
    const result = await getPlayoutItem(id);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

// POST /items — create a new playout item
playoutRoutes.post(
  "/items",
  describeRoute({
    description: "Create a new playout item in the broadcast queue.",
    tags: ["playout"],
    responses: {
      201: { description: "Created playout item" },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  validator("json", CreatePlayoutItemSchema),
  async (c) => {
    const body = c.req.valid("json");
    const result = await createPlayoutItem(body);
    if (!result.ok) throw result.error;
    return c.json(result.value, 201);
  },
);

// PATCH /items/:id — update a playout item
playoutRoutes.patch(
  "/items/:id",
  describeRoute({
    description: "Update an existing playout item.",
    tags: ["playout"],
    responses: {
      200: { description: "Updated playout item" },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", PlayoutIdParam),
  validator("json", UpdatePlayoutItemSchema),
  async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const result = await updatePlayoutItem(id, body);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

// DELETE /items/:id — delete a playout item
playoutRoutes.delete(
  "/items/:id",
  describeRoute({
    description: "Delete a playout item from the broadcast queue.",
    tags: ["playout"],
    responses: {
      200: { description: "Deletion confirmed" },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", PlayoutIdParam),
  async (c) => {
    const { id } = c.req.valid("param");
    const result = await deletePlayoutItem(id);
    if (!result.ok) throw result.error;
    return c.json({ ok: true });
  },
);

// POST /items/:id/retry — re-enqueue ingest for a failed playout item
playoutRoutes.post(
  "/items/:id/retry",
  describeRoute({
    description: "Reset a failed playout item to pending and re-enqueue the ingest job.",
    tags: ["playout"],
    responses: {
      200: { description: "Retry enqueued" },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
      409: { description: "Item is not in failed state" },
      422: { description: "Item has no source file" },
    },
  }),
  validator("param", PlayoutIdParam),
  async (c) => {
    const { id } = c.req.valid("param");
    const result = await retryPlayoutIngest(id);
    if (!result.ok) throw result.error;
    return c.json({ ok: true });
  },
);

// ── Editorial Control Routes (admin-only) ──
// Creator-scoped access arrives with the creator-enablement story. These routes
// are admin-only for the initial platform-admin editorial surface.

const ChannelIdParam = z.object({ channelId: z.string().min(1) });
const TierIdParam = z.object({ tierId: z.string().min(1) });

playoutRoutes.use("/channels/:channelId/editorial/*", requireAuth, requireRole("admin"));
playoutRoutes.use("/tiers/:tierId/editorial/*", requireAuth, requireRole("admin"));

// POST /channels/:channelId/editorial/mode — set editorial mode (auto|manual)
playoutRoutes.post(
  "/channels/:channelId/editorial/mode",
  describeRoute({
    description: "Set the editorial mode for a playout channel. Persists to DB and live-mutates the running engine.",
    tags: ["playout", "editorial"],
    responses: {
      200: { description: "Mode set" },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", ChannelIdParam),
  validator("json", z.object({ mode: EditorialModeSchema })),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const { mode } = c.req.valid("json");
    const result = await editorialSetMode(channelId, mode);
    if (!result.ok) throw result.error;
    return c.json({ ok: true });
  },
);

// POST /channels/:channelId/editorial/arm — arm or disarm the queue for take-over
playoutRoutes.post(
  "/channels/:channelId/editorial/arm",
  describeRoute({
    description: "Arm or disarm the channel queue for take-over. Transient live-only — not persisted to DB.",
    tags: ["playout", "editorial"],
    responses: {
      200: { description: "Arm state set" },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", ChannelIdParam),
  validator("json", z.object({ armed: z.boolean() })),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const { armed } = c.req.valid("json");
    const result = await editorialArmQueue(channelId, armed, getLiquidsoapClient());
    if (!result.ok) throw result.error;
    return c.json({ ok: true });
  },
);

// POST /channels/:channelId/editorial/take — arm + switch to auto (queue take-over)
playoutRoutes.post(
  "/channels/:channelId/editorial/take",
  describeRoute({
    description: "Arm the queue and ensure mode=auto (take-over). Persists mode=auto if needed (regenerate-restart) then arms live.",
    tags: ["playout", "editorial"],
    responses: {
      200: { description: "Take acknowledged" },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", ChannelIdParam),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const result = await editorialTakeQueue(channelId, getLiquidsoapClient());
    if (!result.ok) throw result.error;
    return c.json({ ok: true });
  },
);

// POST /channels/:channelId/editorial/manual — pin to a specific tier (manual mode)
playoutRoutes.post(
  "/channels/:channelId/editorial/manual",
  describeRoute({
    description: "Pin the channel to a specific editorial tier in manual mode. Persists mode=manual + tierId then regenerates and restarts.",
    tags: ["playout", "editorial"],
    responses: {
      200: { description: "Tier pinned" },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", ChannelIdParam),
  validator("json", z.object({ tierId: z.string().min(1) })),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const { tierId } = c.req.valid("json");
    const result = await editorialSetManualTier(channelId, tierId);
    if (!result.ok) throw result.error;
    return c.json({ ok: true });
  },
);
