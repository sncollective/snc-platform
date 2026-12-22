import { timingSafeEqual } from "node:crypto";

import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import { z } from "zod";

import {
  FOUNDER_MAX_AMOUNT_CENTS,
  FOUNDER_MIN_AMOUNT_CENTS,
  ForbiddenError,
  FounderCadenceSchema,
  FounderPreferenceWriteSchema,
} from "@snc/shared";

import { validator } from "../lib/validator.js";
import { config } from "../config.js";
import { MAILING_LIST_E2E_EMAIL_PATTERN, issueMailingListE2eTokens } from "../services/mailing-list.js";
import { FOUNDER_E2E_EMAIL_PATTERN } from "../services/founder-supporter.js";
import {
  cleanupFounderSupporterE2e,
  cleanupSoftLaunchE2eState,
  resetAdminPlayoutPool,
  resetMayaCreatorProgramming,
  seedAdminPlayoutPool,
  seedFounderSupporterE2e,
  seedMayaCreatorProgramming,
} from "../services/test-control.js";

// ── Schemas ──

const MayaProgrammingSeedSchema = z.object({
  pool: z.boolean().optional(),
  queue: z.boolean().optional(),
  fixtureId: z.string().optional(),
  title: z.string().optional(),
  timestampIso: z.string().datetime().optional(),
  channelActive: z.boolean().optional(),
  syncPlaybackEngine: z.boolean().optional(),
});

const AdminPlayoutResetSchema = z.object({
  fixtureId: z.string().min(3).max(121),
});

const AdminPlayoutSeedSchema = AdminPlayoutResetSchema.extend({
  title: z.string().min(1).max(200).optional(),
  lastPlayedAtIso: z.string().datetime().optional(),
  playCount: z.number().int().min(1).max(10_000).optional(),
  createdAtIso: z.string().datetime().optional(),
});

const TEST_CONTROL_SECRET_HEADER = "x-test-control-secret";

/**
 * Reserved soft-launch e2e identities. The local part is namespaced by journey so the
 * cleanup can only ever target throwaway rows. The domain is RFC 2606 `example.com`, not
 * `.test`: the mail layer never sends to reserved `.test` addresses, and the join OTP and
 * studio confirmation journeys must be readable from the local Mailpit sink.
 */
const SOFT_LAUNCH_E2E_EMAIL = /^e2e-(?:join|studio)-[a-z0-9-]+@example\.com$/;

const SoftLaunchCleanupSchema = z.object({
  email: z.string().email().regex(
    SOFT_LAUNCH_E2E_EMAIL,
    "Only reserved soft-launch e2e addresses can be cleaned up",
  ),
});

/**
 * Mailing-list e2e runs have no inbox to read the confirmation email from. This buys the
 * signed links instead, and only for a reserved `e2e-mailing-list-*@example.com` address, so
 * the helper can never mint a working link for a real subscriber.
 */
const MailingListTokensSchema = z.object({
  email: z
    .string()
    .email()
    .regex(MAILING_LIST_E2E_EMAIL_PATTERN, "Only reserved mailing-list e2e addresses can be issued tokens"),
});

/**
 * Founder e2e seeds and cleanups only ever name a reserved `e2e-founder-*@example.com` user, so
 * the adapter can never mark a real supporter as paid or delete a real account.
 */
const FounderE2eEmailSchema = z.object({
  email: z
    .string()
    .email()
    .regex(FOUNDER_E2E_EMAIL_PATTERN, "Only reserved founder e2e addresses can be seeded or cleaned up"),
});

const FounderSupporterSeedSchema = FounderE2eEmailSchema.extend({
  cadence: FounderCadenceSchema,
  amountCents: z.number().int().min(FOUNDER_MIN_AMOUNT_CENTS).max(FOUNDER_MAX_AMOUNT_CENTS),
  preference: FounderPreferenceWriteSchema.nullable().optional(),
});

const secretsMatch = (provided: string | undefined, expected: string): boolean => {
  if (provided === undefined) return false;
  const providedBuffer = Buffer.from(provided, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
};

const requireTestControlSecret: MiddlewareHandler = async (c, next) => {
  const expected = config.TEST_CONTROL_SECRET;
  if (!expected) throw new ForbiddenError("Test-control secret is not configured");

  if (!secretsMatch(c.req.header(TEST_CONTROL_SECRET_HEADER), expected)) {
    throw new ForbiddenError("Invalid test-control secret");
  }

  await next();
};

// ── Route Surface ──

/**
 * E2E-only test-control surface.
 *
 * This router is mounted only by `app.ts` when the explicit test-control profile is enabled
 * outside production. Routes here are setup/reset adapters for Playwright, not product APIs.
 */
export const testControlRoutes = new Hono();

testControlRoutes.use("*", requireTestControlSecret);

testControlRoutes.get(
  "/status",
  describeRoute({
    description: "Report that the e2e-only test-control surface is mounted.",
    tags: ["test-control"],
    responses: {
      200: { description: "Test-control surface is available" },
    },
  }),
  (c) => c.json({ ok: true, profile: "e2e" as const }),
);

testControlRoutes.post(
  "/soft-launch/cleanup",
  describeRoute({
    description: "Delete a uniquely addressed soft-launch e2e inquiry and OTP-created user.",
    tags: ["test-control"],
    responses: {
      200: { description: "Soft-launch e2e state deleted" },
      400: { description: "Address is outside the reserved e2e namespace" },
      403: { description: "Missing or invalid test-control secret" },
    },
  }),
  validator("json", SoftLaunchCleanupSchema),
  async (c) => c.json(await cleanupSoftLaunchE2eState(c.req.valid("json").email)),
);

testControlRoutes.post(
  "/mailing-list-tokens",
  describeRoute({
    description:
      "Return the subscriber id, a signed confirmation token and a signed unsubscribe token " +
      "for a reserved mailing-list e2e address, so a run without an inbox can exercise the " +
      "confirm and unsubscribe endpoints with real signed links.",
    tags: ["test-control"],
    responses: {
      200: {
        description: "Signed tokens for the subscriber",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                subscriberId: z.string(),
                confirmToken: z.string(),
                unsubscribeToken: z.string(),
              }),
            ),
          },
        },
      },
      400: { description: "Address is outside the reserved e2e namespace" },
      403: { description: "Missing or invalid test-control secret" },
      404: { description: "No subscriber has that address" },
    },
  }),
  validator("json", MailingListTokensSchema),
  async (c) => {
    const result = await issueMailingListE2eTokens(c.req.valid("json").email);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

testControlRoutes.post(
  "/creator-programming/maya/reset",
  describeRoute({
    description: "Reset Maya creator-programming mutable demo state for e2e setup.",
    tags: ["test-control"],
    responses: {
      200: { description: "Maya programming state reset" },
      400: { description: "Invalid fixture options" },
      403: { description: "Missing or invalid test-control secret" },
      409: { description: "Required demo seed rows are missing" },
    },
  }),
  validator("json", MayaProgrammingSeedSchema.partial()),
  async (c) => {
    const body = c.req.valid("json");
    const result = await resetMayaCreatorProgramming(body);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

testControlRoutes.post(
  "/creator-programming/maya/seed",
  describeRoute({
    description: "Reset then seed Maya creator-programming state for e2e setup.",
    tags: ["test-control"],
    responses: {
      200: { description: "Maya programming state seeded" },
      400: { description: "Invalid seed options" },
      403: { description: "Missing or invalid test-control secret" },
      409: { description: "Required demo seed rows are missing" },
    },
  }),
  validator("json", MayaProgrammingSeedSchema),
  async (c) => {
    const body = c.req.valid("json");
    const result = await seedMayaCreatorProgramming(body);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

testControlRoutes.post(
  "/admin-playout/reset",
  describeRoute({
    description: "Reset deterministic admin-playout e2e fixture rows.",
    tags: ["test-control"],
    responses: {
      200: { description: "Admin playout fixture reset" },
      400: { description: "Invalid fixture options" },
      403: { description: "Missing or invalid test-control secret" },
    },
  }),
  validator("json", AdminPlayoutResetSchema),
  async (c) => {
    const body = c.req.valid("json");
    const result = await resetAdminPlayoutPool(body);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

testControlRoutes.post(
  "/admin-playout/seed",
  describeRoute({
    description:
      "Reset then seed a platform-channel played pool fixture (non-null last_played_at) for admin playout e2e setup.",
    tags: ["test-control"],
    responses: {
      200: { description: "Admin playout fixture seeded" },
      400: { description: "Invalid seed options" },
      403: { description: "Missing or invalid test-control secret" },
    },
  }),
  validator("json", AdminPlayoutSeedSchema),
  async (c) => {
    const body = c.req.valid("json");
    const result = await seedAdminPlayoutPool(body);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

testControlRoutes.post(
  "/founder-supporter",
  describeRoute({
    description:
      "Mark a reserved `e2e-founder-*@example.com` user as a paid Founder Supporter by running " +
      "the real checkout webhook handler over a synthetic settled Stripe session. The user must " +
      "already exist (register it through the UI first). Monthly seeds also record an active " +
      "subscription against the canonical Founder plan.",
    tags: ["test-control"],
    responses: {
      200: {
        description: "The seeded Founder ids",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                userId: z.string(),
                stripeCheckoutSessionId: z.string(),
                stripeSubscriptionId: z.string().nullable(),
              }),
            ),
          },
        },
      },
      400: { description: "Address is outside the reserved e2e namespace, or an invalid amount or preference" },
      403: { description: "Missing or invalid test-control secret" },
      404: { description: "No reserved user has that address" },
    },
  }),
  validator("json", FounderSupporterSeedSchema),
  async (c) => {
    const result = await seedFounderSupporterE2e(c.req.valid("json"));
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

testControlRoutes.delete(
  "/founder-supporter",
  describeRoute({
    description:
      "Delete a reserved `e2e-founder-*@example.com` user with their Founder contributions, " +
      "supporter row and subscriptions. The shared canonical Founder plan is never touched.",
    tags: ["test-control"],
    responses: {
      200: {
        description: "How many rows of each kind were removed",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                contributionsDeleted: z.number().int(),
                supportersDeleted: z.number().int(),
                subscriptionsDeleted: z.number().int(),
                usersDeleted: z.number().int(),
              }),
            ),
          },
        },
      },
      400: { description: "Address is outside the reserved e2e namespace" },
      403: { description: "Missing or invalid test-control secret" },
    },
  }),
  validator("query", FounderE2eEmailSchema),
  async (c) => {
    const result = await cleanupFounderSupporterE2e(c.req.valid("query").email);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);
