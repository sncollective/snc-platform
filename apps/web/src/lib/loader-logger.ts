import { createIsomorphicFn } from "@tanstack/react-start";

import { logClientWarn } from "./client-logger.js";
import { getSsrLogger } from "./logger.js";

// ── Public API ──

/**
 * Warns about a soft failure in code that runs on both the server and the client — a route loader
 * degrading gracefully during SSR and again during client navigation. On the server it is a pino
 * warning; in the browser, a structured console warning. The compiler strips the server branch
 * from the client bundle, which is what keeps `pino` server-only even though the loaders that
 * call this are client-reachable.
 */
export const logLoaderWarning = createIsomorphicFn()
  .server((context: Readonly<Record<string, unknown>>, message: string): void => {
    getSsrLogger().warn(context, message);
  })
  .client((context: Readonly<Record<string, unknown>>, message: string): void => {
    logClientWarn(context, message);
  });
