/**
 * Integration test: the Founder Supporter API surface against real PostgreSQL.
 *
 * Boots the real app under pinned config variants and exercises, with real sessions and
 * rows: the always-on config endpoint under every flag combination, the shared
 * ALREADY_SUBSCRIBED guard on the fixed and Founder checkouts, the me/founder and admin
 * listings, the Founder badge in chat, the join-page plan leak regression, `/api/me`'s
 * Founder fields, and the e2e test-control seed and cleanup. Stripe is replaced by an
 * in-memory client so no call leaves the machine.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";

import { AdminFoundersResponseSchema, FounderMeResponseSchema } from "@snc/shared";

import type { Config } from "../../src/config.js";

// ── Constants ──

const RUN = randomUUID().slice(0, 8);
const TEST_CONTROL_SECRET = "founder-routes-test-control-secret-32ch";
const HANDLE = `founder-it-${RUN}`;
const PLATFORM_PLAN_ID = `plan_fr_platform_${RUN}`;
const CREATOR_PLAN_ID = `plan_fr_creator_${RUN}`;
const RESERVED_EMAIL = `e2e-founder-${RUN}@example.com`;

const IDS = {
  founder: randomUUID(),
  oneTimeOnly: randomUUID(),
  legacy: randomUUID(),
  unset: randomUUID(),
  patron: randomUUID(),
  pastDue: randomUUID(),
  incomplete: randomUUID(),
  canceled: randomUUID(),
  stranger: randomUUID(),
  member: randomUUID(),
  stakeholder: randomUUID(),
  admin: randomUUID(),
  reserved: randomUUID(),
  creator: randomUUID(),
  paged: Array.from({ length: 5 }, () => randomUUID()),
};
const ALL_USERS: readonly string[] = [
  IDS.founder,
  IDS.oneTimeOnly,
  IDS.legacy,
  IDS.unset,
  IDS.patron,
  IDS.pastDue,
  IDS.incomplete,
  IDS.canceled,
  IDS.stranger,
  IDS.member,
  IDS.stakeholder,
  IDS.admin,
  IDS.reserved,
  ...IDS.paged,
];
const OTHER_FOUNDER_SESSION = `cs_fr_${randomUUID()}`;

// ── App boot (one real app per config variant) ──

const fakeStripe = {
  customers: { search: vi.fn(), create: vi.fn() },
  checkout: { sessions: { create: vi.fn() } },
};

type AppModule = typeof import("../../src/app.js");
type AuthModule = typeof import("../../src/auth/auth.js");

interface Booted {
  readonly app: AppModule["app"];
  readonly auth: AuthModule["auth"];
}

const pools: Array<{ end(options: { timeout: number }): Promise<void> }> = [];

/** Import the real app under a config variant. Every module is re-evaluated so `features` follows. */
const bootApp = async (overrides: Partial<Config>): Promise<Booted> => {
  vi.resetModules();
  vi.doMock("../../src/config.js", async () => {
    const actual = await vi.importActual<typeof import("../../src/config.js")>("../../src/config.js");
    const config = { ...actual.config, ...overrides };
    return { ...actual, config, features: actual.getFeatureFlags(config) };
  });
  vi.doMock("../../src/services/stripe-client.js", () => ({
    getStripe: () => ({ ok: true, value: fakeStripe }),
  }));
  const connection = await import("../../src/db/connection.js");
  pools.push(connection.sql);
  const { app } = await import("../../src/app.js");
  const { auth } = await import("../../src/auth/auth.js");
  return { app, auth };
};

const json = (method: string, body?: unknown, headers: Record<string, string> = {}) => ({
  method,
  headers: { "Content-Type": "application/json", ...headers },
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

// ── Fixtures (through the first booted app's db) ──

const main = await bootApp({ TEST_CONTROL_PROFILE: "e2e", TEST_CONTROL_SECRET });
const flagOff = await bootApp({ FEATURE_SUBSCRIPTION: false });
const switchOff = await bootApp({ FOUNDER_SUBSCRIPTION_ENABLED: false });
const { db } = await import("../../src/db/connection.js");
const { users, userRoles } = await import("../../src/db/schema/user.schema.js");
const { creatorProfiles } = await import("../../src/db/schema/creator.schema.js");
const { chatRooms } = await import("../../src/db/schema/chat.schema.js");
const { founderContributions, founderSupporters, subscriptionPlans, userSubscriptions } = await import(
  "../../src/db/schema/subscription.schema.js"
);
const { createMessage } = await import("../../src/services/chat.js");

const ROOM_ID = `room_fr_${RUN}`;

const signIn = (booted: Booted, userId: string | null): void => {
  const now = new Date();
  const session = vi.spyOn(booted.auth.api, "getSession");
  if (userId === null) {
    session.mockResolvedValue(null as unknown as Awaited<ReturnType<Booted["auth"]["api"]["getSession"]>>);
    return;
  }
  session.mockResolvedValue({
    user: {
      id: userId,
      name: `Founder user ${userId}`,
      email: `founder-routes-${userId}@example.test`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: randomUUID(), userId, token: randomUUID(),
      expiresAt: new Date(now.getTime() + 60_000), createdAt: now, updatedAt: now,
    },
  } as unknown as Awaited<ReturnType<Booted["auth"]["api"]["getSession"]>>);
};

const supporterRow = (userId: string, overrides: Partial<typeof founderSupporters.$inferSelect> = {}): typeof founderSupporters.$inferSelect => ({
  userId,
  stripeCustomerId: null,
  founderSince: new Date("2026-12-01T00:00:00.000Z"),
  preferenceOption: null,
  preferenceOther: null,
  preferenceUpdatedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const contributionRow = (userId: string, overrides: Partial<typeof founderContributions.$inferSelect> = {}): typeof founderContributions.$inferSelect => ({
  id: `fnd_fr_${randomUUID()}`,
  userId,
  stripeCheckoutSessionId: null,
  stripeInvoiceId: `in_fr_${randomUUID()}`,
  stripePaymentIntentId: null,
  stripeSubscriptionId: null,
  cadence: "one_time",
  amountCents: 1000,
  currency: "usd",
  status: "completed",
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const platformSubscription = (userId: string, status: "active" | "past_due" | "incomplete" | "canceled") => ({
  id: `sub_fr_${randomUUID()}`,
  userId,
  planId: PLATFORM_PLAN_ID,
  stripeSubscriptionId: `sub_fr_${randomUUID()}`,
  stripeCustomerId: `cus_fr_${randomUUID().slice(0, 8)}`,
  status,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  customPriceCents: null,
});

beforeAll(async () => {
  const now = new Date();
  await db.delete(users).where(inArray(users.id, ALL_USERS));
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, IDS.creator));
  await db.insert(users).values(
    ALL_USERS.map((id) => ({
      id,
      name: `Founder routes ${id}`,
      email: `founder-routes-${id}@example.test`,
      createdAt: now,
      updatedAt: now,
    })),
  );
  // The reserved e2e user registers with its reserved address, as the Playwright journey does.
  await db.update(users).set({ email: RESERVED_EMAIL }).where(eq(users.id, IDS.reserved));
  await db.insert(userRoles).values([
    { userId: IDS.stakeholder, role: "stakeholder" },
    { userId: IDS.admin, role: "admin" },
  ]);
  await db.insert(creatorProfiles).values({
    id: IDS.creator,
    displayName: "Founder Routes Creator",
    handle: HANDLE,
    status: "active",
  });
  await db.insert(subscriptionPlans).values([
    {
      id: PLATFORM_PLAN_ID,
      name: "Routes Platform Plan",
      type: "platform",
      creatorId: null,
      stripePriceId: `price_fr_platform_${RUN}`,
      price: 999,
      interval: "month",
      active: true,
    },
    {
      id: CREATOR_PLAN_ID,
      name: "Routes Creator Plan",
      type: "creator",
      creatorId: IDS.creator,
      stripePriceId: `price_fr_creator_${RUN}`,
      price: 500,
      interval: "month",
      active: true,
    },
  ]);
  await db.insert(userSubscriptions).values([
    platformSubscription(IDS.patron, "active"),
    platformSubscription(IDS.pastDue, "past_due"),
    platformSubscription(IDS.incomplete, "incomplete"),
    platformSubscription(IDS.canceled, "canceled"),
  ]);

  // Founder with a monthly subscription and three months of contributions.
  await db.insert(founderSupporters).values([
    supporterRow(IDS.founder, {
      stripeCustomerId: "cus_fr_founder",
      founderSince: new Date("2026-12-01T00:00:00.000Z"),
      preferenceOption: "first_party_content",
      preferenceUpdatedAt: new Date("2026-12-01T00:00:00.000Z"),
    }),
    supporterRow(IDS.oneTimeOnly, {
      founderSince: new Date("2026-12-02T00:00:00.000Z"),
      preferenceOption: "other",
      preferenceOther: "More live jazz",
      preferenceUpdatedAt: new Date("2026-12-02T00:00:00.000Z"),
    }),
    supporterRow(IDS.legacy, { founderSince: new Date("2026-12-03T00:00:00.000Z"), preferenceOption: "legacy_removed_key" }),
    supporterRow(IDS.unset, { founderSince: new Date("2026-12-04T00:00:00.000Z") }),
    ...IDS.paged.map((userId, index) =>
      supporterRow(userId, { founderSince: new Date(Date.UTC(2026, 0, 1 + index)) }),
    ),
  ]);
  await db.insert(userSubscriptions).values({
    id: `sub_fr_${randomUUID()}`,
    userId: IDS.founder,
    planId: "plan_founder_monthly",
    stripeSubscriptionId: `sub_fr_founder_${RUN}`,
    stripeCustomerId: "cus_fr_founder",
    status: "active",
    currentPeriodEnd: new Date("2027-01-01T00:00:00.000Z"),
    cancelAtPeriodEnd: false,
    customPriceCents: 1500,
  });
  await db.insert(founderContributions).values([
    contributionRow(IDS.founder, {
      stripeCheckoutSessionId: `cs_fr_founder_${RUN}`,
      stripeInvoiceId: null,
      stripeSubscriptionId: `sub_fr_founder_${RUN}`,
      cadence: "monthly",
      amountCents: 1500,
      status: "active",
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
    }),
    contributionRow(IDS.founder, { cadence: "monthly", amountCents: 1500, createdAt: new Date("2026-12-03T00:00:00.000Z") }),
    contributionRow(IDS.founder, { cadence: "monthly", amountCents: 1500, createdAt: new Date("2026-12-04T00:00:00.000Z") }),
    contributionRow(IDS.oneTimeOnly, { stripeCheckoutSessionId: OTHER_FOUNDER_SESSION, amountCents: 2000 }),
  ]);
  await db.insert(chatRooms).values({ id: ROOM_ID, type: "platform", name: "Founder Routes Room" });
});

beforeEach(() => {
  fakeStripe.customers.search.mockResolvedValue({ data: [] } as never);
  fakeStripe.customers.create.mockResolvedValue({ id: "cus_fr_fake" } as never);
  fakeStripe.checkout.sessions.create.mockResolvedValue({ url: "https://checkout.stripe.com/fake" } as never);
  for (const booted of [main, flagOff, switchOff]) signIn(booted, null);
});

afterAll(async () => {
  await db.delete(founderContributions).where(inArray(founderContributions.userId, ALL_USERS));
  await db.delete(founderSupporters).where(inArray(founderSupporters.userId, ALL_USERS));
  await db.delete(userSubscriptions).where(inArray(userSubscriptions.userId, ALL_USERS));
  await db.delete(subscriptionPlans).where(inArray(subscriptionPlans.id, [PLATFORM_PLAN_ID, CREATOR_PLAN_ID]));
  await db.delete(chatRooms).where(eq(chatRooms.id, ROOM_ID));
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, IDS.creator));
  await db.delete(users).where(inArray(users.id, ALL_USERS));
  for (const pool of pools) await pool.end({ timeout: 5_000 });
  vi.restoreAllMocks();
});

// ── Tests ──

describe("GET /api/subscriptions/founder/config", () => {
  it("is enabled while the subscription flag and the runtime switch are both on", async () => {
    const res = await main.app.request("/api/subscriptions/founder/config");
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      enabled: true,
      minAmountCents: 100,
      maxAmountCents: 10_000_000,
      monthlyPresetsCents: [500, 1000, 2500],
      oneTimePresetsCents: [1000, 2500, 5000],
    });
    expect(body.preferenceOptions.map((option: { key: string }) => option.key)).toContain("other");
  });

  it("answers 200 with enabled false, never 404, when the subscription feature is off", async () => {
    const res = await flagOff.app.request("/api/subscriptions/founder/config");

    expect(res.status).toBe(200);
    expect((await res.json()).enabled).toBe(false);
    // The checkout route itself is unmounted with the feature.
    signIn(flagOff, IDS.stranger);
    expect((await flagOff.app.request("/api/subscriptions/founder/checkout", json("POST", { cadence: "one_time", amountCents: 100 }))).status).toBe(404);
  });

  it("answers 200 with enabled false when only the runtime switch is off", async () => {
    const res = await switchOff.app.request("/api/subscriptions/founder/config");

    expect(res.status).toBe(200);
    expect((await res.json()).enabled).toBe(false);
  });
});

describe("POST /api/subscriptions/founder/checkout", () => {
  const monthly = json("POST", { cadence: "monthly", amountCents: 1500, preference: { option: "other", otherText: "  Jazz  " } });

  it("answers 403 FOUNDER_SUBSCRIPTION_DISABLED while the runtime switch is off", async () => {
    signIn(switchOff, IDS.stranger);
    const res = await switchOff.app.request("/api/subscriptions/founder/checkout", monthly);

    expect(res.status).toBe(403);
    expect(await res.json()).toStrictEqual({
      error: { code: "FOUNDER_SUBSCRIPTION_DISABLED", message: "Founder supporter checkout is not currently enabled" },
    });
    expect(fakeStripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("answers 401 without a session", async () => {
    expect((await main.app.request("/api/subscriptions/founder/checkout", monthly)).status).toBe(401);
  });

  it.each([
    ["active", "patron"],
    ["past_due", "pastDue"],
    ["incomplete", "incomplete"],
  ] as const)("refuses a monthly cadence with 409 ALREADY_SUBSCRIBED over an %s platform subscription", async (_status, key) => {
    signIn(main, IDS[key]);
    const res = await main.app.request("/api/subscriptions/founder/checkout", monthly);
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.error).toStrictEqual({
      code: "ALREADY_SUBSCRIBED",
      message: "You already have an active or pending platform subscription",
    });
    expect(fakeStripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("still lets the same subscriber make a one-time contribution", async () => {
    signIn(main, IDS.patron);
    const res = await main.app.request("/api/subscriptions/founder/checkout", json("POST", { cadence: "one_time", amountCents: 2500 }));

    expect(res.status).toBe(200);
    expect((await res.json()).checkoutUrl).toBe("https://checkout.stripe.com/fake");
    // The customer stored on the existing subscription is reused; Stripe Search is never called.
    expect(fakeStripe.customers.search).not.toHaveBeenCalled();
    expect(fakeStripe.checkout.sessions.create).toHaveBeenCalledWith(expect.objectContaining({ customer: expect.any(String), mode: "payment" }));
  });

  it("lets a user whose only platform subscription is canceled start a monthly one", async () => {
    signIn(main, IDS.canceled);
    const res = await main.app.request("/api/subscriptions/founder/checkout", monthly);

    expect(res.status).toBe(200);
    expect(fakeStripe.checkout.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        metadata: expect.objectContaining({ preferenceOption: "other", preferenceOther: "Jazz" }),
      }),
    );
  });

  it("answers 400 for an amount outside the bounds or a malformed preference", async () => {
    signIn(main, IDS.stranger);

    expect((await main.app.request("/api/subscriptions/founder/checkout", json("POST", { cadence: "monthly", amountCents: 99 }))).status).toBe(400);
    expect((await main.app.request("/api/subscriptions/founder/checkout", json("POST", { cadence: "monthly", amountCents: 10_000_001 }))).status).toBe(400);
    expect((await main.app.request("/api/subscriptions/founder/checkout", json("POST", { cadence: "monthly", amountCents: 100, preference: { option: "other", otherText: " " } }))).status).toBe(400);
  });
});

describe("POST /api/subscriptions/checkout (fixed plan) under the shared guard", () => {
  const checkout = json("POST", { planId: PLATFORM_PLAN_ID });

  it.each([
    ["active", "patron"],
    ["past_due", "pastDue"],
    ["incomplete", "incomplete"],
  ] as const)("refuses a platform plan with 409 ALREADY_SUBSCRIBED over an %s platform subscription", async (_status, key) => {
    signIn(main, IDS[key]);
    const res = await main.app.request("/api/subscriptions/checkout", checkout);

    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("ALREADY_SUBSCRIBED");
    expect(fakeStripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("does not apply the guard to a creator plan", async () => {
    signIn(main, IDS.patron);
    const res = await main.app.request("/api/subscriptions/checkout", json("POST", { planId: CREATOR_PLAN_ID }));

    expect(res.status).toBe(200);
  });

  it("lets a user without a blocking platform subscription through", async () => {
    signIn(main, IDS.canceled);
    expect((await main.app.request("/api/subscriptions/checkout", checkout)).status).toBe(200);
    signIn(main, IDS.stranger);
    expect((await main.app.request("/api/subscriptions/checkout", checkout)).status).toBe(200);
  });
});

describe("GET /api/me", () => {
  it("carries the Founder fields beside isPatron", async () => {
    signIn(main, IDS.founder);
    const founder = await (await main.app.request("/api/me")).json();
    expect(founder.isFounder).toBe(true);
    expect(founder.founderSince).toBe("2026-12-01T00:00:00.000Z");
    expect(founder.isPatron).toBe(true);

    signIn(main, IDS.stranger);
    const stranger = await (await main.app.request("/api/me")).json();
    expect(stranger.isFounder).toBe(false);
    expect(stranger.founderSince).toBeNull();
    expect(stranger.isPatron).toBe(false);
  });
});

describe("GET /api/me/founder", () => {
  it("answers 401 without a session", async () => {
    expect((await main.app.request("/api/me/founder")).status).toBe(401);
  });

  it("returns the caller's status, newest-first history and preference", async () => {
    signIn(main, IDS.founder);
    const res = await main.app.request("/api/me/founder");
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.isFounder).toBe(true);
    expect(body.founderSince).toBe("2026-12-01T00:00:00.000Z");
    expect(body.preference).toStrictEqual({ option: "first_party_content", otherText: null, isListed: true });
    expect(body.contributions.map((contribution: { amountCents: number; status: string }) => [contribution.amountCents, contribution.status])).toEqual([
      [1500, "completed"],
      [1500, "completed"],
      [1500, "active"],
    ]);
    expect(body.matchedContribution).toBeNull();
  });

  it("matches only the caller's own session id", async () => {
    signIn(main, IDS.oneTimeOnly);
    const own = await (await main.app.request(`/api/me/founder?sessionId=${OTHER_FOUNDER_SESSION}`)).json();
    expect(own.matchedContribution).toMatchObject({ stripeCheckoutSessionId: OTHER_FOUNDER_SESSION, amountCents: 2000 });

    signIn(main, IDS.founder);
    const foreign = await (await main.app.request(`/api/me/founder?sessionId=${OTHER_FOUNDER_SESSION}`)).json();
    expect(foreign.matchedContribution).toBeNull();

    signIn(main, IDS.stranger);
    const stranger = await (await main.app.request(`/api/me/founder?sessionId=${OTHER_FOUNDER_SESSION}`)).json();
    expect(stranger).toStrictEqual({ isFounder: false, founderSince: null, preference: null, contributions: [], matchedContribution: null });
  });

  it("reads a legacy stored key without failing, flagged as unlisted", async () => {
    signIn(main, IDS.legacy);
    const body = await (await main.app.request("/api/me/founder")).json();

    expect(body.isFounder).toBe(true);
    expect(body.preference).toStrictEqual({ option: "legacy_removed_key", otherText: null, isListed: false });
  });

  it("reports a null preference for a Founder who never set one, never an empty-keyed object", async () => {
    signIn(main, IDS.unset);
    const res = await main.app.request("/api/me/founder");
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.isFounder).toBe(true);
    expect(body.founderSince).toBe("2026-12-04T00:00:00.000Z");
    expect(body.preference).toBeNull();
    expect(FounderMeResponseSchema.safeParse(body).success).toBe(true);
  });

  it("stays mounted when the subscription feature is off", async () => {
    signIn(flagOff, IDS.founder);
    const res = await flagOff.app.request("/api/me/founder");

    expect(res.status).toBe(200);
    expect((await res.json()).isFounder).toBe(true);
  });
});

describe("PATCH /api/me/founder/preference", () => {
  const patch = (preference: unknown) => main.app.request("/api/me/founder/preference", json("PATCH", preference));

  it("answers 401 without a session and 403 NOT_A_FOUNDER for a non-founder", async () => {
    expect((await patch({ option: "artists_repertoire" })).status).toBe(401);

    signIn(main, IDS.stranger);
    const res = await patch({ option: "artists_repertoire" });

    expect(res.status).toBe(403);
    expect(await res.json()).toStrictEqual({
      error: { code: "NOT_A_FOUNDER", message: "Only Founder supporters can update this preference" },
    });
  });

  it("stores a normalized preference for a Founder and reports it in read shape", async () => {
    signIn(main, IDS.founder);

    const res = await patch({ option: "other", otherText: "  Community events first  " });
    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ preference: { option: "other", otherText: "Community events first", isListed: true } });

    const [row] = await db.select().from(founderSupporters).where(eq(founderSupporters.userId, IDS.founder));
    expect(row!.preferenceOther).toBe("Community events first");
    expect(row!.preferenceUpdatedAt).toBeInstanceOf(Date);

    // A listed option clears the free text, and the stored row never contradicts its option.
    const cleared = await patch({ option: "creator_services", otherText: "ignored" });
    expect(await cleared.json()).toStrictEqual({ preference: { option: "creator_services", otherText: null, isListed: true } });
  });

  it("refuses an other option without text", async () => {
    signIn(main, IDS.founder);

    expect((await patch({ option: "other", otherText: "" })).status).toBe(400);
  });

  it("stays available to a Founder when the runtime switch is off", async () => {
    signIn(switchOff, IDS.paged[0]!);
    const res = await switchOff.app.request("/api/me/founder/preference", json("PATCH", { option: "other", otherText: "Still editing" }));

    expect(res.status).toBe(200);
  });
});

describe("GET /api/admin/founders", () => {
  it("answers 401 without a session and 403 for a member or a stakeholder", async () => {
    expect((await main.app.request("/api/admin/founders")).status).toBe(401);

    for (const userId of [IDS.member, IDS.stakeholder]) {
      signIn(main, userId);
      const res = await main.app.request("/api/admin/founders");
      expect(res.status).toBe(403);
      expect((await res.json()).error.code).toBe("FORBIDDEN");
    }
  });

  it("lists supporters newest-first with accurate counts, including unset and unlisted", async () => {
    signIn(main, IDS.admin);
    const res = await main.app.request("/api/admin/founders?limit=100");
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.totalFounders).toBeGreaterThanOrEqual(9);
    const counts = Object.fromEntries(body.preferenceCounts.map((entry: { key: string; count: number }) => [entry.key, entry.count]));
    expect(counts.other).toBeGreaterThanOrEqual(1);
    expect(counts.unlisted).toBeGreaterThanOrEqual(1);
    expect(counts.unset).toBeGreaterThanOrEqual(1);
    expect(body.preferenceCounts.find((entry: { key: string }) => entry.key === "unlisted").label).not.toBe("");
    expect(body.otherWriteIns).toEqual(
      expect.arrayContaining([expect.objectContaining({ userId: IDS.oneTimeOnly, otherText: "More live jazz", updatedAt: "2026-12-02T00:00:00.000Z" })]),
    );

    // The Founder's own preference may have been edited by an earlier test: read it as stored.
    const [founderRow] = await db.select().from(founderSupporters).where(eq(founderSupporters.userId, IDS.founder));
    expect(counts[founderRow!.preferenceOption!]).toBeGreaterThanOrEqual(1);
    const ours = body.items.filter((item: { userId: string }) => ALL_USERS.includes(item.userId));
    const founderItem = ours.find((item: { userId: string }) => item.userId === IDS.founder);
    expect(founderItem).toMatchObject({
      email: `founder-routes-${IDS.founder}@example.test`,
      stripeCustomerId: "cus_fr_founder",
      founderSince: "2026-12-01T00:00:00.000Z",
      preference: { option: founderRow!.preferenceOption, otherText: founderRow!.preferenceOther, isListed: true },
      preferenceUpdatedAt: founderRow!.preferenceUpdatedAt!.toISOString(),
      totalContributedCents: 4500,
      contributionCount: 3,
      hasActiveMonthly: true,
    });
    expect(ours.find((item: { userId: string }) => item.userId === IDS.oneTimeOnly)).toMatchObject({
      totalContributedCents: 2000,
      contributionCount: 1,
      hasActiveMonthly: false,
      preference: { option: "other", otherText: "More live jazz", isListed: true },
    });
    // A supporter who never set a preference is listed with an explicit null.
    expect(ours.find((item: { userId: string }) => item.userId === IDS.unset)).toMatchObject({
      preference: null,
      preferenceUpdatedAt: null,
      totalContributedCents: 0,
      contributionCount: 0,
      hasActiveMonthly: false,
    });
    expect(AdminFoundersResponseSchema.safeParse(body).success).toBe(true);
    // Newest founder_since first, user id breaking ties.
    const positions = ours.map((item: { userId: string }) => item.userId);
    expect(positions.indexOf(IDS.unset)).toBeLessThan(positions.indexOf(IDS.legacy));
    expect(positions.indexOf(IDS.legacy)).toBeLessThan(positions.indexOf(IDS.founder));
  });

  it("walks every supporter across stable cursor pages without repeats", async () => {
    signIn(main, IDS.admin);
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const page = await (await main.app.request(`/api/admin/founders?limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`)).json();
      seen.push(...page.items.map((item: { userId: string }) => item.userId));
      cursor = page.nextCursor;
      pages++;
      expect(pages).toBeLessThan(500);
    } while (cursor !== null);

    expect(new Set(seen).size).toBe(seen.length);
    for (const userId of [...IDS.paged, IDS.founder, IDS.oneTimeOnly, IDS.legacy, IDS.unset]) {
      expect(seen).toContain(userId);
    }
    // The paged fixtures step one day at a time: the newest of them is walked first.
    const pagedPositions = IDS.paged.map((userId) => seen.indexOf(userId));
    expect(pagedPositions).toEqual([...pagedPositions].sort((a, b) => b - a));
  });

  it("answers 400 for a malformed cursor", async () => {
    signIn(main, IDS.admin);

    const res = await main.app.request("/api/admin/founders?cursor=not-a-cursor");

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
  });
});

describe("chat Founder badge", () => {
  it("resolves the founder badge for a Founder and nothing for a stranger", async () => {
    const founder = await createMessage({ roomId: ROOM_ID, userId: IDS.founder, userName: "Founder", avatarUrl: null, content: "hello" });
    const stranger = await createMessage({ roomId: ROOM_ID, userId: IDS.stranger, userName: "Stranger", avatarUrl: null, content: "hello" });

    expect(founder.ok && founder.value.badges).toEqual(["platform", "founder"]);
    expect(stranger.ok && stranger.value.badges).toEqual([]);
  });
});

describe("GET /api/join/:handle plan leak regression", () => {
  it("lists only active plans, so the canonical Founder plan never surfaces", async () => {
    const res = await main.app.request(`/api/join/${HANDLE}`);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.creatorPlans.map((plan: { id: string }) => plan.id)).toEqual([CREATOR_PLAN_ID]);
    expect(body.sncPlans.map((plan: { id: string }) => plan.id)).toContain(PLATFORM_PLAN_ID);
    expect(JSON.stringify(body)).not.toContain("plan_founder_monthly");
    // The canonical plan is there, inactive, for the monthly subscriptions to point at.
    const [plan] = await db.select({ active: subscriptionPlans.active }).from(subscriptionPlans).where(eq(subscriptionPlans.id, "plan_founder_monthly"));
    expect(plan!.active).toBe(false);
  });
});

describe("test-control founder supporter seed and cleanup", () => {
  const headers = { "x-test-control-secret": TEST_CONTROL_SECRET };
  const seed = (body: unknown, extra: Record<string, string> = headers) =>
    main.app.request("/api/test-control/founder-supporter", json("POST", body, extra));
  const cleanup = (email: string) =>
    main.app.request(`/api/test-control/founder-supporter?email=${encodeURIComponent(email)}`, { method: "DELETE", headers });

  it("refuses without the secret and for an address outside the reserved namespace", async () => {
    expect((await seed({ email: RESERVED_EMAIL, cadence: "monthly", amountCents: 1500 }, {})).status).toBe(403);
    expect((await seed({ email: `founder-routes-${IDS.stranger}@example.test`, cadence: "monthly", amountCents: 1500 })).status).toBe(400);
    expect((await cleanup(`founder-routes-${IDS.stranger}@example.test`)).status).toBe(400);
    // The stranger is untouched by the refused cleanup.
    expect(await db.select().from(users).where(eq(users.id, IDS.stranger))).toHaveLength(1);
  });

  it("answers 404 for a reserved address with no user", async () => {
    expect((await seed({ email: `e2e-founder-nobody-${RUN}@example.com`, cadence: "one_time", amountCents: 100 })).status).toBe(404);
  });

  it("seeds a paid monthly Founder through the real handler, then cleans up every row but the plan", async () => {
    const seeded = await seed({ email: RESERVED_EMAIL, cadence: "monthly", amountCents: 1800, preference: { option: "artists_repertoire" } });
    expect(seeded.status).toBe(200);
    const ids = await seeded.json();
    expect(ids).toMatchObject({ userId: IDS.reserved, stripeSubscriptionId: expect.stringMatching(/^sub_e2e_/) });

    const [subscription] = await db.select().from(userSubscriptions).where(eq(userSubscriptions.userId, IDS.reserved));
    expect(subscription).toMatchObject({ planId: "plan_founder_monthly", status: "active", customPriceCents: 1800 });
    const [supporter] = await db.select().from(founderSupporters).where(eq(founderSupporters.userId, IDS.reserved));
    expect(supporter).toMatchObject({ preferenceOption: "artists_repertoire" });
    expect(await db.select().from(founderContributions).where(eq(founderContributions.userId, IDS.reserved))).toHaveLength(1);

    signIn(main, IDS.reserved);
    const me = await (await main.app.request(`/api/me/founder?sessionId=${ids.stripeCheckoutSessionId}`)).json();
    expect(me.isFounder).toBe(true);
    expect(me.matchedContribution).toMatchObject({ amountCents: 1800, cadence: "monthly", status: "active" });

    const removed = await cleanup(RESERVED_EMAIL);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toStrictEqual({ contributionsDeleted: 1, supportersDeleted: 1, subscriptionsDeleted: 1, usersDeleted: 1 });
    expect(await db.select().from(users).where(eq(users.id, IDS.reserved))).toEqual([]);
    expect(await db.select().from(userSubscriptions).where(eq(userSubscriptions.userId, IDS.reserved))).toEqual([]);
    expect(await db.select().from(founderSupporters).where(eq(founderSupporters.userId, IDS.reserved))).toEqual([]);
    expect(await db.select().from(founderContributions).where(eq(founderContributions.userId, IDS.reserved))).toEqual([]);
    // The shared canonical plan survives every cleanup.
    expect(await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, "plan_founder_monthly"))).toHaveLength(1);

    // A second cleanup of the same address is a harmless no-op.
    expect(await (await cleanup(RESERVED_EMAIL)).json()).toStrictEqual({ contributionsDeleted: 0, supportersDeleted: 0, subscriptionsDeleted: 0, usersDeleted: 0 });
  });
});
