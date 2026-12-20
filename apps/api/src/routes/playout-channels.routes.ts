import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { and, eq } from "drizzle-orm";

import {
  AssignContentSchema,
  InsertQueueSourceSchema,
  RemoveContentSchema,
  TrackEventSchema,
} from "@snc/shared";

import { constantTimeSecretEqual } from "../lib/secrets.js";
import { validator } from "../lib/validator.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";
import { config } from "../config.js";
import { db } from "../db/connection.js";
import { channels } from "../db/schema/streaming.schema.js";
import {
  deactivatePlayoutChannel,
  ensurePlayout,
  listActivePlayoutChannels,
} from "../services/channels.js";
import { regenerateAndRestart, waitForHealth } from "../services/liquidsoap-config.js";
import { eventBus } from "../services/event-bus.js";
import { setAiringSource } from "../services/playout-live-state.js";
import type { AiringSource } from "../services/playout-live-state.js";
import { dispatchChannelGoLive } from "../services/notify-dispatch.js";
import { orchestrator } from "./playout-channels.init.js";
import { poolContentScope } from "../services/editorial-config.js";
import { resolvePoolNextUri } from "../services/editorial-control.js";

/** Playout channel queue management and Liquidsoap webhook endpoints. */
export const playoutChannelRoutes = new Hono<AuthEnv>();

// ── Input validators ──
// SQL is already parameterized, so these are not an injection boundary — they
// enforce the platform's input-validation convention (bounded, well-typed params)
// and keep the route surface explicit. The bounds match the creator-facing
// playout routes, which share these orchestrator methods.

/** `:channelId` path param. */
const ChannelIdParamSchema = z.object({
  channelId: z.string().min(1).max(128),
});

/** `:channelId` + `:entryId` path params (queue-entry routes). */
const ChannelEntryParamSchema = z.object({
  channelId: z.string().min(1).max(128),
  entryId: z.string().min(1).max(128),
});

/** Bounded content-search query. `q` is optional and length-capped. */
const ContentSearchQuerySchema = z.object({
  q: z.string().max(200).optional(),
});

const BEARER_PREFIX = "Bearer ";

/** Authenticate a Liquidsoap callback without putting its secret in the URL. */
const hasValidPlayoutCallbackSecret = (authorization: string | undefined): boolean => {
  const expected = config.PLAYOUT_CALLBACK_SECRET;
  if (!expected || !authorization?.startsWith(BEARER_PREFIX)) return false;

  return constantTimeSecretEqual(authorization.slice(BEARER_PREFIX.length), expected);
};

// ── Active Playout Channels (admin) ──

playoutChannelRoutes.get(
  "/channels",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "List active playout channels directly from the database.",
    tags: ["playout"],
    responses: {
      200: { description: "Active playout channels" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
    },
  }),
  async (c) => c.json({ channels: await listActivePlayoutChannels() }),
);

// ── Channel Creation (admin) ──

playoutChannelRoutes.post(
  "/channels",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Create a new playout channel.",
    tags: ["playout"],
    responses: {
      201: { description: "Channel created" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
      500: { description: "Internal server error" },
    },
  }),
  validator(
    "json",
    z.object({
      name: z.string().min(1).max(100),
    }),
  ),
  async (c) => {
    const { name } = c.req.valid("json");
    // Generate srsStreamName from name: lowercase, kebab-case, prefixed with "channel-"
    const srsStreamName =
      "channel-" +
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    const result = await ensurePlayout({ name, srsStreamName });
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 400 | 500,
      );
    }

    const regenResult = await regenerateAndRestart();
    const engineReady = regenResult.ok ? await waitForHealth() : false;

    return c.json({ ...result.value, engineRestarting: regenResult.ok, engineReady }, 201);
  },
);

// ── Channel Deactivation (admin) ──

playoutChannelRoutes.delete(
  "/channels/:channelId",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Deactivate a playout channel and regenerate config.",
    tags: ["playout"],
    responses: {
      200: { description: "Channel deactivated" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
      404: { description: "Channel not found" },
      409: { description: "Channel is protected as an active broadcast fallback playout channel" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const result = await deactivatePlayoutChannel(channelId);

    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 404 | 409 | 500,
      );
    }

    return c.json({ ok: true, ...result.value });
  },
);

// ── Track Event Webhook (Liquidsoap → API) ──

playoutChannelRoutes.post(
  "/channels/:channelId/track-event",
  describeRoute({
    description: "Receive a track-started event from Liquidsoap. Authenticated via shared secret.",
    tags: ["playout"],
    responses: {
      200: { description: "Event processed" },
      400: { description: "Invalid request" },
      401: { description: "Invalid callback secret" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  validator("json", TrackEventSchema),
  async (c) => {
    if (!hasValidPlayoutCallbackSecret(c.req.header("Authorization"))) {
      return c.json(
        { error: { code: "UNAUTHORIZED", message: "Invalid callback secret" } },
        401,
      );
    }

    const { channelId } = c.req.valid("param");
    const { uri } = c.req.valid("json");

    const result = await orchestrator.onTrackStarted(channelId, uri);
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 400 | 404 | 500,
      );
    }

    return c.json({ ok: true });
  },
);

// ── Input-Switch Webhook (Liquidsoap → API) ──

/** Body schema for the Liquidsoap fallback transition notification. */
const InputSwitchBodySchema = z.object({
  source: z.enum(["live", "queue", "fallback", "blank"]),
});

playoutChannelRoutes.post(
  "/broadcast/input-switch",
  describeRoute({
    description:
      "Receive a fallback-transition event from Liquidsoap. " +
      "Updates the in-memory airing-state holder and publishes a channel.live-state-changed event. " +
      "Authenticated via a PLAYOUT_CALLBACK_SECRET bearer token.",
    tags: ["playout"],
    responses: {
      200: { description: "Transition recorded" },
      401: { description: "Invalid or missing callback secret" },
      404: { description: "Broadcast channel not found" },
    },
  }),
  validator("json", InputSwitchBodySchema),
  async (c) => {
    if (!hasValidPlayoutCallbackSecret(c.req.header("Authorization"))) {
      return c.json(
        { error: { code: "UNAUTHORIZED", message: "Invalid callback secret" } },
        401,
      );
    }

    const { source } = c.req.valid("json");

    // Resolve the broadcast channel — ownership=platform, role=broadcast
    const [broadcastChannel] = await db
      .select({ id: channels.id })
      .from(channels)
      .where(
        and(
          eq(channels.ownership, "platform"),
          eq(channels.role, "broadcast"),
        ),
      );

    if (!broadcastChannel) {
      return c.json(
        { error: { code: "NOT_FOUND", message: "Broadcast channel not found" } },
        404,
      );
    }

    // Map "blank" to "fallback" for the holder — the distinction is not load-bearing
    // for any named consumer; both mean "not live".
    const airingSource: AiringSource = source === "blank" ? "fallback" : source;
    setAiringSource(airingSource);

    // Fire-and-forget — publish must never affect the webhook response
    eventBus.publish({
      type: "channel.live-state-changed",
      channelId: broadcastChannel.id,
      live: source === "live",
    });

    // Notify-me subscribers when the broadcast takes a creator (a real go-live
    // edge); the per-channel cooldown handles flapping.
    if (source === "live") {
      void dispatchChannelGoLive(broadcastChannel.id);
    }

    return c.json({ ok: true });
  },
);

// ── Channel Queue Status (admin) ──

playoutChannelRoutes.get(
  "/channels/:channelId/queue",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Get the current queue status for a playout channel.",
    tags: ["playout"],
    responses: {
      200: { description: "Channel queue status" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
      404: { description: "Channel not found" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const result = await orchestrator.getChannelQueueStatus(channelId);
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 404 | 500,
      );
    }
    return c.json(result.value);
  },
);

// ── Queue Operations (admin) ──

playoutChannelRoutes.post(
  "/channels/:channelId/queue/items",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Insert an item into the channel queue at a given position.",
    tags: ["playout"],
    responses: {
      201: { description: "Queue entry created" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
      404: { description: "Playout item not found" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  validator("json", InsertQueueSourceSchema),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const { playoutItemId, contentId, position } = c.req.valid("json");
    // The schema's exactly-one-of refine guarantees precisely one source is set.
    const source =
      playoutItemId !== undefined ? { playoutItemId } : { contentId: contentId! };
    const result = await orchestrator.insertIntoQueue(channelId, source, position);
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 400 | 404 | 500,
      );
    }
    return c.json(result.value, 201);
  },
);

playoutChannelRoutes.delete(
  "/channels/:channelId/queue/items/:entryId",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Remove a queued item from the channel queue.",
    tags: ["playout"],
    responses: {
      200: { description: "Queue entry removed" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
      404: { description: "Queue entry not found" },
      409: { description: "Cannot remove currently playing item" },
    },
  }),
  validator("param", ChannelEntryParamSchema),
  async (c) => {
    const { channelId, entryId } = c.req.valid("param");
    const result = await orchestrator.removeFromQueue(channelId, entryId);
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 404 | 409 | 500,
      );
    }
    return c.json({ ok: true });
  },
);

playoutChannelRoutes.post(
  "/channels/:channelId/skip",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Skip the currently playing track on a channel.",
    tags: ["playout"],
    responses: {
      200: { description: "Track skipped" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const result = await orchestrator.skip(channelId);
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 400 | 500,
      );
    }
    return c.json({ ok: true });
  },
);

// ── Content Pool (admin) ──

playoutChannelRoutes.get(
  "/channels/:channelId/content/search",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Search for items available to add to a channel's content pool.",
    tags: ["playout"],
    responses: {
      200: { description: "Search results" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  validator("query", ContentSearchQuerySchema),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const { q } = c.req.valid("query");
    const result = await orchestrator.searchAvailableContent(channelId, q ?? "");
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 500,
      );
    }
    return c.json({ items: result.value });
  },
);

playoutChannelRoutes.get(
  "/channels/:channelId/content",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "List content pool items for a channel.",
    tags: ["playout"],
    responses: {
      200: { description: "Content pool items" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const result = await orchestrator.listContent(channelId);
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 500,
      );
    }
    return c.json({ items: result.value });
  },
);

playoutChannelRoutes.post(
  "/channels/:channelId/content",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Assign playout items and/or creator content to a channel's content pool.",
    tags: ["playout"],
    responses: {
      200: { description: "Items assigned" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  validator("json", AssignContentSchema),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const { playoutItemIds, contentIds } = c.req.valid("json");
    const result = await orchestrator.assignContent(
      channelId,
      playoutItemIds ?? [],
      contentIds,
    );
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 500,
      );
    }
    return c.json({ ok: true });
  },
);

playoutChannelRoutes.delete(
  "/channels/:channelId/content",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description: "Remove playout items and/or creator content from a channel's content pool.",
    tags: ["playout"],
    responses: {
      200: { description: "Items removed" },
      400: { description: "Invalid request" },
      401: { description: "Unauthorized" },
      403: { description: "Forbidden" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  validator("json", RemoveContentSchema),
  async (c) => {
    const { channelId } = c.req.valid("param");
    const { playoutItemIds, contentIds } = c.req.valid("json");
    const result = await orchestrator.removeContent(
      channelId,
      playoutItemIds ?? [],
      contentIds,
    );
    if (!result.ok) {
      return c.json(
        { error: { code: result.error.code, message: result.error.message } },
        result.error.statusCode as 500,
      );
    }
    return c.json({ ok: true });
  },
);

// ── Pool / Next Callback (Liquidsoap → API) ──
// Called by the rendered `.liq` via `request.dynamic` with an Authorization bearer header.
// The render treats the plain-text response body as the next URI to play.
// An empty body signals "no content available" and the pool source is not-ready (safe for fallback).
// Auth: shared-secret guard (same pattern as track-event / input-switch).
// NOT behind requireAuth/requireRole — this is a Liquidsoap container callback.

playoutChannelRoutes.get(
  "/channels/:channelId/pool/next",
  describeRoute({
    description:
      "Fetch the next pool URI for a channel (Liquidsoap request.dynamic callback). " +
      "Returns the URI as plain text or empty body when the pool is empty. " +
      "Authenticated via a PLAYOUT_CALLBACK_SECRET bearer token.",
    tags: ["playout"],
    responses: {
      200: { description: "Next pool URI (plain text) or empty body" },
      400: { description: "Invalid request" },
      401: { description: "Invalid or missing callback secret" },
    },
  }),
  validator("param", ChannelIdParamSchema),
  async (c) => {
    if (!hasValidPlayoutCallbackSecret(c.req.header("Authorization"))) {
      // Return 401 with empty body so the Liquidsoap request.dynamic receives an error,
      // not a URI string. The pool source will be not-ready and the fallback skips through.
      c.status(401);
      return c.text("");
    }

    const { channelId } = c.req.valid("param");

    // Resolve the channel's ownership to determine pool scope
    const [channel] = await db
      .select({
        id: channels.id,
        ownership: channels.ownership,
        creatorId: channels.creatorId,
      })
      .from(channels)
      .where(eq(channels.id, channelId));

    if (!channel) {
      // Channel not found — return empty body so pool is not-ready, not an error
      return c.text("");
    }

    const scope = poolContentScope(channel);
    const uri = await resolvePoolNextUri(channelId, scope);

    // Return the URI as plain text (empty string when pool is empty)
    return c.text(uri ?? "");
  },
);
