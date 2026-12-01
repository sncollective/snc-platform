import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";

import { ForbiddenError } from "@snc/shared";

import { rootLogger } from "../logging/logger.js";
import { config } from "../config.js";
import { getClientIp } from "../lib/request-helpers.js";

// Warn once at startup if hook auth is disabled
if (!config.TUSD_HOOK_SECRET) {
  rootLogger.warn(
    { event: "tusd_hook_secret_missing" },
    "TUSD_HOOK_SECRET is not set — tusd hooks are accepted without endpoint authentication outside production",
  );
}

/**
 * Verify that a tusd hook request carries the shared secret.
 *
 * tusd forwards the *client's* Authorization and Cookie headers inside the hook
 * body, so those prove who started the upload but not that tusd sent the hook.
 * tusd has no flag for a static hook header, so the secret travels as a query
 * parameter on the configured hook URL (`-hooks-http=…/api/tusd/hooks?secret=…`),
 * the same shape the SRS callbacks use. The request logger records the path
 * only, so the secret does not reach the API log.
 *
 * Runs before the body is read. When `TUSD_HOOK_SECRET` is not configured,
 * every request is refused in production and passes elsewhere (dev).
 *
 * @throws {ForbiddenError} When the secret is missing or wrong, or when none is
 *   configured in production.
 */
export const verifyTusdHook: MiddlewareHandler = async (c, next) => {
  const expected = config.TUSD_HOOK_SECRET;

  if (!expected) {
    if (process.env.NODE_ENV === "production") {
      throw new ForbiddenError("tusd hook authentication is not configured");
    }
    await next();
    return;
  }

  const provided = c.req.query("secret");

  // timingSafeEqual requires equal-length buffers; the length check leaks only
  // the length, which is acceptable.
  const expectedBuf = Buffer.from(expected, "utf-8");
  const providedBuf = Buffer.from(provided ?? "", "utf-8");
  const valid =
    provided != null &&
    expectedBuf.length === providedBuf.length &&
    timingSafeEqual(expectedBuf, providedBuf);

  if (!valid) {
    rootLogger.warn(
      {
        event: "tusd_hook_rejected",
        path: c.req.path,
        ip: getClientIp(c),
        reason: provided ? "invalid_secret" : "missing_secret",
      },
      "tusd hook authentication failed",
    );
    throw new ForbiddenError("Invalid tusd hook secret");
  }

  await next();
};
