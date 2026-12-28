import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import { z } from "zod";

import {
  DeleteAccountRequestSchema,
  DeleteAccountResponseSchema,
  SessionSchema,
  UserSchema,
} from "@snc/shared";

import { auth } from "../auth/auth.js";
import { config } from "../config.js";
import { getUserRoles } from "../auth/user-roles.js";
import { db } from "../db/connection.js";
import { accounts } from "../db/schema/user.schema.js";
import { subscriptionPlans, userSubscriptions } from "../db/schema/subscription.schema.js";
import { getFounderIdentity } from "../services/founder-supporter.js";
import { requireAuth } from "../middleware/require-auth.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { getScopedRateLimitMax, rateLimiter } from "../middleware/rate-limit.js";
import { ERROR_400, ERROR_401, ERROR_403, ERROR_409, ERROR_429 } from "../lib/openapi-errors.js";
import { buildExpiredSessionCookieHeaders } from "../lib/account-deletion-security.js";
import { validator } from "../lib/validator.js";
import { rootLogger } from "../logging/logger.js";
import { deleteAccount } from "../services/account-deletion.js";
import { exportAccountData } from "../services/account-export.js";

// ── Schemas ──

const MeAuthenticatedResponse = z.object({
  user: UserSchema,
  session: SessionSchema,
  roles: z.array(z.string()),
  isPatron: z.boolean(),
  /** Permanent Founder Supporter status; independent of any live subscription or feature flag. */
  isFounder: z.boolean(),
  founderSince: z.string().nullable(),
  adminMfaRequired: z.boolean(),
});

const MeUnauthenticatedResponse = z.object({
  user: z.null(),
});

// ── Public API ──

const meExportLimiter = rateLimiter({
  windowMs: 60_000,
  max: getScopedRateLimitMax(config, 3),
});
const meDeleteLimiter = rateLimiter({
  windowMs: 60_000,
  max: getScopedRateLimitMax(config, 5),
});

export const meRoutes = new Hono<AuthEnv>();

meRoutes.get(
  "/",
  describeRoute({
    description:
      "Return the current user's session enriched with roles, or { user: null } when unauthenticated",
    tags: ["me"],
    responses: {
      200: {
        description: "Current user with session and roles, or null user",
        content: {
          "application/json": {
            schema: resolver(
              z.union([MeAuthenticatedResponse, MeUnauthenticatedResponse]),
            ),
          },
        },
      },
    },
  }),
  async (c) => {
    const sessionResult = await auth.api.getSession({
      headers: c.req.raw.headers,
    });

    if (!sessionResult) {
      return c.json({ user: null });
    }

    const [roles, patronRow, founder] = await Promise.all([
      getUserRoles(sessionResult.user.id),
      db
        .select({ id: userSubscriptions.id })
        .from(userSubscriptions)
        .innerJoin(subscriptionPlans, eq(userSubscriptions.planId, subscriptionPlans.id))
        .where(
          and(
            eq(userSubscriptions.userId, sessionResult.user.id),
            eq(userSubscriptions.status, "active"),
            eq(subscriptionPlans.type, "platform"),
          ),
        )
        .limit(1),
      getFounderIdentity(sessionResult.user.id),
    ]);

    const isPatron = patronRow.length > 0;

    return c.json({
      user: {
        ...sessionResult.user,
        image: sessionResult.user.image ?? null,
        twoFactorEnabled: Boolean(sessionResult.user.twoFactorEnabled),
      },
      session: sessionResult.session,
      roles,
      isPatron,
      isFounder: founder.isFounder,
      founderSince: founder.founderSince,
      adminMfaRequired:
        config.REQUIRE_ADMIN_MFA &&
        roles.includes("admin") &&
        sessionResult.user.twoFactorEnabled !== true,
    });
  },
);

meRoutes.get(
  "/providers",
  requireAuth,
  describeRoute({
    tags: ["me"],
    summary: "List linked account providers",
    responses: { 200: { description: "Provider list" } },
  }),
  async (c) => {
    const user = c.get("user");

    const rows = await db
      .select({ providerId: accounts.providerId })
      .from(accounts)
      .where(eq(accounts.userId, user.id));

    const providers = rows.map((r) => r.providerId);
    const hasPassword = providers.includes("credential");

    return c.json({ providers, hasPassword });
  },
);

meRoutes.get(
  "/export",
  meExportLimiter,
  requireAuth,
  describeRoute({
    description: "Download the complete versioned, allowlisted personal-data export as JSON",
    tags: ["me", "privacy"],
    responses: {
      200: { description: "Versioned JSON personal-data export" },
      401: ERROR_401,
      429: ERROR_429,
    },
  }),
  async (c) => {
    const data = await exportAccountData(c.get("user").id);
    const logger = c.var?.logger ?? rootLogger;
    logger.info({
      event: "user_data_exported",
      userId: data.account.id,
      emailKeyedDataOmitted: data.emailKeyedDataOmitted,
    }, "User exported account data");
    return c.body(JSON.stringify(data), 200, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="snc-data-export-${data.exportedAt.slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    });
  },
);

meRoutes.post(
  "/delete",
  meDeleteLimiter,
  requireAuth,
  describeRoute({
    description: "Re-authenticate and permanently erase the current account after safety guards",
    tags: ["me", "privacy"],
    responses: {
      200: {
        description: "Account deleted",
        content: { "application/json": { schema: resolver(DeleteAccountResponseSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
      409: ERROR_409,
      429: ERROR_429,
    },
  }),
  validator("json", DeleteAccountRequestSchema),
  async (c) => {
    const result = await deleteAccount(
      c.get("user").id,
      c.get("session").id,
      c.req.valid("json"),
    );
    if (!result.ok) throw result.error;

    const context = await auth.$context;
    const cookies = [context.authCookies.sessionToken];
    if ("sessionData" in context.authCookies) cookies.push(context.authCookies.sessionData);
    for (const header of buildExpiredSessionCookieHeaders(cookies)) {
      c.header("Set-Cookie", header, { append: true });
    }
    const logger = c.var?.logger ?? rootLogger;
    logger.info({
      event: "user_account_deleted",
      userId: c.get("user").id,
      emailKeyedDeleted: result.value.emailKeyedDeleted,
    }, "User deleted account");
    return c.json({ deleted: true as const });
  },
);
