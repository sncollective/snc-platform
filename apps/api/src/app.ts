import { Scalar } from "@scalar/hono-api-reference";
import { Hono, type Context } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { describeRoute, openAPIRouteHandler, resolver } from "hono-openapi";
import { z } from "zod";

import { config, features } from "./config.js";
import { rootLogger } from "./logging/logger.js";
import { corsMiddleware } from "./middleware/cors.js";
import { errorHandler } from "./middleware/error-handler.js";
import {
  GENERAL_AUTH_RATE_LIMIT_MAX,
  getAuthStrictRateLimitMax,
  getScopedRateLimitMax,
  rateLimiter,
} from "./middleware/rate-limit.js";
import { requestIdMiddleware, requestLogger } from "./middleware/request-logger.js";
import { authRoutes } from "./routes/auth.routes.js";
import { meRoutes } from "./routes/me.routes.js";
import { meCreatorsRoutes } from "./routes/me-creators.routes.js";
import { contentRoutes } from "./routes/content.routes.js";
import { contentFeedRoutes } from "./routes/content-feed.routes.js";
import { contentMediaRoutes } from "./routes/content-media.routes.js";
import { creatorRoutes } from "./routes/creator.routes.js";
import { creatorMediaRoutes } from "./routes/creator-media.routes.js";
import { pressRoutes } from "./routes/press.routes.js";
import { photoTreatmentRoutes } from "./routes/photo-treatment.routes.js";
import { libraryRoutes } from "./routes/library.routes.js";
import { libraryRawRoutes } from "./routes/library-raw.routes.js";
import { creatorMemberRoutes } from "./routes/creator-members.routes.js";
import { emailUnsubscribeRoutes } from "./routes/email-unsubscribe.routes.js";
import { mailingListRoutes } from "./routes/mailing-list.routes.js";
import { mailingListAdminRoutes } from "./routes/admin-mailing-list.routes.js";
import { subscriptionRoutes } from "./routes/subscription.routes.js";
import { webhookRoutes } from "./routes/webhook.routes.js";
import { merchRoutes } from "./routes/merch.routes.js";
import { bookingRoutes } from "./routes/booking.routes.js";
import { studioRoutes } from "./routes/studio.routes.js";
import { dashboardRoutes } from "./routes/dashboard.routes.js";
import { adminRoutes } from "./routes/admin.routes.js";
import { adminPrivacyRequestRoutes } from "./routes/admin-privacy-requests.routes.js";
import { adminDmcaRoutes } from "./routes/admin-dmca.routes.js";
import { legalRoutes } from "./routes/legal.routes.js";
import { adminCreatorRoutes } from "./routes/admin-creators.routes.js";
import { adminFounderRoutes, founderConfigRoutes, meFounderRoutes } from "./routes/founder.routes.js";
import { emissionsRoutes } from "./routes/emissions.routes.js";
import { calendarRoutes } from "./routes/calendar.routes.js";
import { calendarFeedRoutes } from "./routes/calendar-feed.routes.js";
import { calendarEventTypeRoutes } from "./routes/calendar-event-types.routes.js";
import { upcomingEventsRoutes } from "./routes/upcoming-events.routes.js";
import { creatorEventRoutes } from "./routes/creator-events.routes.js";
import { bandsintownRoutes } from "./routes/bandsintown.routes.js";
import { notifyRoutes } from "./routes/notify.routes.js";
import { joinRoutes, joinConfigRoutes } from "./routes/join.routes.js";
import { projectRoutes } from "./routes/project.routes.js";
import { streamingRoutes } from "./routes/streaming.routes.js";
import { streamingConnectRoutes } from "./routes/streaming-connect.routes.js";
import { sseRoutes } from "./routes/sse.routes.js";
import { mastodonAuthRoutes } from "./routes/mastodon-auth.routes.js";
import { notificationInboxRoutes } from "./routes/notification-inbox.routes.js";
import { playoutRoutes } from "./routes/playout.routes.js";
import { playoutChannelRoutes } from "./routes/playout-channels.routes.js";
import { creatorPlayoutRoutes } from "./routes/creator-playout.routes.js";
import { simulcastRoutes } from "./routes/simulcast.routes.js";
import { followRoutes } from "./routes/follow.routes.js";
import { notificationPreferencesRoutes } from "./routes/notification-preferences.routes.js";
import { inviteRoutes } from "./routes/invite.routes.js";
import { uploadRoutes } from "./routes/upload.routes.js";
import { tusdHookRoutes } from "./routes/tusd-hooks.routes.js";
import { testControlRoutes } from "./routes/test-control.routes.js";
import { getBrowserPdfHealth } from "./services/browser-pdf.js";
import { checkReadiness } from "./services/health.js";
import { initWebSocket } from "./ws.js";
// federation.routes uses @fedify/fedify which may not be installed;
// imported dynamically below so the server boots even without it.

// ── Schemas ──

const HealthResponse = z.object({
  status: z.literal("ok"),
});
const PdfHealthResponse = z.object({
  status: z.enum(["ok", "unavailable"]),
});
const ReadinessResponse = z.object({
  status: z.enum(["ok", "unavailable"]),
  checks: z.object({ database: z.enum(["ok", "error"]) }),
});

// ── App ──

export const app = new Hono();

initWebSocket(app);

// ── Middleware ──

app.use("*", corsMiddleware);
app.use(
  "*",
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  }),
);
app.use("*", requestIdMiddleware);
app.use("*", requestLogger);
const authStrictLimiter = rateLimiter({
  windowMs: 60_000,
  max: getAuthStrictRateLimitMax(config),
});
const authGeneralLimiter = rateLimiter({
  windowMs: 60_000,
  max: getScopedRateLimitMax(config, GENERAL_AUTH_RATE_LIMIT_MAX),
});
app.use("/api/auth/*", (c, next) => {
  const path = c.req.path;
  if (
    path.startsWith("/api/auth/sign-in") ||
    path.startsWith("/api/auth/sign-up") ||
    path.startsWith("/api/auth/email-otp") ||
    path.startsWith("/api/auth/forget-password") ||
    path.startsWith("/api/auth/reset-password") ||
    path.startsWith("/api/auth/send-verification-email") ||
    path.startsWith("/api/auth/request-password-reset") ||
    path.startsWith("/api/auth/verify-email") ||
    path.startsWith("/api/auth/change-password") ||
    path.startsWith("/api/auth/change-email") ||
    path.startsWith("/api/auth/delete-user") ||
    path.startsWith("/api/auth/two-factor")
  ) {
    return authStrictLimiter(c, next);
  }
  return authGeneralLimiter(c, next);
});
app.onError(errorHandler);

// ── Routes ──

app.get(
  "/health",
  describeRoute({
    description: "Health check endpoint",
    tags: ["system"],
    responses: {
      200: {
        description: "Service is healthy",
        content: {
          "application/json": { schema: resolver(HealthResponse) },
        },
      },
    },
  }),
  (c) => c.json({ status: "ok" as const }),
);

app.get(
  "/api/health",
  describeRoute({
    description: "Health check endpoint",
    tags: ["system"],
    responses: {
      200: {
        description: "Service is healthy",
        content: {
          "application/json": { schema: resolver(HealthResponse) },
        },
      },
    },
  }),
  (c) => c.json({ status: "ok" as const }),
);

const readinessRouteDocumentation = describeRoute({
  description: "PostgreSQL database readiness check",
  tags: ["system"],
  responses: {
    200: {
      description: "Database is ready",
      content: { "application/json": { schema: resolver(ReadinessResponse) } },
    },
    503: {
      description: "Database is unavailable",
      content: { "application/json": { schema: resolver(ReadinessResponse) } },
    },
  },
});

const readinessHandler = async (c: Context) => {
  c.header("Cache-Control", "no-store");
  const result = await checkReadiness();
  return c.json(result, result.status === "ok" ? 200 : 503);
};

app.get("/health/ready", readinessRouteDocumentation, readinessHandler);
app.get("/api/health/ready", readinessRouteDocumentation, readinessHandler);

app.get(
  "/health/pdf",
  describeRoute({
    description: "Chromium PDF renderer readiness check",
    tags: ["system"],
    responses: {
      200: {
        description: "PDF renderer is ready",
        content: { "application/json": { schema: resolver(PdfHealthResponse) } },
      },
      503: {
        description: "PDF renderer is unavailable",
        content: { "application/json": { schema: resolver(PdfHealthResponse) } },
      },
    },
  }),
  async (c) => {
    const { status } = await getBrowserPdfHealth();
    return c.json({ status }, status === "ok" ? 200 : 503);
  },
);

// Mastodon must precede authRoutes' terminal Better Auth catch-all. Conditional
// mounting also keeps disabled endpoints out of OpenAPI; the router retains its
// own feature guard as defense in depth.
if (config.FEATURE_SOCIAL_MASTODON) {
  app.route("/api/auth/mastodon", mastodonAuthRoutes);
}

// Always-on routes (auth, account, public signup and opt-out).
app.route("/api/auth", authRoutes);
app.route("/api/me", meRoutes);
app.route("/api/me/creators", meCreatorsRoutes);
app.route("/api/me/founder", meFounderRoutes);
app.route("/api/me/notifications", notificationPreferencesRoutes);
// Public: the signed token in the request is the only credential (CAN-SPAM opt-out).
app.route("/api/email", emailUnsubscribeRoutes);
// Public: an anonymous signup, and a signed confirmation link that never mutates on GET.
app.route("/api/mailing-list", mailingListRoutes);
// Public standing legal configuration remains available in full and minimal launch modes.
app.route("/api/legal", legalRoutes);

// Minimal launch serves no media uploads or chat. Leaving these sub-apps unmounted
// makes both their exact prefixes and descendants indistinguishable from unknown routes.
if (config.LAUNCH_MODE !== "minimal") {
  app.route("/api/uploads", uploadRoutes);
  app.route("/api/tusd", tusdHookRoutes);
}

if (config.TEST_CONTROL_PROFILE === "e2e" && process.env.NODE_ENV !== "production") {
  app.route("/api/test-control", testControlRoutes);
}

// Shipped features — unconditionally mounted
// contentFeedRoutes mounts first: its static `/drafts` must resolve ahead of
// contentRoutes' param `/:id`. Hono merges co-mounted sub-apps in registration
// order, and the static-over-param tiebreak does not cross the sub-app boundary,
// so the feed sub-app (carrying `/drafts`) must register before the `/:id` sub-app.
app.route("/api/content", contentFeedRoutes);
app.route("/api/content", contentRoutes);
app.route("/api/content", contentMediaRoutes);
app.route("/api/creators", creatorRoutes);
app.route("/api/creators", creatorMediaRoutes);
app.route("/api/creators", pressRoutes);
app.route("/api/creators", photoTreatmentRoutes);
app.route("/api/creators", libraryRoutes);
app.route("/api/library", libraryRawRoutes);
app.route("/api/creators", creatorMemberRoutes);
// bandsintownRoutes must register before creatorEventRoutes: that sub-app applies
// `use("*", requireAuth)`, which Hono merges into this app as `/api/creators/*`
// middleware, so a public creator route mounted after it (`/:creatorId/shows`) would
// be asked for a session before its own handler ran.
app.route("/api/creators", bandsintownRoutes);
app.route("/api/creators", creatorEventRoutes);
app.route("/api/creators", followRoutes);
app.route("/api/creators", joinConfigRoutes);
app.route("/api/notify-when-live", notifyRoutes);
app.route("/api/join", joinRoutes);
app.route("/api/invites", inviteRoutes);
app.route("/api/admin/creators", adminCreatorRoutes);
app.route("/api/admin/mailing-list", mailingListAdminRoutes);
app.route("/api/admin/privacy-requests", adminPrivacyRequestRoutes);
app.route("/api/admin/dmca", adminDmcaRoutes);
// Static `/founders` must register ahead of `/api/admin`'s param routes.
app.route("/api/admin/founders", adminFounderRoutes);
app.route("/api/admin", adminRoutes);
app.route("/api/dashboard", dashboardRoutes);
app.route("/api/calendar", calendarRoutes);
app.route("/api/calendar", calendarFeedRoutes);
app.route("/api/calendar", calendarEventTypeRoutes);
app.route("/api/events/upcoming", upcomingEventsRoutes);
app.route("/api/projects", projectRoutes);
app.route("/api/streaming", streamingRoutes);
app.route("/api/streaming/connect", streamingConnectRoutes);
app.route("/api/sse", sseRoutes);
// Chat registers its WebSocket route at module scope, so load it only after
// initWebSocket(app). Awaiting the import makes a load failure reject startup.
// Minimal launch does not even load the chat module.
if (config.LAUNCH_MODE !== "minimal") {
  const { chatRoutes } = await import("./routes/chat.routes.js");
  app.route("/api/chat", chatRoutes);
}
app.route("/api/notifications", notificationInboxRoutes);
app.route("/api/playout", playoutRoutes);
app.route("/api/playout", playoutChannelRoutes);
app.route("/api/creator/playout", creatorPlayoutRoutes);
app.route("/api/simulcast", simulcastRoutes);
app.route("/api/studio", studioRoutes);
// Always-on: the web must read `enabled: false` from the Founder config when the
// subscription flag below is off, rather than a 404.
app.route("/api/subscriptions", founderConfigRoutes);

// Feature-gated routes (unshipped)
if (features.subscription) {
  app.route("/api/subscriptions", subscriptionRoutes);
  app.route("/api/webhooks", webhookRoutes);
}
if (features.merch) app.route("/api/merch", merchRoutes);
if (features.booking) app.route("/api", bookingRoutes);
if (features.emissions) app.route("/api/emissions", emissionsRoutes);
// Federation routes mount at root (not /api/) because /.well-known/* and /ap/* paths live there
if (features.federation) {
  import("./routes/federation.routes.js")
    .then(({ federationRoutes }) => app.route("/", federationRoutes))
    .catch((err) => rootLogger.error({ error: err instanceof Error ? err.message : String(err) }, "Failed to load federation routes"));
}

// ── OpenAPI (non-production only) ──

if (process.env.NODE_ENV !== "production") {
  app.get(
    "/api/openapi.json",
    openAPIRouteHandler(app, {
      documentation: {
        info: {
          title: "S/NC API",
          version: "1.0.0",
          description: "S/NC content platform API",
        },
        servers: [
          { url: "http://localhost:3000", description: "Local development" },
        ],
      },
    }),
  );

  app.get(
    "/api/docs",
    Scalar({
      url: "/api/openapi.json",
      pageTitle: "S/NC API Reference",
    }),
  );
}
