import { createNodeWebSocket } from "@hono/node-ws";
import type { Hono, MiddlewareHandler } from "hono";
import type { UpgradeWebSocket } from "hono/ws";
import type { ServerType } from "@hono/node-server";

import { AppError } from "@snc/shared";

// ── Module-Level State ──

let _nodeWs: ReturnType<typeof createNodeWebSocket> | null = null;

// ── Public API ──

/**
 * Reject browser WebSocket upgrades whose Origin is not in the configured allowlist.
 * Headerless upgrades remain available to non-browser clients, which do not send Origin.
 */
export const createWebSocketOriginGuard = (
  allowedOrigins: readonly string[],
): MiddlewareHandler => async (c, next) => {
  const origin = c.req.header("Origin");
  if (origin !== undefined && !allowedOrigins.includes(origin)) {
    throw new AppError("WEBSOCKET_ORIGIN_FORBIDDEN", "WebSocket origin is not allowed", 403);
  }
  await next();
};

/**
 * Initialize the WebSocket transport with the Hono app instance.
 * Called from app.ts after creating the Hono instance — breaks the circular
 * import chain: app.ts → chat.routes.ts → ws.ts → app.ts.
 */
export const initWebSocket = (app: Hono) => {
  _nodeWs = createNodeWebSocket({ app });
};

/**
 * Upgrade a Hono route to a WebSocket endpoint.
 * Delegates to @hono/node-ws upgradeWebSocket — must be called after initWebSocket().
 */
export const upgradeWebSocket: UpgradeWebSocket = ((...args: Parameters<UpgradeWebSocket>) => {
  if (!_nodeWs) throw new Error("WebSocket not initialized — call initWebSocket(app) first");
  return _nodeWs.upgradeWebSocket(...args);
}) as UpgradeWebSocket;

/**
 * Inject WebSocket handling into the Node.js HTTP server.
 * Must be called after initWebSocket().
 */
export const injectWebSocket = (server: ServerType) => {
  if (!_nodeWs) throw new Error("WebSocket not initialized — call initWebSocket(app) first");
  _nodeWs.injectWebSocket(server);
};
