import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import { z } from "zod";

import {
  AdminFoundersQuerySchema,
  AdminFoundersResponseSchema,
  FounderConfigResponseSchema,
  FounderMeResponseSchema,
  UpdateFounderPreferenceRequestSchema,
  UpdateFounderPreferenceResponseSchema,
} from "@snc/shared";

import { ERROR_400, ERROR_401, ERROR_403 } from "../lib/openapi-errors.js";
import { validator } from "../lib/validator.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";
import {
  getFounderConfig,
  getMyFounderStatus,
  listAdminFounders,
  updateMyFounderPreference,
} from "../services/founder-supporter.js";

// ── Schemas ──

const FounderMeQuerySchema = z.object({
  sessionId: z.string().min(1).optional(),
});

// ── Routes ──

/**
 * Always-on Founder checkout configuration, mounted at `/api/subscriptions` outside the
 * subscription feature gate: the web must learn `enabled: false` (never a 404) when the
 * flag or the runtime switch is off, so `/pricing` can revert without a rebuild.
 */
export const founderConfigRoutes = new Hono();

founderConfigRoutes.get(
  "/founder/config",
  describeRoute({
    description:
      "Founder supporter checkout configuration. Always mounted: `enabled` is true only " +
      "while the subscription feature and FOUNDER_SUBSCRIPTION_ENABLED are both on.",
    tags: ["subscriptions", "founder"],
    responses: {
      200: {
        description: "Founder checkout configuration",
        content: { "application/json": { schema: resolver(FounderConfigResponseSchema) } },
      },
    },
  }),
  (c) => c.json(getFounderConfig()),
);

/**
 * The authenticated user's own Founder status, preference and contribution history,
 * mounted at `/api/me/founder`. Always mounted: existing Founders keep their settings
 * editor even when new checkouts are switched off.
 */
export const meFounderRoutes = new Hono<AuthEnv>();

meFounderRoutes.get(
  "/",
  requireAuth,
  describeRoute({
    description:
      "The caller's Founder status, stored preference and contribution history (newest 50). " +
      "An optional `sessionId` is matched against the caller's own contributions only, so the " +
      "checkout success page can confirm the exact payment it returns from.",
    tags: ["me", "founder"],
    responses: {
      200: {
        description: "Founder status; `isFounder: false` for a non-supporter",
        content: { "application/json": { schema: resolver(FounderMeResponseSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
    },
  }),
  validator("query", FounderMeQuerySchema),
  async (c) => {
    const result = await getMyFounderStatus(c.get("user").id, c.req.valid("query").sessionId);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

meFounderRoutes.patch(
  "/preference",
  requireAuth,
  describeRoute({
    description:
      "Replace the caller's content/services preference. `otherText` is required for the " +
      "`other` option and cleared for every other option.",
    tags: ["me", "founder"],
    responses: {
      200: {
        description: "The stored preference",
        content: {
          "application/json": { schema: resolver(UpdateFounderPreferenceResponseSchema) },
        },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: { ...ERROR_403, description: "NOT_A_FOUNDER: the caller is not a Founder supporter" },
    },
  }),
  validator("json", UpdateFounderPreferenceRequestSchema),
  async (c) => {
    const result = await updateMyFounderPreference(c.get("user").id, c.req.valid("json"));
    if (!result.ok) throw result.error;
    return c.json({ preference: result.value });
  },
);

/**
 * Administrator view of Founder Supporters, mounted at `/api/admin/founders` ahead of
 * `/api/admin`. Chains `requireAuth` then `requireRole("admin")`: it names supporters and
 * shows how much each has paid.
 */
export const adminFounderRoutes = new Hono<AuthEnv>();

adminFounderRoutes.get(
  "/",
  requireAuth,
  requireRole("admin"),
  describeRoute({
    description:
      "Founder Supporters newest-first with a keyset cursor, each with contribution totals " +
      "and whether a monthly subscription is active, plus the preference breakdown across " +
      "all supporters (unknown stored keys as `unlisted`, none as `unset`) and recent `Other` write-ins.",
    tags: ["admin", "founder"],
    responses: {
      200: {
        description: "Paginated Founder Supporters with aggregates",
        content: { "application/json": { schema: resolver(AdminFoundersResponseSchema) } },
      },
      400: ERROR_400,
      401: ERROR_401,
      403: ERROR_403,
    },
  }),
  validator("query", AdminFoundersQuerySchema),
  async (c) => {
    const result = await listAdminFounders(c.req.valid("query"));
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);
