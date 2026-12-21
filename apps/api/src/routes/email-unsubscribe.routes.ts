import type { Context, MiddlewareHandler } from "hono";
import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import { z } from "zod";

import { ValidationError } from "@snc/shared";

import { config } from "../config.js";
import { buildUnsubscribePageUrl } from "../email/unsubscribe-links.js";
import { rootLogger } from "../logging/logger.js";
import { ERROR_400, ERROR_429 } from "../lib/openapi-errors.js";
import { getClientIp } from "../lib/request-helpers.js";
import {
  EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX,
  getScopedRateLimitMax,
  rateLimiter,
} from "../middleware/rate-limit.js";
import type { LoggingEnv } from "../middleware/logging-env.js";
import { unsubscribeFromAllEmails } from "../services/email-unsubscribe.js";
import type { EmailUnsubscribeSource } from "../services/email-unsubscribe.js";

// ── Schemas ──

/** A non-empty token, wherever it arrives: the query string of a one-click request or a JSON body. */
const Token = z.string().min(1);

/** JSON body of the web confirmation page: the token from its own address. */
const UnsubscribeJsonBody = z.object({ token: Token });

/** RFC 8058 section 3.1: a one-click POST body must carry this field; other fields are ignored. */
const OneClickFormBody = z.object({ "List-Unsubscribe": z.literal("One-Click") }).loose();

const UnsubscribeResponse = z.object({ unsubscribed: z.literal(true) });

/** JSON Schema for the OpenAPI request body, generated from the schema the route validates with. */
const toJsonSchema = (schema: z.ZodType): Record<string, unknown> => {
  const { $schema: _dialect, ...jsonSchema } = z.toJSONSchema(schema);
  return jsonSchema;
};

// ── Route ──

const unsubscribeRateLimiter = rateLimiter({
  windowMs: 60_000,
  max: getScopedRateLimitMax(config, EMAIL_UNSUBSCRIBE_RATE_LIMIT_MAX),
});

/** Every response of these routes, refusals included, is for one request and must not be cached. */
const noStore: MiddlewareHandler<LoggingEnv> = async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
};

interface UnsubscribeRequest {
  readonly token: string;
  readonly source: EmailUnsubscribeSource;
}

const mediaTypeOf = (c: Context<LoggingEnv>): string =>
  (c.req.header("Content-Type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";

/** A refusal with the documented error envelope; the detail is fixed text and echoes no input. */
const invalid = (path: string): ValidationError =>
  new ValidationError("Request validation failed", [{ path: [path], message: "Invalid value" }]);

/**
 * Read the token from either request shape the endpoint accepts. The content type decides: an
 * RFC 8058 one-click form body takes the token from the query string, a JSON body carries it.
 *
 * @throws {ValidationError} For a body that is neither, a form body without
 *   `List-Unsubscribe=One-Click`, a one-click request with an empty or missing token in the
 *   query, or a JSON body that is not `{ token }` with a non-empty token.
 */
const readUnsubscribeRequest = async (c: Context<LoggingEnv>): Promise<UnsubscribeRequest> => {
  switch (mediaTypeOf(c)) {
    case "application/x-www-form-urlencoded": {
      const body = OneClickFormBody.safeParse(await c.req.parseBody().catch(() => null));
      if (!body.success) throw invalid("List-Unsubscribe");

      const token = Token.safeParse(c.req.query("token"));
      if (!token.success) throw invalid("token");
      return { token: token.data, source: "one_click_unsubscribe" };
    }
    case "application/json": {
      const body = UnsubscribeJsonBody.safeParse(await c.req.json().catch(() => null));
      if (!body.success) throw invalid("token");
      return { token: body.data.token, source: "web_unsubscribe" };
    }
    default:
      throw new ValidationError(
        "Content-Type must be application/x-www-form-urlencoded or application/json",
      );
  }
};

/** The signed token from the email's List-Unsubscribe header or footer link, as a query parameter. */
const TOKEN_PARAMETER = {
  name: "token",
  in: "query",
  required: false,
  description: "Signed unsubscribe token from the email's List-Unsubscribe header or footer link",
  schema: { type: "string" },
} as const;

/**
 * Public unsubscribe endpoints, mounted at `/api/email`. No authentication: the signed token
 * is the credential, and CAN-SPAM forbids making an opt-out depend on an account.
 */
export const emailUnsubscribeRoutes = new Hono<LoggingEnv>();

emailUnsubscribeRoutes.use("/unsubscribe", noStore);

// GET never mutates: mail clients and security scanners fetch links on the recipient's behalf,
// so it only forwards to the confirmation page, where the recipient chooses to opt out.
emailUnsubscribeRoutes.get(
  "/unsubscribe",
  describeRoute({
    description:
      "Forward to the web confirmation page for a signed unsubscribe token. Never unsubscribes: "
      + "an unusable or missing token lands on the page without one. Sends `Cache-Control: no-store`.",
    tags: ["email"],
    parameters: [TOKEN_PARAMETER],
    responses: {
      303: { description: "See Other: the confirmation page, in the Location header" },
      429: ERROR_429,
    },
  }),
  unsubscribeRateLimiter,
  (c) => c.redirect(buildUnsubscribePageUrl(c.req.query("token")), 303),
);

emailUnsubscribeRoutes.post(
  "/unsubscribe",
  describeRoute({
    description:
      "Unsubscribe an address from every email, account notifications and the mailing list "
      + "alike. Accepts either an RFC 8058 one-click request (an "
      + "`application/x-www-form-urlencoded` body of `List-Unsubscribe=One-Click` "
      + "with the token in the query string) or a JSON body `{ token }`. A user token and a "
      + "mailing-list token are both honored. Always answers "
      + "`{ \"unsubscribed\": true }` for a valid token, whether or not anything was left to "
      + "change. Sends `Cache-Control: no-store`.",
    tags: ["email"],
    parameters: [
      {
        ...TOKEN_PARAMETER,
        description:
          "The token. Required for the one-click form request (read from the query string); "
          + "ignored for a JSON request.",
      },
    ],
    requestBody: {
      required: true,
      content: {
        "application/x-www-form-urlencoded": { schema: toJsonSchema(OneClickFormBody) },
        "application/json": { schema: toJsonSchema(UnsubscribeJsonBody) },
      },
    },
    responses: {
      200: {
        description:
          "Unsubscribed. Also the answer when the address was already unsubscribed or no longer exists",
        content: { "application/json": { schema: resolver(UnsubscribeResponse) } },
      },
      400: ERROR_400,
      429: ERROR_429,
    },
  }),
  unsubscribeRateLimiter,
  async (c) => {
    const { token, source } = await readUnsubscribeRequest(c);
    const result = await unsubscribeFromAllEmails(token, source);

    const logger = c.var?.logger ?? rootLogger;
    if (!result.ok) {
      // The reason is a fixed word; the token itself is never logged.
      logger.info(
        {
          event: "email_unsubscribe_rejected",
          reason: result.error.reason,
          source,
          ip: getClientIp(c),
        },
        "Unsubscribe token refused",
      );
      throw result.error;
    }

    logger.info(
      {
        event: "email_unsubscribe",
        userId: result.value.userId,
        subscriberId: result.value.subscriberId,
        source,
        applied: result.value.applied,
        ip: getClientIp(c),
      },
      "Email unsubscribe",
    );
    return c.json({ unsubscribed: true } as const, 200);
  },
);
