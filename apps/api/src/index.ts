import { serve } from "@hono/node-server";

import { app } from "./app.js";
import { injectWebSocket } from "./ws.js";
import { seedOidcClients } from "./auth/seed-oidc-clients.js";
import { ensurePlatformRoom } from "./services/chat.js";
import { startBoss, stopBoss } from "./jobs/boss.js";
import { registerWorkers } from "./jobs/register-workers.js";
import { config, warnOnMissingOrganizationPostalAddress } from "./config.js";
import { sql } from "./db/connection.js";
import { rootLogger } from "./logging/logger.js";
import { eventBus } from "./services/event-bus.js";
import { closeBrowserPdf } from "./services/browser-pdf.js";
import { warnOnSimulcastKeyFallback } from "./lib/simulcast-crypto.js";

// Once per process, before anything serves: says when a deployed environment is
// encrypting simulcast stream keys with the key derived from BETTER_AUTH_SECRET.
warnOnSimulcastKeyFallback(config, rootLogger);
warnOnMissingOrganizationPostalAddress(config, rootLogger);

// ── Server ──

const server = serve({
  fetch: app.fetch,
  port: config.PORT,
});

injectWebSocket(server);

rootLogger.info({ port: config.PORT }, "Server started");

// ── Startup Tasks ──

seedOidcClients().catch((err) =>
  rootLogger.error(
    { error: err instanceof Error ? err.message : String(err) },
    "Failed to seed OIDC clients",
  ),
);

ensurePlatformRoom().catch((err) =>
  rootLogger.error(
    { error: err instanceof Error ? err.message : String(err) },
    "Failed to seed platform chat room",
  ),
);

// An auxiliary API instance for the Founder e2e project boots beside the primary one against
// the same database. With workers on, both would consume pg-boss queues and write the shared
// Liquidsoap config, so the e2e-only switch keeps pg-boss, the workers and the playout
// startup off. It is honoured only under the test-control profile outside production, so a
// stray value can never silence a deployed environment's workers.
const workersDisabled =
  config.E2E_DISABLE_WORKERS &&
  config.TEST_CONTROL_PROFILE === "e2e" &&
  process.env.NODE_ENV !== "production";

if (workersDisabled) {
  rootLogger.info("Background workers disabled by E2E_DISABLE_WORKERS");
} else {
  startBoss()
    .then((boss) => registerWorkers(boss))
    .catch((err) =>
      rootLogger.error(
        { error: err instanceof Error ? err.message : String(err) },
        "Failed to start pg-boss",
      ),
    );
}

// ── Graceful Shutdown ──

let shuttingDown = false;

/**
 * Gracefully shut down the server, job queue, and database connection.
 * Prevents re-entry on multiple signals. Forces exit after 30 seconds
 * if cleanup hangs, closing all active connections including WebSockets.
 */
const shutdown = async () => {
  if (shuttingDown) return;
  shuttingDown = true;
  rootLogger.info("Shutdown initiated");

  // Hard timeout — force exit if any cleanup stage hangs
  const forceExit = setTimeout(() => {
    rootLogger.error("Shutdown timed out, forcing exit");
    if ("closeAllConnections" in server) {
      server.closeAllConnections();
    }
    process.exit(1);
  }, 30_000);
  forceExit.unref(); // Don't keep process alive just for this timer

  // Stop accepting new connections
  server.close();
  // Close SSE subscriptions for a clean FIN to clients
  eventBus.closeAll();

  try {
    rootLogger.info("Stopping job queue...");
    await stopBoss();
  } catch (e) {
    rootLogger.error({ err: e }, "Error stopping job queue");
  }

  try {
    rootLogger.info("Closing PDF renderer...");
    await closeBrowserPdf();
  } catch (e) {
    rootLogger.error({ err: e }, "Error closing PDF renderer");
  }

  try {
    rootLogger.info("Closing database connection...");
    await sql.end({ timeout: 10 });
  } catch (e) {
    rootLogger.error({ err: e }, "Error closing database");
  }

  clearTimeout(forceExit);
  rootLogger.info("Shutdown complete");
  process.exit(0);
};

process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
