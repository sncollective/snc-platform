import pino from "pino";
import type { DestinationStream } from "pino";

import { config } from "../config.js";
import type { Config } from "../config.js";

// ── Public Types ──

export type { Logger } from "pino";

// ── Private Helpers ──

const buildLoggerOptions = (cfg: Pick<Config, "LOG_LEVEL">): pino.LoggerOptions => {
  const opts: pino.LoggerOptions = {
    level: cfg.LOG_LEVEL,
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        'req.headers["x-api-key"]',
        'req.headers["x-photo-worker-signature"]',
        'req.headers["x-photo-worker-response-signature"]',
        'req.headers["x-photo-worker-secret"]',
        'req.headers["x-photo-worker-nonce"]',
        'req.headers["x-photo-worker-content-sha256"]',
        // Bandsintown credentials: the per-artist API key in a request body or nested
        // object, and the `app_id` query parameter of any logged URL.
        "apiKey",
        "*.apiKey",
        "req.body.apiKey",
        "app_id",
        "*.app_id",
        // Email unsubscribe tokens: a signed token opts its holder out, so it is treated like
        // a credential wherever it is logged (request body, query string, nested object).
        "req.body.token",
        "req.query.token",
        "*.unsubscribeToken",
        "unsubscribeToken",
        // A mailing-list confirmation token activates a subscription for whoever holds it, and
        // the e2e token helper returns it beside the unsubscribe token: both are redacted alike.
        "*.confirmToken",
        "confirmToken",
      ],
      censor: "[REDACTED]",
    },
  };

  if (process.env.NODE_ENV === "development") {
    opts.transport = {
      target: "pino-pretty",
      options: {
        colorize: true,
        translateTime: "SYS:standard",
        ignore: "hostname,pid",
      },
    };
  }

  return opts;
};

// ── Public API ──

/**
 * Create a pino logger instance from application config.
 * Exported for test injection — pass a DestinationStream to capture output in tests.
 */
export const createRootLogger = (
  cfg: Pick<Config, "LOG_LEVEL">,
  destination?: DestinationStream,
): pino.Logger => {
  const opts = buildLoggerOptions(cfg);
  return destination ? pino(opts, destination) : pino(opts);
};

/**
 * Root logger singleton for non-request contexts (startup, shutdown, scripts).
 * For request-scoped logging, use `c.var.logger` from the hono-pino middleware.
 */
export const rootLogger: pino.Logger = createRootLogger(config);
