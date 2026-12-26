import { createRequire } from "node:module";

import pino from "pino";
import { LOG_REDACTION_CENSOR, LOG_REDACTION_PATHS } from "@snc/shared/logging-constants";

// ── Private State ──

let logger: pino.Logger | null = null;

// ── Private Helpers ──

function plainLoggerOptions(): pino.LoggerOptions {
  return {
    level: process.env.LOG_LEVEL ?? "info",
    name: "web-ssr",
    redact: {
      paths: [...LOG_REDACTION_PATHS],
      censor: LOG_REDACTION_CENSOR,
    },
  };
}

/**
 * Logger options for this process: plain JSON, plus the `pino-pretty` transport in development.
 * Throws when `pino-pretty` is not installed; `getSsrLogger` turns that into plain JSON.
 *
 * The transport target is resolved to an absolute path on purpose. pino resolves a bare target
 * against its caller's frame, and inside the bundled SSR server that frame is a Nitro chunk with
 * no `pino-pretty` beside it, so the bare name fails there with `unable to determine transport
 * target`. Resolving from this module's own URL reaches the web workspace's `node_modules` (the
 * output chunk sits inside that workspace too), and an absolute path bypasses pino's lookup.
 */
function buildLoggerOptions(): pino.LoggerOptions {
  const plain = plainLoggerOptions();
  if (process.env.NODE_ENV !== "development") return plain;

  const target = createRequire(import.meta.url).resolve("pino-pretty");
  return {
    ...plain,
    transport: {
      target,
      options: {
        colorize: true,
        translateTime: "SYS:standard",
        ignore: "hostname,pid",
      },
    },
  };
}

// ── Public API ──

/**
 * Build an SSR logger, optionally writing to an injected destination for tests.
 * Uses the same credential redaction as the API logger in every environment.
 */
export function createSsrLogger(destination?: pino.DestinationStream): pino.Logger {
  // Pino rejects a transport combined with an explicit destination. Test/injected streams always
  // use plain JSON; only the process-owned logger opts into the development pretty transport.
  return destination ? pino(plainLoggerOptions(), destination) : pino(buildLoggerOptions());
}

/**
 * SSR-side pino logger for server functions. Built on first call rather than at import, so this
 * module is side-effect free: the client build drops it, and `pino` with it, wherever no
 * server-only code references it. Only `createServerFn` handlers and the server branch of an
 * isomorphic function may call it — a route loader also runs in the browser during client
 * navigation and must log through `logLoaderWarning` instead.
 *
 * Never throws. In development the logger formats through `pino-pretty`, and both resolving that
 * package and building its worker transport happen synchronously inside this call: a logger that
 * threw here would turn the first server function to warn into a 500. Any such failure degrades
 * to the plain JSON logger every other environment uses.
 */
export function getSsrLogger(): pino.Logger {
  if (logger !== null) return logger;

  try {
    logger = createSsrLogger();
  } catch {
    logger = pino(plainLoggerOptions());
  }
  return logger;
}
