import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";

import {
  ConfirmMailingListResponseSchema,
  ConfirmMailingListSchema,
  SubscribeMailingListResponseSchema,
  SubscribeMailingListSchema,
} from "@snc/shared";

import { config } from "../config.js";
import { ERROR_400, ERROR_429 } from "../lib/openapi-errors.js";
import { getClientIp } from "../lib/request-helpers.js";
import { validator } from "../lib/validator.js";
import type { LoggingEnv } from "../middleware/logging-env.js";
import { getScopedRateLimitMax, rateLimiter } from "../middleware/rate-limit.js";
import { rootLogger } from "../logging/logger.js";
import {
  confirmMailingListSubscription,
  subscribeToMailingList,
} from "../services/mailing-list.js";

// ── Rate Limits ──

/** Signups per minute per client address: a double-opt-in email leaves for each one. */
export const MAILING_LIST_SUBSCRIBE_RATE_LIMIT_MAX = 5;
/** Confirmation attempts per minute per client address: each one verifies a signed token. */
export const MAILING_LIST_CONFIRM_RATE_LIMIT_MAX = 20;

const subscribeLimiter = rateLimiter({
  windowMs: 60_000,
  max: getScopedRateLimitMax(config, MAILING_LIST_SUBSCRIBE_RATE_LIMIT_MAX),
});
const confirmLimiter = rateLimiter({
  windowMs: 60_000,
  max: getScopedRateLimitMax(config, MAILING_LIST_CONFIRM_RATE_LIMIT_MAX),
});

// ── Route-private Helpers ──

/** A confirmation response is for one request and must not be cached. */
const noStore: MiddlewareHandler<LoggingEnv> = async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
};

// ── Route ──

/**
 * Public double-opt-in mailing-list endpoints, mounted at `/api/mailing-list`. No
 * authentication: the signup is anonymous, and the signed confirmation link is the only
 * credential. There is no GET on either path, so nothing here can be triggered by a mail
 * scanner fetching a link.
 */
export const mailingListRoutes = new Hono<LoggingEnv>();

mailingListRoutes.post(
  "/subscribe",
  subscribeLimiter,
  describeRoute({
    description:
      "Record a mailing-list signup and send a confirmation email with a signed link valid " +
      "for 48 hours. Double opt-in: the address becomes a subscriber only once that link is " +
      "used. Every accepted submission answers the same `201`, whether the address is new, " +
      "pending, active or unsubscribed, and whether or not an email was sent, so the response " +
      "cannot be used to learn whether an address is on the list. Consent must be exactly `true` " +
      "and the policy and consent-text versions must be the current ones.",
    tags: ["mailing-list"],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          // @ts-expect-error — hono-openapi handles ResolverReturnType in requestBody at runtime (rhinobase/hono-openapi#145)
          schema: resolver(SubscribeMailingListSchema),
        },
      },
    },
    responses: {
      201: {
        description: "Submission accepted",
        content: { "application/json": { schema: resolver(SubscribeMailingListResponseSchema) } },
      },
      400: ERROR_400,
      429: ERROR_429,
    },
  }),
  validator("json", SubscribeMailingListSchema),
  async (c) => {
    const logger = c.var?.logger ?? rootLogger;
    const result = await subscribeToMailingList(c.req.valid("json"), logger);
    if (!result.ok) throw result.error;

    logger.info(
      {
        event: "mailing_list_subscribe",
        subscriberId: result.value.subscriberId,
        confirmationSent: result.value.confirmationSent,
        ip: getClientIp(c),
      },
      "Mailing-list signup accepted",
    );
    // Only `submitted` leaves the service's outcome: the rest would enumerate addresses.
    return c.json({ submitted: result.value.submitted }, 201);
  },
);

mailingListRoutes.post(
  "/confirm",
  noStore,
  confirmLimiter,
  describeRoute({
    description:
      "Confirm a mailing-list signup with the signed token from the confirmation email. Moves " +
      "a pending or unsubscribed subscriber to active; an already-active subscriber is left as " +
      "is. A malformed, tampered, expired or superseded token, or one for a subscriber that no " +
      "longer exists, is the same `400`. Sends `Cache-Control: no-store`.",
    tags: ["mailing-list"],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          // @ts-expect-error — hono-openapi handles ResolverReturnType in requestBody at runtime (rhinobase/hono-openapi#145)
          schema: resolver(ConfirmMailingListSchema),
        },
      },
    },
    responses: {
      200: {
        description: "Subscription confirmed",
        content: { "application/json": { schema: resolver(ConfirmMailingListResponseSchema) } },
      },
      400: ERROR_400,
      429: ERROR_429,
    },
  }),
  validator("json", ConfirmMailingListSchema),
  async (c) => {
    const logger = c.var?.logger ?? rootLogger;
    const result = await confirmMailingListSubscription(c.req.valid("json").token, logger);
    if (!result.ok) {
      // The reason is a fixed word and the subscriber id is an id; the token itself is never
      // logged. This is the one refusal log: the service raises the error without logging it.
      logger.info(
        {
          event: "mailing_list_confirm_rejected",
          reason: result.error.reason,
          subscriberId: result.error.subscriberId,
          ip: getClientIp(c),
        },
        "Mailing-list confirmation token refused",
      );
      throw result.error;
    }
    return c.json({ confirmed: result.value.confirmed }, 200);
  },
);
