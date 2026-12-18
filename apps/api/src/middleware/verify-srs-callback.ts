import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";

import { rootLogger } from "../logging/logger.js";
import { config } from "../config.js";
import { getClientIp } from "../lib/request-helpers.js";
import { getSrsCallbackRateLimitMax, rateLimiter } from "./rate-limit.js";

// Warn once at startup if callback auth is disabled. Only development gets
// here without a secret: ENV_SCHEMA refuses to load anywhere else.
if (!config.SRS_CALLBACK_SECRET) {
  rootLogger.warn(
    { event: "srs_callback_secret_missing" },
    "SRS_CALLBACK_SECRET is not set — SRS callbacks are accepted without authentication in development only",
  );
}

/**
 * Authenticate an SRS callback before applying abuse rate limiting.
 *
 * A valid shared secret identifies the trusted SRS caller and bypasses the
 * limiter entirely, so publisher retries cannot keep their own callback bucket
 * saturated. Missing and invalid secrets consume the limiter before returning
 * 403; exceeding the cap propagates the limiter's 429 to the app error handler.
 * Development without a secret remains fail-open behind the limiter, while
 * production without one fails closed.
 */
export const createSrsCallbackGuard = (
  limiter: MiddlewareHandler,
): MiddlewareHandler => async (c, next) => {
  const expected = config.SRS_CALLBACK_SECRET;

  if (!expected) {
    if (process.env.NODE_ENV === "production") {
      return c.json({ code: 1 }, 403);
    }
    await limiter(c, next);
    return;
  }

  const provided = c.req.query("secret");

  // timingSafeEqual requires equal-length buffers; the length check is
  // unavoidable but leaks only length (not content), which is acceptable.
  const expectedBuf = Buffer.from(expected, "utf-8");
  const providedBuf = Buffer.from(provided ?? "", "utf-8");
  const valid =
    provided != null &&
    expectedBuf.length === providedBuf.length &&
    timingSafeEqual(expectedBuf, providedBuf);

  if (valid) {
    await next();
    return;
  }

  await limiter(c, async () => {});
  rootLogger.warn(
    {
      event: "srs_callback_rejected",
      path: c.req.path,
      ip: getClientIp(c),
      reason: provided ? "invalid_secret" : "missing_secret",
    },
    "SRS callback authentication failed",
  );
  return c.json({ code: 1 }, 403);
};

/**
 * Standalone authenticated callback guard. The composed streaming routes use
 * `createSrsCallbackGuard` with their shared callback limiter.
 */
export const verifySrsCallback = createSrsCallbackGuard(rateLimiter({
  windowMs: 60_000,
  max: getSrsCallbackRateLimitMax(config),
}));
