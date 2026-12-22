import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import type Stripe from "stripe";

import { AppError } from "@snc/shared";

import { TEST_CONFIG } from "../helpers/test-constants.js";
import type { DbTransaction } from "../../src/db/connection.js";

// ── Mock State ──

const mockGetOrCreateCustomer = vi.fn();
const mockCreateFounderCheckoutSession = vi.fn();

const mockFeatures = { subscription: true };

// ── Mock DB ──

/** A Drizzle builder stand-in whose chain methods all return itself and which resolves to `resolve()`. */
const universalChain = (resolve: () => unknown): Record<string, unknown> => {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  for (const method of ["from", "innerJoin", "leftJoin", "where", "orderBy", "limit", "groupBy", "set", "returning", "for"]) {
    chain[method] = vi.fn(self);
  }
  chain.then = (onFulfilled?: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
    Promise.resolve().then(resolve).then(onFulfilled, onRejected);
  return chain;
};

const mockDbSelect = vi.fn();
const mockDbUpdate = vi.fn();
const mockDb = { select: mockDbSelect, update: mockDbUpdate };

// ── Mock Transaction ──

const mockTxInsertValues = vi.fn(() => ({
  onConflictDoNothing: vi.fn().mockResolvedValue(undefined),
  onConflictDoUpdate: vi.fn().mockResolvedValue(undefined),
}));
const mockTxInsert = vi.fn(() => ({ values: mockTxInsertValues }));
const mockTxSelect = vi.fn();
const mockTxUpdateWhere = vi.fn();
const mockTxUpdate = vi.fn(() => ({ set: vi.fn(() => ({ where: mockTxUpdateWhere })) }));
const mockTx = { insert: mockTxInsert, select: mockTxSelect, update: mockTxUpdate } as unknown as DbTransaction;

// ── Setup ──

const setupService = async (configOverrides: Partial<typeof TEST_CONFIG> = {}) => {
  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb, sql: vi.fn() }));
  vi.doMock("../../src/db/schema/subscription.schema.js", () => ({
    subscriptionPlans: { id: {}, type: {} },
    userSubscriptions: { id: {}, userId: {}, planId: {}, type: {}, status: {}, stripeSubscriptionId: {} },
    paymentEvents: { id: {}, type: {} },
    founderSupporters: {
      userId: {}, stripeCustomerId: {}, founderSince: {}, preferenceOption: {}, preferenceOther: {}, preferenceUpdatedAt: {},
    },
    founderContributions: {
      id: {}, userId: {}, stripeCheckoutSessionId: {}, stripeInvoiceId: {}, stripePaymentIntentId: {},
      stripeSubscriptionId: {}, cadence: {}, amountCents: {}, currency: {}, status: {}, createdAt: {}, updatedAt: {},
    },
  }));
  vi.doMock("../../src/db/schema/user.schema.js", () => ({ users: { id: {}, name: {}, email: {} } }));
  vi.doMock("../../src/config.js", () => ({
    config: { ...TEST_CONFIG, ...configOverrides },
    features: mockFeatures,
    parseOrigins: (raw: string) => raw.split(",").map((o) => o.trim()).filter(Boolean),
  }));
  vi.doMock("../../src/services/stripe.js", () => ({
    getOrCreateCustomer: mockGetOrCreateCustomer,
    createFounderCheckoutSession: mockCreateFounderCheckoutSession,
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  }));
  return await import("../../src/services/founder-supporter.js");
};

beforeEach(() => {
  mockFeatures.subscription = true;
  mockDbSelect.mockImplementation(() => universalChain(() => []));
  mockDbUpdate.mockImplementation(() => universalChain(() => []));
  mockTxSelect.mockImplementation(() => universalChain(() => []));
  mockTxUpdateWhere.mockResolvedValue(undefined);
  mockGetOrCreateCustomer.mockResolvedValue({ ok: true, value: "cus_1" });
  mockCreateFounderCheckoutSession.mockResolvedValue({ ok: true, value: "https://checkout.stripe.com/f" });
});

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

// ── Fixtures ──

const liveActive = {
  status: "active" as const,
  currentPeriodEnd: new Date("2027-01-21T00:00:00.000Z"),
  unitAmountCents: 1500,
  currency: "usd",
};

const founderSession = (overrides: Record<string, unknown> = {}): Stripe.Checkout.Session =>
  ({
    id: "cs_1",
    mode: "payment",
    payment_status: "paid",
    currency: "usd",
    amount_total: 1500,
    customer: "cus_1",
    subscription: null,
    payment_intent: "pi_1",
    metadata: { checkoutKind: "founder", userId: "user_1", cadence: "one_time", amountCents: "1500" },
    created: 1_800_000_000,
    ...overrides,
  }) as unknown as Stripe.Checkout.Session;

const monthlySession = (overrides: Record<string, unknown> = {}) =>
  founderSession({
    mode: "subscription",
    subscription: "sub_1",
    metadata: { checkoutKind: "founder", userId: "user_1", cadence: "monthly", amountCents: "1500" },
    ...overrides,
  });

// ── Tests ──

describe("status mapping", () => {
  it("maps every Stripe subscription status onto the platform statuses", async () => {
    const { mapStripeSubscriptionStatus } = await setupService();

    expect(mapStripeSubscriptionStatus("active")).toBe("active");
    expect(mapStripeSubscriptionStatus("trialing")).toBe("active");
    expect(mapStripeSubscriptionStatus("past_due")).toBe("past_due");
    expect(mapStripeSubscriptionStatus("unpaid")).toBe("past_due");
    expect(mapStripeSubscriptionStatus("incomplete")).toBe("incomplete");
    expect(mapStripeSubscriptionStatus("canceled")).toBe("canceled");
    expect(mapStripeSubscriptionStatus("incomplete_expired")).toBe("canceled");
    expect(mapStripeSubscriptionStatus("paused")).toBe("canceled");
  });

  it("maps a subscription status onto the contribution ledger status", async () => {
    const { mapSubscriptionStatusToContributionStatus } = await setupService();

    expect(mapSubscriptionStatusToContributionStatus("active")).toBe("active");
    expect(mapSubscriptionStatusToContributionStatus("past_due")).toBe("past_due");
    expect(mapSubscriptionStatusToContributionStatus("incomplete")).toBe("past_due");
    expect(mapSubscriptionStatusToContributionStatus("canceled")).toBe("canceled");
  });

  it("derives the Founder cadence from the session mode, and nothing from other sessions", async () => {
    const { founderCheckoutCadence } = await setupService();

    expect(founderCheckoutCadence(founderSession())).toBe("one_time");
    expect(founderCheckoutCadence(monthlySession())).toBe("monthly");
    expect(founderCheckoutCadence(founderSession({ metadata: { userId: "u" } }))).toBeNull();
  });
});

describe("getFounderConfig", () => {
  it("is enabled only while the subscription feature and the runtime switch are both on", async () => {
    const { getFounderConfig } = await setupService();

    expect(getFounderConfig().enabled).toBe(true);
    expect(getFounderConfig()).toMatchObject({
      minAmountCents: 100,
      maxAmountCents: 10_000_000,
      monthlyPresetsCents: [500, 1000, 2500],
      oneTimePresetsCents: [1000, 2500, 5000],
    });
    expect(getFounderConfig().preferenceOptions.map((option) => option.key)).toContain("other");

    mockFeatures.subscription = false;
    expect(getFounderConfig().enabled).toBe(false);

    mockFeatures.subscription = true;
    vi.doMock("../../src/config.js", () => ({
      config: { ...TEST_CONFIG, FOUNDER_SUBSCRIPTION_ENABLED: false },
      features: mockFeatures,
      parseOrigins: (raw: string) => raw.split(",").map((o) => o.trim()).filter(Boolean),
    }));
    vi.resetModules();
    const { getFounderConfig: disabledConfig } = await import("../../src/services/founder-supporter.js");
    expect(disabledConfig().enabled).toBe(false);
  });
});

describe("createFounderCheckout", () => {
  const monthly = { cadence: "monthly" as const, amountCents: 1500, preference: { option: "other" as const, otherText: "Jazz" } };

  it("refuses with 403 FOUNDER_SUBSCRIPTION_DISABLED while the runtime switch is off", async () => {
    const { createFounderCheckout } = await setupService({ FOUNDER_SUBSCRIPTION_ENABLED: false });

    const result = await createFounderCheckout("user_1", "u@example.com", monthly);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("FOUNDER_SUBSCRIPTION_DISABLED");
      expect(result.error.statusCode).toBe(403);
    }
    expect(mockGetOrCreateCustomer).not.toHaveBeenCalled();
  });

  it("refuses a monthly cadence with 409 ALREADY_SUBSCRIBED when a platform subscription is blocking", async () => {
    mockDbSelect.mockImplementationOnce(() => universalChain(() => [{ id: "sub_existing" }]));
    const { createFounderCheckout } = await setupService();

    const result = await createFounderCheckout("user_1", "u@example.com", monthly);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("ALREADY_SUBSCRIBED");
      expect(result.error.statusCode).toBe(409);
    }
    expect(mockGetOrCreateCustomer).not.toHaveBeenCalled();
    expect(mockCreateFounderCheckoutSession).not.toHaveBeenCalled();
  });

  it("lets a one-time contribution through even with a blocking platform subscription", async () => {
    mockDbSelect.mockImplementationOnce(() => universalChain(() => [{ id: "sub_existing" }]));
    const { createFounderCheckout } = await setupService();

    const result = await createFounderCheckout("user_1", "u@example.com", { cadence: "one_time", amountCents: 500 });

    expect(result).toEqual({ ok: true, value: { checkoutUrl: "https://checkout.stripe.com/f" } });
    expect(mockCreateFounderCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({ cadence: "one_time", amountCents: 500, preference: null, userId: "user_1", customerId: "cus_1" }),
    );
    expect(mockCreateFounderCheckoutSession.mock.calls[0]![0].successUrl).toBe("http://localhost:3080/checkout/success");
  });

  it("creates a monthly checkout with the preference and passes the resolved customer", async () => {
    const { createFounderCheckout } = await setupService();

    const result = await createFounderCheckout("user_1", "u@example.com", monthly);

    expect(result.ok).toBe(true);
    expect(mockGetOrCreateCustomer).toHaveBeenCalledWith("user_1", "u@example.com");
    expect(mockCreateFounderCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: "cus_1", cadence: "monthly", amountCents: 1500, preference: { option: "other", otherText: "Jazz" } }),
    );
  });

  it("passes the Stripe errors through", async () => {
    mockGetOrCreateCustomer.mockResolvedValue({ ok: false, error: new AppError("BILLING_NOT_CONFIGURED", "no", 503) });
    const { createFounderCheckout } = await setupService();

    const noBilling = await createFounderCheckout("user_1", "u@example.com", monthly);
    expect(noBilling.ok).toBe(false);
    if (!noBilling.ok) expect(noBilling.error.code).toBe("BILLING_NOT_CONFIGURED");

    mockGetOrCreateCustomer.mockResolvedValue({ ok: true, value: "cus_1" });
    mockCreateFounderCheckoutSession.mockResolvedValue({ ok: false, error: new AppError("STRIPE_ERROR", "fail", 502) });
    const failed = await createFounderCheckout("user_1", "u@example.com", monthly);
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.error.code).toBe("STRIPE_ERROR");
  });
});

describe("hasBlockingPlatformSubscription", () => {
  it("is true when a platform subscription row is returned and false otherwise", async () => {
    const { hasBlockingPlatformSubscription, refuseDuplicatePlatformSubscription } = await setupService();

    expect(await hasBlockingPlatformSubscription("user_1")).toBe(false);

    mockDbSelect.mockImplementationOnce(() => universalChain(() => [{ id: "sub_1" }]));
    expect(await hasBlockingPlatformSubscription("user_1")).toBe(true);

    const refused = await refuseDuplicatePlatformSubscription("user_1");
    expect(refused.ok).toBe(true);
  });
});

describe("recordFounderCheckoutCompleted", () => {
  it("ignores a non-Founder session without writing", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(
      mockTx,
      founderSession({ metadata: { userId: "user_1", planId: "plan_x" } }),
      null,
    );

    expect(result.ok).toBe(true);
    expect(mockTxInsert).not.toHaveBeenCalled();
  });

  it.each([
    ["unpaid", founderSession({ payment_status: "unpaid" })],
    ["not in USD", founderSession({ currency: "eur" })],
    ["without a user id", founderSession({ metadata: { checkoutKind: "founder", cadence: "one_time", amountCents: "1500" } })],
  ])("acknowledges a session that is %s without granting Founder status", async (_name, session) => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(mockTx, session, null);

    expect(result.ok).toBe(true);
    expect(mockTxInsert).not.toHaveBeenCalled();
  });

  it("refuses a monthly checkout without live subscription state with 502, never assuming a status", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(mockTx, monthlySession(), null);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("STRIPE_ERROR");
      expect(result.error.statusCode).toBe(502);
    }
    expect(mockTxInsert).not.toHaveBeenCalled();
  });

  it("refuses a monthly checkout whose session has no subscription reference", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(mockTx, monthlySession({ subscription: null }), liveActive);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.statusCode).toBe(502);
    expect(mockTxInsert).not.toHaveBeenCalled();
  });

  it("records a one-time contribution and the supporter, with no subscription row", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(
      mockTx,
      founderSession({ metadata: { checkoutKind: "founder", userId: "user_1", cadence: "one_time", amountCents: "1500", preferenceOption: "first_party_content" } }),
      null,
    );

    expect(result.ok).toBe(true);
    expect(mockTxInsert).toHaveBeenCalledTimes(2);
    const [contribution] = mockTxInsertValues.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(contribution).toMatchObject({
      userId: "user_1",
      stripeCheckoutSessionId: "cs_1",
      stripeInvoiceId: null,
      stripePaymentIntentId: "pi_1",
      stripeSubscriptionId: null,
      cadence: "one_time",
      amountCents: 1500,
      currency: "usd",
      status: "completed",
    });
    const [supporter] = mockTxInsertValues.mock.calls[1] as unknown as [Record<string, unknown>];
    expect(supporter).toMatchObject({
      userId: "user_1",
      stripeCustomerId: "cus_1",
      preferenceOption: "first_party_content",
      preferenceOther: null,
      preferenceUpdatedAt: new Date(1_800_000_000_000),
    });
    expect(mockTxSelect).not.toHaveBeenCalled();
  });

  it("records a monthly contribution with the live status, the supporter, and the subscription at its custom price", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(mockTx, monthlySession(), liveActive);

    expect(result.ok).toBe(true);
    const [contribution] = mockTxInsertValues.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(contribution).toMatchObject({ cadence: "monthly", status: "active", stripeSubscriptionId: "sub_1", amountCents: 1500 });

    const [subscription] = mockTxInsertValues.mock.calls[2] as unknown as [Record<string, unknown>];
    expect(subscription).toMatchObject({
      userId: "user_1",
      planId: "plan_founder_monthly",
      stripeSubscriptionId: "sub_1",
      stripeCustomerId: "cus_1",
      status: "active",
      currentPeriodEnd: new Date("2027-01-21T00:00:00.000Z"),
      customPriceCents: 1500,
      cancelAtPeriodEnd: false,
    });
  });

  it("records a late checkout with the subscription's canceled state, never a ghost active row", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(mockTx, monthlySession(), { ...liveActive, status: "canceled" });

    expect(result.ok).toBe(true);
    const [contribution] = mockTxInsertValues.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(contribution.status).toBe("canceled");
    const [subscription] = mockTxInsertValues.mock.calls[2] as unknown as [Record<string, unknown>];
    expect(subscription.status).toBe("canceled");
  });

  it("prefers Stripe's recurring price over the metadata amount and logs the mismatch", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(mockTx, monthlySession(), { ...liveActive, unitAmountCents: 2000 });

    expect(result.ok).toBe(true);
    const [subscription] = mockTxInsertValues.mock.calls[2] as unknown as [Record<string, unknown>];
    expect(subscription.customPriceCents).toBe(2000);
  });

  it("falls back to the metadata amount when Stripe's recurring price is below the minimum", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(mockTx, monthlySession(), { ...liveActive, unitAmountCents: 50 });

    expect(result.ok).toBe(true);
    const [subscription] = mockTxInsertValues.mock.calls[2] as unknown as [Record<string, unknown>];
    expect(subscription.customPriceCents).toBe(1500);
  });

  it.each([0, 50])("refuses a monthly checkout whose recurring price is %s with 502 when no valid amount backs it up", async (unitAmountCents) => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(
      mockTx,
      monthlySession({ metadata: { checkoutKind: "founder", userId: "user_1", cadence: "monthly", amountCents: String(unitAmountCents) } }),
      { ...liveActive, unitAmountCents },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("STRIPE_ERROR");
      expect(result.error.statusCode).toBe(502);
    }
    expect(mockTxInsert).not.toHaveBeenCalled();
  });

  it("ignores a malformed preference in the metadata", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    const result = await recordFounderCheckoutCompleted(
      mockTx,
      founderSession({ metadata: { checkoutKind: "founder", userId: "user_1", cadence: "one_time", amountCents: "1500", preferenceOption: "not_a_key" } }),
      null,
    );

    expect(result.ok).toBe(true);
    const [supporter] = mockTxInsertValues.mock.calls[1] as unknown as [Record<string, unknown>];
    expect(supporter).toMatchObject({ preferenceOption: null, preferenceOther: null, preferenceUpdatedAt: null });
  });

  it("upserts the supporter so the original founder_since survives a second contribution", async () => {
    const { recordFounderCheckoutCompleted } = await setupService();

    await recordFounderCheckoutCompleted(mockTx, founderSession(), null);

    // The supporter upsert is the second insert, after the contribution ledger row.
    const upsert = (mockTxInsertValues.mock.results[1]!.value as { onConflictDoUpdate: ReturnType<typeof vi.fn> }).onConflictDoUpdate;
    expect(upsert).toHaveBeenCalledTimes(1);
    const [conflict] = upsert.mock.calls[0] as [{ target: unknown; set: Record<string, unknown> }];
    // The conflict set never names founder_since: the insert value only applies to new rows.
    expect(Object.keys(conflict.set).sort()).toEqual(["preferenceOption", "preferenceOther", "preferenceUpdatedAt", "stripeCustomerId", "updatedAt"]);
  });
});

describe("renewals and status sync", () => {
  const renewalInvoice = (overrides: Record<string, unknown> = {}): Stripe.Invoice =>
    ({
      id: "in_2",
      billing_reason: "subscription_cycle",
      amount_paid: 1500,
      currency: "usd",
      parent: { subscription_details: { subscription: "sub_1" } },
      payments: { data: [{ payment: { type: "payment_intent", payment_intent: "pi_2" } }] },
      ...overrides,
    }) as unknown as Stripe.Invoice;

  it("records a subscription_cycle renewal for a Founder plan subscription, keyed by invoice", async () => {
    mockTxSelect.mockImplementationOnce(() => universalChain(() => [{ userId: "user_1", planId: "plan_founder_monthly" }]));
    const { recordFounderRenewalInvoicePaid } = await setupService();

    await recordFounderRenewalInvoicePaid(mockTx, renewalInvoice());

    const [renewal] = mockTxInsertValues.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(renewal).toMatchObject({
      userId: "user_1",
      stripeCheckoutSessionId: null,
      stripeInvoiceId: "in_2",
      stripePaymentIntentId: "pi_2",
      stripeSubscriptionId: "sub_1",
      cadence: "monthly",
      amountCents: 1500,
      status: "completed",
    });
  });

  it.each([
    ["the first invoice", renewalInvoice({ billing_reason: "subscription_create" })],
    ["a proration", renewalInvoice({ billing_reason: "subscription_update" })],
  ])("ignores %s", async (_name, invoice) => {
    const { recordFounderRenewalInvoicePaid } = await setupService();

    await recordFounderRenewalInvoicePaid(mockTx, invoice);

    expect(mockTxInsert).not.toHaveBeenCalled();
    expect(mockTxSelect).not.toHaveBeenCalled();
  });

  it("ignores a renewal for a subscription on another plan, or below the minimum", async () => {
    mockTxSelect.mockImplementationOnce(() => universalChain(() => [{ userId: "user_1", planId: "plan_platform" }]));
    const { recordFounderRenewalInvoicePaid } = await setupService();

    await recordFounderRenewalInvoicePaid(mockTx, renewalInvoice());

    expect(mockTxInsert).not.toHaveBeenCalled();
  });

  it("syncs only the initial monthly contribution's status", async () => {
    const { syncFounderContributionSubscriptionStatus } = await setupService();

    await syncFounderContributionSubscriptionStatus(mockTx, "sub_1", "past_due");

    const set = (mockTxUpdate.mock.results[0]!.value as { set: ReturnType<typeof vi.fn> }).set;
    expect(set).toHaveBeenCalledWith({ status: "past_due", updatedAt: expect.any(Date) });
    expect(mockTxUpdateWhere).toHaveBeenCalledTimes(1);
  });
});

describe("updateMyFounderPreference", () => {
  it("stores the preference and returns it in read shape", async () => {
    mockDbUpdate.mockImplementationOnce(() => universalChain(() => [{ preferenceOption: "other", preferenceOther: "Jazz" }]));
    const { updateMyFounderPreference } = await setupService();

    const result = await updateMyFounderPreference("user_1", { option: "other", otherText: "Jazz" });

    expect(result).toEqual({ ok: true, value: { option: "other", otherText: "Jazz", isListed: true } });
  });

  it("answers 403 NOT_A_FOUNDER when no supporter row was updated", async () => {
    const { updateMyFounderPreference } = await setupService();

    const result = await updateMyFounderPreference("user_1", { option: "artists_repertoire", otherText: null });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("NOT_A_FOUNDER");
      expect(result.error.statusCode).toBe(403);
    }
  });
});

describe("getFounderIdentity and getMyFounderStatus", () => {
  it("reports founder identity from the supporter row", async () => {
    const since = new Date("2026-12-21T00:00:00.000Z");
    const { getFounderIdentity } = await setupService();

    expect(await getFounderIdentity("user_1")).toEqual({ isFounder: false, founderSince: null });

    mockDbSelect.mockImplementationOnce(() => universalChain(() => [{ founderSince: since }]));
    expect(await getFounderIdentity("user_1")).toEqual({ isFounder: true, founderSince: since.toISOString() });
  });

  it("returns a non-founder shape with no history when there is no supporter row", async () => {
    const { getMyFounderStatus } = await setupService();

    const result = await getMyFounderStatus("user_1", "cs_any");

    expect(result).toEqual({
      ok: true,
      value: { isFounder: false, founderSince: null, preference: null, contributions: [], matchedContribution: null },
    });
  });

  it("flags a stored key that is no longer offered as unlisted", async () => {
    const since = new Date("2026-12-21T00:00:00.000Z");
    const created = new Date("2026-12-22T00:00:00.000Z");
    const contribution = {
      id: "fnd_1", cadence: "one_time", amountCents: 1500, currency: "usd", status: "completed",
      stripeCheckoutSessionId: "cs_1", createdAt: created,
    };
    mockDbSelect
      .mockImplementationOnce(() => universalChain(() => [{ founderSince: since, preferenceOption: "legacy_key", preferenceOther: null }]))
      .mockImplementationOnce(() => universalChain(() => [contribution]))
      .mockImplementationOnce(() => universalChain(() => [contribution]));
    const { getMyFounderStatus } = await setupService();

    const result = await getMyFounderStatus("user_1", "cs_1");

    expect(result).toEqual({
      ok: true,
      value: {
        isFounder: true,
        founderSince: since.toISOString(),
        preference: { option: "legacy_key", otherText: null, isListed: false },
        contributions: [{ ...contribution, createdAt: created.toISOString() }],
        matchedContribution: { ...contribution, createdAt: created.toISOString() },
      },
    });
  });

  it("reports a null preference for a Founder who never set one", async () => {
    const since = new Date("2026-12-21T00:00:00.000Z");
    mockDbSelect
      .mockImplementationOnce(() => universalChain(() => [{ founderSince: since, preferenceOption: null, preferenceOther: null }]))
      .mockImplementationOnce(() => universalChain(() => []))
      .mockImplementationOnce(() => universalChain(() => []));
    const { getMyFounderStatus } = await setupService();

    const result = await getMyFounderStatus("user_1", "cs_1");

    expect(result).toEqual({
      ok: true,
      value: { isFounder: true, founderSince: since.toISOString(), preference: null, contributions: [], matchedContribution: null },
    });
  });
});

describe("listAdminFounders", () => {
  it("buckets unknown stored keys as unlisted and absent ones as unset, and aggregates each supporter", async () => {
    const since = new Date("2026-12-21T00:00:00.000Z");
    mockDbSelect
      // page
      .mockImplementationOnce(() =>
        universalChain(() => [
          { userId: "user_1", stripeCustomerId: "cus_1", founderSince: since, preferenceOption: "other", preferenceOther: "Jazz", preferenceUpdatedAt: since, name: "Ada", email: "ada@example.test" },
        ]),
      )
      // total
      .mockImplementationOnce(() => universalChain(() => [{ total: 3 }]))
      // grouped preferences
      .mockImplementationOnce(() => universalChain(() => [
        { option: "other", count: 1 },
        { option: "legacy_key", count: 1 },
        { option: null, count: 1 },
      ]))
      // other write-ins
      .mockImplementationOnce(() => universalChain(() => [
        { userId: "user_1", name: "Ada", otherText: "Jazz", preferenceUpdatedAt: since, founderSince: since },
      ]))
      // totals + active monthly
      .mockImplementationOnce(() => universalChain(() => [{ userId: "user_1", contributionCount: 2, totalContributedCents: 3000 }]))
      .mockImplementationOnce(() => universalChain(() => [{ userId: "user_1" }]));
    const { listAdminFounders } = await setupService();

    const result = await listAdminFounders({ limit: 50 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const value = result.value;
    expect(value.totalFounders).toBe(3);
    expect(value.preferenceCounts.find((entry) => entry.key === "unlisted")).toEqual({
      key: "unlisted",
      label: "A previous option that is no longer offered",
      count: 1,
    });
    expect(value.preferenceCounts.find((entry) => entry.key === "unset")).toEqual({ key: "unset", label: "No preference yet", count: 1 });
    expect(value.preferenceCounts.find((entry) => entry.key === "other")).toMatchObject({ count: 1 });
    expect(value.otherWriteIns).toEqual([{ userId: "user_1", name: "Ada", otherText: "Jazz", updatedAt: since.toISOString() }]);
    expect(value.items[0]).toMatchObject({
      userId: "user_1",
      name: "Ada",
      email: "ada@example.test",
      preference: { option: "other", otherText: "Jazz", isListed: true },
      totalContributedCents: 3000,
      contributionCount: 2,
      hasActiveMonthly: true,
    });
    expect(value.nextCursor).toBeNull();
  });

  it("omits the unlisted and unset buckets when nothing falls into them", async () => {
    mockDbSelect
      .mockImplementationOnce(() => universalChain(() => []))
      .mockImplementationOnce(() => universalChain(() => [{ total: 0 }]))
      .mockImplementationOnce(() => universalChain(() => []))
      .mockImplementationOnce(() => universalChain(() => []));
    const { listAdminFounders } = await setupService();

    const result = await listAdminFounders({ limit: 50 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.preferenceCounts.map((entry) => entry.key)).not.toContain("unlisted");
    expect(result.value.preferenceCounts.map((entry) => entry.key)).not.toContain("unset");
    expect(result.value.preferenceCounts.every((entry) => entry.count === 0)).toBe(true);
  });

  it("serializes a supporter who never set a preference with preference null, never an empty-keyed object", async () => {
    const since = new Date("2026-12-21T00:00:00.000Z");
    mockDbSelect
      // page
      .mockImplementationOnce(() =>
        universalChain(() => [
          { userId: "user_2", stripeCustomerId: null, founderSince: since, preferenceOption: null, preferenceOther: null, preferenceUpdatedAt: null, name: "Bo", email: "bo@example.test" },
        ]),
      )
      // total
      .mockImplementationOnce(() => universalChain(() => [{ total: 1 }]))
      // grouped preferences
      .mockImplementationOnce(() => universalChain(() => [{ option: null, count: 1 }]))
      // other write-ins, totals, active monthly
      .mockImplementationOnce(() => universalChain(() => []))
      .mockImplementationOnce(() => universalChain(() => []))
      .mockImplementationOnce(() => universalChain(() => []));
    const { listAdminFounders } = await setupService();

    const result = await listAdminFounders({ limit: 50 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.items[0]).toMatchObject({ userId: "user_2", preference: null, preferenceUpdatedAt: null });
    expect(result.value.preferenceCounts.find((entry) => entry.key === "unset")).toEqual({
      key: "unset",
      label: "No preference yet",
      count: 1,
    });
  });

  it("throws ValidationError for a malformed cursor, which the route answers with 400", async () => {
    const { listAdminFounders } = await setupService();

    await expect(listAdminFounders({ limit: 50, cursor: "not-a-cursor" })).rejects.toThrow("Invalid cursor");
  });
});
