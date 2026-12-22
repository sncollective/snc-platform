import pino from "pino";

// ── Private State ──

let logger: pino.Logger | null = null;

// ── Private Helpers ──

const buildLoggerOptions = (): pino.LoggerOptions => {
  const opts: pino.LoggerOptions = {
    level: process.env.LOG_LEVEL ?? "info",
    name: "web-ssr",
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
 * SSR-side pino logger for server functions. Built on first call rather than at import, so this
 * module is side-effect free: the client build drops it, and `pino` with it, wherever no
 * server-only code references it. Only `createServerFn` handlers and the server branch of an
 * isomorphic function may call it — a route loader also runs in the browser during client
 * navigation and must log through `logLoaderWarning` instead.
 */
export function getSsrLogger(): pino.Logger {
  return (logger ??= pino(buildLoggerOptions()));
}
