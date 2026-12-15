import { Hono } from "hono";
import type { Context } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";

import { DESTINATION_NOT_CREATED_SEARCH_PARAM } from "@snc/shared";
import type { CreateSimulcastDestination } from "@snc/shared";

import { validator } from "../lib/validator.js";
import { requireAuth } from "../middleware/require-auth.js";
import {
  getScopedRateLimitMax,
  OAUTH_CALLBACK_RATE_LIMIT_MAX,
  OAUTH_START_RATE_LIMIT_MAX,
  rateLimiter,
} from "../middleware/rate-limit.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { requireCreatorPermission } from "../services/creator-team.js";
import {
  startTwitchConnect,
  handleTwitchCallback,
  startYouTubeConnect,
  handleYouTubeCallback,
} from "../services/streaming-connect.js";
import { createCreatorSimulcastDestination } from "../services/simulcast.js";
import { config } from "../config.js";
import { rootLogger } from "../logging/logger.js";
import {
  ERROR_400,
  ERROR_401,
  ERROR_403,
  ERROR_429,
  ERROR_503,
} from "../lib/openapi-errors.js";

// ── Param Schemas ──

const StartConnectBody = z.object({
  creatorId: z.string().min(1),
});

const CallbackQuery = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});

// ── Shared Responses ──

const REDIRECT_AFTER_CONNECT = {
  302: {
    description:
      "Redirect to the creator's streaming page, carrying destinationNotCreated=<platform> when the simulcast destination was not auto-created",
  },
  400: ERROR_400,
  429: ERROR_429,
};

// ── Private Helpers ──

/**
 * Finish a successful connect: auto-create the creator's inactive simulcast destination, then
 * redirect to the streaming page that lists it.
 *
 * The auto-creation is best-effort and never fails the connect. When the service refuses it or
 * throws, the failure is logged with ids only — the destination carries the stream key, which a
 * thrown driver error can echo — and the redirect carries `DESTINATION_NOT_CREATED_SEARCH_PARAM`
 * so the page can say the destination was not created. The OAuth state is consumed before this
 * step and the authorization code is single-use, so the request cannot be retried: failing it
 * would trade a connected account for an error page.
 */
async function completeConnect(
  c: Context<AuthEnv>,
  userId: string,
  creatorId: string,
  destination: CreateSimulcastDestination,
): Promise<Response> {
  const ids = { userId, creatorId, platform: destination.platform };
  const logger = c.var?.logger ?? rootLogger;
  const logMessage = "Simulcast destination not auto-created after streaming connect";

  let created = true;
  try {
    const result = await createCreatorSimulcastDestination(userId, creatorId, destination);
    if (!result.ok) {
      created = false;
      logger.warn({ ...ids, reason: result.error.code }, logMessage);
    }
  } catch (e) {
    created = false;
    logger.error({ ...ids, reason: e instanceof Error ? e.name : "non-error" }, logMessage);
  }

  const streamingPage = `${config.BETTER_AUTH_URL}/creators/${creatorId}/manage/streaming`;
  if (created) return c.redirect(streamingPage, 302);

  const search = new URLSearchParams({
    [DESTINATION_NOT_CREATED_SEARCH_PARAM]: destination.platform,
  });
  return c.redirect(`${streamingPage}?${search.toString()}`, 302);
}

// ── Router ──

/** Streaming account connect routes — OAuth flows for Twitch and YouTube. */
export const streamingConnectRoutes = new Hono<AuthEnv>();

const connectStartLimiter = rateLimiter({
  windowMs: 60_000,
  max: getScopedRateLimitMax(config, OAUTH_START_RATE_LIMIT_MAX),
});
const connectCallbackLimiter = rateLimiter({
  windowMs: 60_000,
  max: getScopedRateLimitMax(config, OAUTH_CALLBACK_RATE_LIMIT_MAX),
});

// Both platforms share each bucket. Start limiting precedes authentication, validation,
// permission queries, and state allocation; callbacks are bounded before query validation.
streamingConnectRoutes.use("/twitch/start", connectStartLimiter);
streamingConnectRoutes.use("/youtube/start", connectStartLimiter);
streamingConnectRoutes.use("/twitch/callback", connectCallbackLimiter);
streamingConnectRoutes.use("/youtube/callback", connectCallbackLimiter);

// ── POST /twitch/start ──

streamingConnectRoutes.post(
  "/twitch/start",
  describeRoute({
    description: "Initiate Twitch OAuth connect for streaming — returns authorization URL",
    tags: ["streaming-connect"],
    responses: {
      200: { description: "Authorization URL" },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      429: ERROR_429,
      503: ERROR_503,
    },
  }),
  requireAuth,
  validator("json", StartConnectBody),
  async (c) => {
    const user = c.get("user");
    const { creatorId } = c.req.valid("json");

    await requireCreatorPermission(
      user.id,
      creatorId,
      "manageStreaming",
      c.get("roles"),
    );

    const result = startTwitchConnect(user.id, creatorId);
    if (!result.ok) throw result.error;

    return c.json({ authorizationUrl: result.value.authorizationUrl });
  },
);

// ── GET /twitch/callback ──

streamingConnectRoutes.get(
  "/twitch/callback",
  describeRoute({
    description: "Handle Twitch OAuth callback — create simulcast destination and redirect",
    tags: ["streaming-connect"],
    responses: REDIRECT_AFTER_CONNECT,
  }),
  validator("query", CallbackQuery),
  async (c) => {
    const { code, state } = c.req.valid("query");
    const result = await handleTwitchCallback(code, state);

    if (!result.ok) {
      // For state errors we don't have a creatorId — redirect to login
      const isStateError =
        result.error.code === "TWITCH_INVALID_STATE" ||
        result.error.code === "TWITCH_STATE_EXPIRED" ||
        result.error.code === "TWITCH_WRONG_PLATFORM";

      if (isStateError) {
        return c.redirect(`${config.BETTER_AUTH_URL}/login?error=${result.error.code}`, 302);
      }
      throw result.error;
    }

    const { credentials, userId, creatorId } = result.value;

    return completeConnect(c, userId, creatorId, {
      platform: "twitch",
      label: "Twitch",
      rtmpUrl: credentials.rtmpUrl,
      streamKey: credentials.streamKey,
    });
  },
);

// ── POST /youtube/start ──

streamingConnectRoutes.post(
  "/youtube/start",
  describeRoute({
    description: "Initiate YouTube OAuth connect for streaming — returns authorization URL",
    tags: ["streaming-connect"],
    responses: {
      200: { description: "Authorization URL" },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      429: ERROR_429,
      503: ERROR_503,
    },
  }),
  requireAuth,
  validator("json", StartConnectBody),
  async (c) => {
    const user = c.get("user");
    const { creatorId } = c.req.valid("json");

    await requireCreatorPermission(
      user.id,
      creatorId,
      "manageStreaming",
      c.get("roles"),
    );

    const result = startYouTubeConnect(user.id, creatorId);
    if (!result.ok) throw result.error;

    return c.json({ authorizationUrl: result.value.authorizationUrl });
  },
);

// ── GET /youtube/callback ──

streamingConnectRoutes.get(
  "/youtube/callback",
  describeRoute({
    description: "Handle YouTube OAuth callback — create simulcast destination and redirect",
    tags: ["streaming-connect"],
    responses: REDIRECT_AFTER_CONNECT,
  }),
  validator("query", CallbackQuery),
  async (c) => {
    const { code, state } = c.req.valid("query");
    const result = await handleYouTubeCallback(code, state);

    if (!result.ok) {
      const isStateError =
        result.error.code === "YOUTUBE_INVALID_STATE" ||
        result.error.code === "YOUTUBE_STATE_EXPIRED" ||
        result.error.code === "YOUTUBE_WRONG_PLATFORM";

      if (isStateError) {
        return c.redirect(`${config.BETTER_AUTH_URL}/login?error=${result.error.code}`, 302);
      }
      throw result.error;
    }

    const { credentials, userId, creatorId } = result.value;

    return completeConnect(c, userId, creatorId, {
      platform: "youtube",
      label: "YouTube",
      rtmpUrl: credentials.rtmpUrl,
      streamKey: credentials.streamKey,
    });
  },
);
