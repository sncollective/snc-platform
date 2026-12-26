/**
 * Integration test: the Stripe webhook against real PostgreSQL.
 *
 * Every event is signed with a pinned webhook secret and verified by the real Stripe
 * signature check; only the live subscription lookup is replaced, as it would call Stripe.
 * Covers the atomic dedupe + dispatch transaction, the fixed-plan handlers under it, the
 * Founder monthly and one-time checkouts (including out-of-order and duplicate cases),
 * renewals, status sync, and the checkout-vs-Settings preference ordering.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { randomUUID } from "node:crypto";

import Stripe from "stripe";
import { Hono } from "hono";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";

import { AppError } from "@snc/shared";

// ── Module mocks (registered before any module that reads config is imported) ──

const WEBHOOK_SECRET = "whsec_founder_webhook_integration_secret";
const SECRET_KEY = "sk_test_founder_webhook_integration_key";

vi.doMock("../../src/config.js", async () => {
  const actual = await vi.importActual<typeof import("../../src/config.js")>("../../src/config.js");
  return {
    ...actual,
    config: { ...actual.config, STRIPE_SECRET_KEY: SECRET_KEY, STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET },
  };
});

const mockRetrieveSubscription = vi.fn();
vi.doMock("../../src/services/stripe.js", async () => {
  const actual = await vi.importActual<typeof import("../../src/services/stripe.js")>("../../src/services/stripe.js");
  return { ...actual, retrieveSubscription: mockRetrieveSubscription };
});

/** Pass-through wrapper around the real handler, so one test can make it fail mid-transaction. */
const mockRecordFounderCheckoutCompleted = vi.fn();
let actualRecordFounderCheckoutCompleted: typeof import("../../src/services/founder-supporter.js").recordFounderCheckoutCompleted;
vi.doMock("../../src/services/founder-supporter.js", async () => {
  const actual = await vi.importActual<typeof import("../../src/services/founder-supporter.js")>("../../src/services/founder-supporter.js");
  actualRecordFounderCheckoutCompleted = actual.recordFounderCheckoutCompleted;
  return { ...actual, recordFounderCheckoutCompleted: mockRecordFounderCheckoutCompleted };
});

// ── Modules under test ──

const { db } = await import("../../src/db/connection.js");
const { founderContributions, founderSupporters, paymentEvents, subscriptionPlans, userSubscriptions } = await import(
  "../../src/db/schema/subscription.schema.js"
);
const { users } = await import("../../src/db/schema/user.schema.js");
const { errorHandler } = await import("../../src/middleware/error-handler.js");
const { rootLogger } = await import("../../src/logging/logger.js");
const { webhookRoutes } = await import("../../src/routes/webhook.routes.js");
const { getStripe } = await import("../../src/services/stripe-client.js");
const { getOrCreateCustomer } = await import("../../src/services/stripe.js");
const { updateMyFounderPreference } = await import("../../src/services/founder-supporter.js");

// ── Stable test IDs ──

const RUN = randomUUID().slice(0, 8);
const USER_IDS = {
  fixed: randomUUID(),
  rollback: randomUUID(),
  monthly: randomUUID(),
  late: randomUUID(),
  duplicate: randomUUID(),
  renewal: randomUUID(),
  deleted: randomUUID(),
  failed: randomUUID(),
  oneTime: randomUUID(),
  refused: randomUUID(),
  unpaidFixed: randomUUID(),
  race: randomUUID(),
};
const ALL_USERS = Object.values(USER_IDS);
const FIXED_PLAN_ID = `plan_it_fixed_${RUN}`;
const PLATFORM_PLAN_ID = `plan_it_platform_${RUN}`;
const eventIds: string[] = [];
let eventSeq = 0;
const nextEventId = (kind: string): string => {
  eventSeq += 1;
  const id = `evt_it_${RUN}_${kind}_${eventSeq}`;
  eventIds.push(id);
  return id;
};

// ── App under test ──

const app = new Hono();
app.onError(errorHandler);
app.route("/api/webhooks", webhookRoutes);

// ── Helpers ──

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Sign `event` with the pinned secret the way Stripe does, and deliver it. */
const deliver = async (event: Record<string, unknown>): Promise<Response> => {
  const payload = JSON.stringify(event);
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  return app.request("/api/webhooks/stripe", {
    method: "POST",
    headers: { "Content-Type": "application/json", "stripe-signature": signature },
    body: payload,
  });
};

const liveActive = (unitAmountCents: number) => ({
  status: "active" as const,
  currentPeriodEnd: new Date(nowSeconds() * 1000 + 30 * 24 * 60 * 60 * 1000),
  unitAmountCents,
  currency: "usd",
});

const founderSession = (userId: string, overrides: Record<string, unknown> = {}) => ({
  id: `cs_it_${randomUUID()}`,
  object: "checkout.session",
  mode: "payment",
  payment_status: "paid",
  currency: "usd",
  amount_total: 1500,
  customer: `cus_it_${randomUUID().slice(0, 8)}`,
  subscription: null,
  payment_intent: `pi_it_${randomUUID().slice(0, 8)}`,
  metadata: { checkoutKind: "founder", userId, cadence: "one_time", amountCents: "1500" },
  created: nowSeconds(),
  ...overrides,
});

const monthlySession = (userId: string, overrides: Record<string, unknown> = {}) =>
  founderSession(userId, {
    mode: "subscription",
    subscription: `sub_it_${randomUUID().slice(0, 8)}`,
    metadata: { checkoutKind: "founder", userId, cadence: "monthly", amountCents: "1500" },
    ...overrides,
  });

const checkoutEvent = (session: Record<string, unknown>, type: "checkout.session.completed" | "checkout.session.async_payment_succeeded" = "checkout.session.completed") => ({
  id: nextEventId(type === "checkout.session.completed" ? "completed" : "async"),
  type,
  data: { object: session },
});

const invoiceEvent = (type: "invoice.paid" | "invoice.payment_failed", overrides: Record<string, unknown> = {}) => ({
  id: nextEventId(type.replace(".", "_")),
  type,
  data: {
    object: {
      id: `in_it_${randomUUID().slice(0, 8)}`,
      billing_reason: "subscription_cycle",
      amount_paid: 1500,
      currency: "usd",
      parent: { subscription_details: { subscription: null } },
      lines: { data: [{ period: { end: nowSeconds() + 30 * 24 * 60 * 60 } }] },
      ...overrides,
    },
  },
});

const subscriptionEvent = (type: "customer.subscription.updated" | "customer.subscription.deleted", overrides: Record<string, unknown> = {}) => ({
  id: nextEventId(type.split(".").at(-1)!),
  type,
  data: {
    object: {
      id: null,
      status: "active",
      items: { data: [{ current_period_end: nowSeconds() + 30 * 24 * 60 * 60 }] },
      cancel_at_period_end: false,
      ...overrides,
    },
  },
});

const subscriptionsOf = (userId: string) =>
  db.select().from(userSubscriptions).where(eq(userSubscriptions.userId, userId));
const contributionsOf = (userId: string) =>
  db.select().from(founderContributions).where(eq(founderContributions.userId, userId));
const supporterOf = (userId: string) =>
  db.select().from(founderSupporters).where(eq(founderSupporters.userId, userId));
const paymentEventExists = async (eventId: string): Promise<boolean> =>
  (await db.select({ id: paymentEvents.id }).from(paymentEvents).where(eq(paymentEvents.id, eventId))).length > 0;

beforeAll(async () => {
  const now = new Date();
  await db.delete(users).where(inArray(users.id, ALL_USERS));
  await db.insert(users).values(
    ALL_USERS.map((id) => ({
      id,
      name: `Founder webhook ${id}`,
      email: `founder-webhook-${id}@example.test`,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db.insert(subscriptionPlans).values([
    {
      id: FIXED_PLAN_ID,
      name: "Integration Fixed Plan",
      type: "platform",
      creatorId: null,
      stripePriceId: `price_it_fixed_${RUN}`,
      price: 999,
      interval: "month",
      active: true,
    },
    {
      id: PLATFORM_PLAN_ID,
      name: "Integration Platform Plan",
      type: "platform",
      creatorId: null,
      stripePriceId: `price_it_platform_${RUN}`,
      price: 999,
      interval: "month",
      active: true,
    },
  ]);
});

beforeEach(() => {
  mockRecordFounderCheckoutCompleted.mockImplementation(actualRecordFounderCheckoutCompleted);
  mockRetrieveSubscription.mockResolvedValue({ ok: true, value: liveActive(1500) });
});

afterAll(async () => {
  await db.delete(paymentEvents).where(inArray(paymentEvents.id, eventIds));
  await db.delete(userSubscriptions).where(inArray(userSubscriptions.userId, ALL_USERS));
  await db.delete(founderContributions).where(inArray(founderContributions.userId, ALL_USERS));
  await db.delete(founderSupporters).where(inArray(founderSupporters.userId, ALL_USERS));
  await db.delete(users).where(inArray(users.id, ALL_USERS));
  await db.delete(subscriptionPlans).where(inArray(subscriptionPlans.id, [FIXED_PLAN_ID, PLATFORM_PLAN_ID]));
  vi.restoreAllMocks();
});

// ── Tests ──

describe("signature and fixed-plan regression", () => {
  it("refuses an unsigned delivery before touching the database", async () => {
    const res = await app.request("/api/webhooks/stripe", {
      method: "POST",
      headers: { "Content-Type": "application/json", "stripe-signature": "t=1,v1=deadbeef" },
      body: JSON.stringify({ id: nextEventId("bad_sig"), type: "checkout.session.completed", data: { object: {} } }),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "WEBHOOK_SIGNATURE_ERROR" } });
  });

  it("records a fixed-plan checkout once and acknowledges the replay without a second row", async () => {
    const event = {
      id: nextEventId("fixed"),
      type: "checkout.session.completed",
      data: {
        object: {
          id: `cs_it_${randomUUID().slice(0, 8)}`,
          customer: `cus_it_${randomUUID().slice(0, 8)}`,
          subscription: `sub_it_fixed_${RUN}`,
          payment_status: "paid",
          metadata: { userId: USER_IDS.fixed, planId: FIXED_PLAN_ID },
        },
      },
    };

    const first = await deliver(event);
    expect(first.status).toBe(200);
    const subs = await subscriptionsOf(USER_IDS.fixed);
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ planId: FIXED_PLAN_ID, stripeSubscriptionId: `sub_it_fixed_${RUN}`, status: "active" });

    const replay = await deliver(event);
    expect(replay.status).toBe(200);
    expect(await subscriptionsOf(USER_IDS.fixed)).toHaveLength(1);
  });

  it("acknowledges an unpaid fixed-plan checkout without activating a subscription", async () => {
    const event = {
      id: nextEventId("fixed_unpaid"),
      type: "checkout.session.completed",
      data: {
        object: {
          id: `cs_it_${randomUUID().slice(0, 8)}`,
          customer: `cus_it_${randomUUID().slice(0, 8)}`,
          subscription: `sub_it_fixed_unpaid_${RUN}`,
          payment_status: "unpaid",
          metadata: { userId: USER_IDS.unpaidFixed, planId: FIXED_PLAN_ID },
        },
      },
    };

    const res = await deliver(event);

    expect(res.status).toBe(200);
    expect(await subscriptionsOf(USER_IDS.unpaidFixed)).toEqual([]);
    expect(await paymentEventExists(event.id)).toBe(true);
  });
});

describe("atomic transaction", () => {
  it("rolls back the dedupe row when a handler fails, so the retry reprocesses the event", async () => {
    const session = monthlySession(USER_IDS.rollback);
    const event = checkoutEvent(session);
    mockRecordFounderCheckoutCompleted.mockImplementationOnce(async () => {
      throw new Error("handler crashed");
    });

    const failed = await deliver(event);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toStrictEqual({ error: { code: "INTERNAL_ERROR", message: "Webhook processing failed" } });
    expect(await paymentEventExists(event.id as string)).toBe(false);
    expect(await contributionsOf(USER_IDS.rollback)).toEqual([]);
    expect(await supporterOf(USER_IDS.rollback)).toEqual([]);
    expect(await subscriptionsOf(USER_IDS.rollback)).toEqual([]);

    const retry = await deliver(event);
    expect(retry.status).toBe(200);
    expect(await paymentEventExists(event.id as string)).toBe(true);
    expect(await contributionsOf(USER_IDS.rollback)).toHaveLength(1);
    expect(await subscriptionsOf(USER_IDS.rollback)).toHaveLength(1);
  });

  it("fails with the handler's typed error and writes nothing when the live subscription is missing", async () => {
    const session = monthlySession(USER_IDS.rollback, { subscription: null });
    const event = checkoutEvent(session);

    const res = await deliver(event);

    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ error: { code: "STRIPE_ERROR" } });
    expect(await paymentEventExists(event.id as string)).toBe(false);
  });
});

describe("monthly Founder checkout", () => {
  it("records the contribution, the supporter and the subscription from the live Stripe state, once across completed and async events", async () => {
    const periodEnd = new Date(nowSeconds() * 1000 + 30 * 24 * 60 * 60 * 1000);
    // A legitimate Founder payment is dispatched to the Founder handler alone: the fixed-plan
    // handler, which would log a missing-metadata error for a session without planId, never runs.
    const error = vi.spyOn(rootLogger, "error").mockImplementation(() => undefined);
    mockRetrieveSubscription.mockResolvedValue({
      ok: true,
      value: { status: "active", currentPeriodEnd: periodEnd, unitAmountCents: 1500, currency: "usd" },
    });
    const session = monthlySession(USER_IDS.monthly, {
      metadata: {
        checkoutKind: "founder",
        userId: USER_IDS.monthly,
        cadence: "monthly",
        amountCents: "1500",
        preferenceOption: "first_party_content",
      },
    });

    const completed = await deliver(checkoutEvent(session));
    expect(completed.status).toBe(200);
    expect(mockRetrieveSubscription).toHaveBeenCalledWith(session.subscription);

    const [contribution] = await contributionsOf(USER_IDS.monthly);
    expect(contribution).toMatchObject({
      stripeCheckoutSessionId: session.id,
      stripeSubscriptionId: session.subscription,
      cadence: "monthly",
      amountCents: 1500,
      status: "active",
    });
    const [supporter] = await supporterOf(USER_IDS.monthly);
    expect(supporter).toMatchObject({ stripeCustomerId: session.customer, preferenceOption: "first_party_content" });
    expect(supporter!.preferenceUpdatedAt?.getTime()).toBe(session.created * 1000);
    const [subscription] = await subscriptionsOf(USER_IDS.monthly);
    expect(subscription).toMatchObject({
      planId: "plan_founder_monthly",
      customPriceCents: 1500,
      status: "active",
      stripeSubscriptionId: session.subscription,
      stripeCustomerId: session.customer,
    });
    expect(subscription!.currentPeriodEnd?.getTime()).toBe(periodEnd.getTime());

    // The paired async event is a different event id for the same session: nothing doubles.
    const async = await deliver(checkoutEvent(session, "checkout.session.async_payment_succeeded"));
    expect(async.status).toBe(200);
    expect(await contributionsOf(USER_IDS.monthly)).toHaveLength(1);
    expect(await subscriptionsOf(USER_IDS.monthly)).toHaveLength(1);
    expect(await supporterOf(USER_IDS.monthly)).toHaveLength(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("fails with 502 and writes nothing, not even the dedupe row, when the live subscription cannot be read", async () => {
    mockRetrieveSubscription.mockResolvedValue({
      ok: false,
      error: new AppError("STRIPE_API_ERROR", "Payment service error", 502),
    });
    const session = monthlySession(USER_IDS.late);
    const event = checkoutEvent(session);

    const res = await deliver(event);

    expect(res.status).toBe(502);
    expect(await paymentEventExists(event.id as string)).toBe(false);
    expect(await contributionsOf(USER_IDS.late)).toEqual([]);
    expect(await supporterOf(USER_IDS.late)).toEqual([]);

    // Stripe's retry now finds the subscription canceled: the row says canceled, never active.
    mockRetrieveSubscription.mockResolvedValue({
      ok: true,
      value: { status: "canceled", currentPeriodEnd: null, unitAmountCents: 1500, currency: "usd" },
    });
    const retry = await deliver(event);
    expect(retry.status).toBe(200);
    expect(await paymentEventExists(event.id as string)).toBe(true);
    const [contribution] = await contributionsOf(USER_IDS.late);
    expect(contribution!.status).toBe("canceled");
    const [subscription] = await subscriptionsOf(USER_IDS.late);
    expect(subscription!.status).toBe("canceled");
  });

  it("logs a duplicate platform subscription but still records the paid subscription", async () => {
    const existingSubscriptionId = `sub_it_existing_${RUN}`;
    await db.insert(userSubscriptions).values({
      id: `sub_${randomUUID()}`,
      userId: USER_IDS.duplicate,
      planId: PLATFORM_PLAN_ID,
      stripeSubscriptionId: existingSubscriptionId,
      stripeCustomerId: `cus_it_${randomUUID().slice(0, 8)}`,
      status: "active",
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    });
    const warn = vi.spyOn(rootLogger, "warn").mockImplementation(() => undefined);
    const session = monthlySession(USER_IDS.duplicate);

    const res = await deliver(checkoutEvent(session));

    expect(res.status).toBe(200);
    const subs = await subscriptionsOf(USER_IDS.duplicate);
    expect(subs.map((sub) => sub.stripeSubscriptionId).sort()).toEqual([existingSubscriptionId, session.subscription].sort());
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "duplicate_platform_subscription_detected",
        userId: USER_IDS.duplicate,
        newStripeSubscriptionId: session.subscription,
      }),
      expect.any(String),
    );
  });
});

describe("renewals and status sync", () => {
  const subscriptionId = `sub_it_renewal_${RUN}`;

  // Seeded once: a fresh checkout per test would add a redundant ledger row for the same subscription.
  beforeAll(async () => {
    mockRecordFounderCheckoutCompleted.mockImplementation(actualRecordFounderCheckoutCompleted);
    mockRetrieveSubscription.mockResolvedValue({ ok: true, value: liveActive(1500) });
    const session = monthlySession(USER_IDS.renewal, { subscription: subscriptionId });
    expect((await deliver(checkoutEvent(session))).status).toBe(200);
  });

  it("records month-2+ renewals keyed by invoice and never counts the first invoice", async () => {
    const parent = { subscription_details: { subscription: subscriptionId } };

    expect((await deliver(invoiceEvent("invoice.paid", { parent, billing_reason: "subscription_create" }))).status).toBe(200);
    expect((await deliver(invoiceEvent("invoice.paid", { parent, billing_reason: "subscription_update" }))).status).toBe(200);
    expect(await contributionsOf(USER_IDS.renewal)).toHaveLength(1);

    const renewal = invoiceEvent("invoice.paid", { parent, amount_paid: 1600 });
    expect((await deliver(renewal)).status).toBe(200);
    const rows = await contributionsOf(USER_IDS.renewal);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.stripeInvoiceId).filter((id): id is string => id !== null)).toEqual([
      (renewal.data.object as { id: string }).id,
    ]);
    expect(rows.find((row) => row.stripeInvoiceId !== null)).toMatchObject({ cadence: "monthly", amountCents: 1600, status: "completed" });

    // A redelivered renewal invoice is acknowledged and does not count the month twice.
    expect((await deliver(renewal)).status).toBe(200);
    expect(await contributionsOf(USER_IDS.renewal)).toHaveLength(2);
  });

  it("marks the subscription and the initial contribution canceled on deletion, keeping founder_since", async () => {
    const [before] = await supporterOf(USER_IDS.renewal);
    const since = before!.founderSince;

    expect((await deliver(invoiceEvent("invoice.paid", { parent: { subscription_details: { subscription: subscriptionId } } }))).status).toBe(200);
    expect((await deliver(subscriptionEvent("customer.subscription.deleted", { id: subscriptionId }))).status).toBe(200);

    const [subscription] = await subscriptionsOf(USER_IDS.renewal);
    expect(subscription!.status).toBe("canceled");
    const contributions = await contributionsOf(USER_IDS.renewal);
    expect(contributions.find((row) => row.stripeCheckoutSessionId !== null)!.status).toBe("canceled");
    // Renewal rows are settled payments and stay completed.
    expect(contributions.find((row) => row.stripeInvoiceId !== null)!.status).toBe("completed");
    const [after] = await supporterOf(USER_IDS.renewal);
    expect(after!.founderSince.getTime()).toBe(since.getTime());
  });

  it("tracks a failed payment and a later recovery", async () => {
    const sub = `sub_it_failed_${RUN}`;
    expect((await deliver(checkoutEvent(monthlySession(USER_IDS.failed, { subscription: sub })))).status).toBe(200);

    expect((await deliver(invoiceEvent("invoice.payment_failed", { parent: { subscription_details: { subscription: sub } } }))).status).toBe(200);
    expect((await subscriptionsOf(USER_IDS.failed))[0]!.status).toBe("past_due");
    expect((await contributionsOf(USER_IDS.failed))[0]!.status).toBe("past_due");

    expect((await deliver(subscriptionEvent("customer.subscription.updated", { id: sub, status: "trialing" }))).status).toBe(200);
    expect((await subscriptionsOf(USER_IDS.failed))[0]!.status).toBe("active");
    expect((await contributionsOf(USER_IDS.failed))[0]!.status).toBe("active");
  });
});

describe("one-time Founder checkout", () => {
  it("records the contribution and the supporter with no subscription row, and reuses the stored customer", async () => {
    const error = vi.spyOn(rootLogger, "error").mockImplementation(() => undefined);
    const session = founderSession(USER_IDS.oneTime);
    expect((await deliver(checkoutEvent(session))).status).toBe(200);
    expect(mockRetrieveSubscription).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();

    const [contribution] = await contributionsOf(USER_IDS.oneTime);
    expect(contribution).toMatchObject({ stripeCheckoutSessionId: session.id, cadence: "one_time", amountCents: 1500, status: "completed" });
    const [supporter] = await supporterOf(USER_IDS.oneTime);
    expect(supporter!.stripeCustomerId).toBe(session.customer);
    expect(await subscriptionsOf(USER_IDS.oneTime)).toEqual([]);

    const stripeResult = getStripe();
    if (!stripeResult.ok) throw new Error("Stripe must be configured for this test");
    const search = vi.spyOn(stripeResult.value.customers, "search").mockResolvedValue({ data: [] } as never);
    const create = vi.spyOn(stripeResult.value.customers, "create").mockResolvedValue({ id: "cus_should_not_be_used" } as never);

    const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, USER_IDS.oneTime));
    const customer = await getOrCreateCustomer(USER_IDS.oneTime, user!.email);

    expect(customer).toEqual({ ok: true, value: session.customer });
    expect(search).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("acknowledges an unpaid or non-USD session without granting Founder status", async () => {
    const unpaid = checkoutEvent(founderSession(USER_IDS.refused, { payment_status: "unpaid" }));
    expect((await deliver(unpaid)).status).toBe(200);
    const foreign = checkoutEvent(founderSession(USER_IDS.refused, { currency: "eur" }));
    expect((await deliver(foreign)).status).toBe(200);

    expect(await paymentEventExists(unpaid.id as string)).toBe(true);
    expect(await paymentEventExists(foreign.id as string)).toBe(true);
    expect(await contributionsOf(USER_IDS.refused)).toEqual([]);
    expect(await supporterOf(USER_IDS.refused)).toEqual([]);
    expect(await subscriptionsOf(USER_IDS.refused)).toEqual([]);
  });
});

describe("checkout preference ordering", () => {
  const withPreference = (createdSeconds: number, option: string, extra: Record<string, unknown> = {}) =>
    founderSession(USER_IDS.race, {
      created: createdSeconds,
      metadata: { checkoutKind: "founder", userId: USER_IDS.race, cadence: "one_time", amountCents: "1500", preferenceOption: option },
      ...extra,
    });

  it("a newer checkout overwrites an older checkout's preference", async () => {
    const earlier = nowSeconds() - 600;
    expect((await deliver(checkoutEvent(withPreference(earlier, "first_party_content")))).status).toBe(200);
    expect((await supporterOf(USER_IDS.race))[0]).toMatchObject({ preferenceOption: "first_party_content" });

    const later = nowSeconds() - 300;
    expect((await deliver(checkoutEvent(withPreference(later, "artists_repertoire")))).status).toBe(200);
    const [supporter] = await supporterOf(USER_IDS.race);
    expect(supporter!.preferenceOption).toBe("artists_repertoire");
    expect(supporter!.preferenceUpdatedAt!.getTime()).toBe(later * 1000);
  });

  it("a stale checkout never overwrites a newer Settings edit, but a later checkout does", async () => {
    const edited = await updateMyFounderPreference(USER_IDS.race, { option: "other", otherText: "Set in Settings" });
    expect(edited.ok).toBe(true);

    // Created before the edit, delivered after it: the Settings edit wins.
    expect((await deliver(checkoutEvent(withPreference(nowSeconds() - 120, "events_live_shows")))).status).toBe(200);
    let [supporter] = await supporterOf(USER_IDS.race);
    expect(supporter).toMatchObject({ preferenceOption: "other", preferenceOther: "Set in Settings" });
    const editedAt = supporter!.preferenceUpdatedAt;

    // Created after the edit: the checkout wins, as a later expression of the user's intent.
    const afterEdit = nowSeconds() + 60;
    expect((await deliver(checkoutEvent(withPreference(afterEdit, "events_live_shows")))).status).toBe(200);
    [supporter] = await supporterOf(USER_IDS.race);
    expect(supporter).toMatchObject({ preferenceOption: "events_live_shows", preferenceOther: null });
    expect(supporter!.preferenceUpdatedAt!.getTime()).toBeGreaterThan(editedAt!.getTime());
  });

  it("a checkout without a preference leaves the stored one alone", async () => {
    const [before] = await supporterOf(USER_IDS.race);
    expect((await deliver(checkoutEvent(founderSession(USER_IDS.race)))).status).toBe(200);
    const [after] = await supporterOf(USER_IDS.race);
    expect(after!.preferenceOption).toBe(before!.preferenceOption);
    expect(after!.preferenceUpdatedAt!.getTime()).toBe(before!.preferenceUpdatedAt!.getTime());
    expect(after!.founderSince.getTime()).toBe(before!.founderSince.getTime());
  });
});
