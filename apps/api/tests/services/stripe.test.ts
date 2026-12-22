import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import Stripe from "stripe";

import { TEST_CONFIG } from "../helpers/test-constants.js";

// ── Mock State ──
// Individual method stubs allow per-test return-value control

const mockCustomersSearch = vi.fn();
const mockCustomersCreate = vi.fn();
const mockCheckoutSessionsCreate = vi.fn();
const mockSubscriptionsUpdate = vi.fn();
const mockSubscriptionsRetrieve = vi.fn();
const mockWebhooksConstructEvent = vi.fn();

const mockStripeInstance = {
  customers: {
    search: mockCustomersSearch,
    create: mockCustomersCreate,
  },
  checkout: {
    sessions: {
      create: mockCheckoutSessionsCreate,
    },
  },
  subscriptions: {
    update: mockSubscriptionsUpdate,
    retrieve: mockSubscriptionsRetrieve,
  },
  webhooks: {
    constructEvent: mockWebhooksConstructEvent,
  },
};

// ── Local customer lookup (db) ──

// Both local lookups are `select → from → where → limit`; the subscription query runs first.
const mockLocalCustomerLimit = vi.fn();
const mockDb = {
  select: vi.fn(() => ({
    from: vi.fn(() => ({ where: vi.fn(() => ({ limit: mockLocalCustomerLimit })) })),
  })),
};

// ── Setup Factory ──

const setupStripeService = async () => {
  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb, sql: vi.fn() }));
  vi.doMock("../../src/db/schema/subscription.schema.js", () => ({
    userSubscriptions: { userId: {}, stripeCustomerId: {} },
    founderSupporters: { userId: {}, stripeCustomerId: {} },
  }));
  vi.doMock("../../src/services/stripe-client.js", () => ({
    getStripe: () => ({ ok: true, value: mockStripeInstance }),
  }));

  vi.doMock("../../src/config.js", () => ({
    config: TEST_CONFIG,
  }));

  return await import("../../src/services/stripe.js");
};

const setupStripeServiceUnconfigured = async () => {
  const { AppError, err } = await import("@snc/shared");

  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb, sql: vi.fn() }));
  vi.doMock("../../src/db/schema/subscription.schema.js", () => ({
    userSubscriptions: { userId: {}, stripeCustomerId: {} },
    founderSupporters: { userId: {}, stripeCustomerId: {} },
  }));
  vi.doMock("../../src/services/stripe-client.js", () => ({
    getStripe: () =>
      err(
        new AppError(
          "BILLING_NOT_CONFIGURED",
          "Stripe integration is not configured",
          503,
        ),
      ),
  }));

  vi.doMock("../../src/config.js", () => ({
    config: { ...TEST_CONFIG, STRIPE_SECRET_KEY: undefined },
  }));

  return await import("../../src/services/stripe.js");
};

// ── Tests ──

describe("stripe service", () => {
  beforeEach(() => {
    // Default: no customer is stored locally, so the Stripe lookup path is exercised.
    mockLocalCustomerLimit.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.resetModules();
  });

  describe("getOrCreateCustomer", () => {
    it("returns the customer already stored on a subscription without calling Stripe", async () => {
      mockLocalCustomerLimit
        .mockResolvedValueOnce([{ stripeCustomerId: "cus_local_sub" }])
        .mockResolvedValueOnce([]);

      const { getOrCreateCustomer } = await setupStripeService();
      const result = await getOrCreateCustomer("user_123", "user@example.com");

      expect(result).toEqual({ ok: true, value: "cus_local_sub" });
      expect(mockCustomersSearch).not.toHaveBeenCalled();
      expect(mockCustomersCreate).not.toHaveBeenCalled();
    });

    it("returns the customer stored on a Founder supporter row, so a repeat payer is not duplicated", async () => {
      mockLocalCustomerLimit
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ stripeCustomerId: "cus_local_founder" }]);

      const { getOrCreateCustomer } = await setupStripeService();
      const result = await getOrCreateCustomer("user_123", "user@example.com");

      expect(result).toEqual({ ok: true, value: "cus_local_founder" });
      expect(mockCustomersSearch).not.toHaveBeenCalled();
      expect(mockCustomersCreate).not.toHaveBeenCalled();
    });

    it("returns existing customer ID when search finds a match", async () => {
      mockCustomersSearch.mockResolvedValue({ data: [{ id: "cus_existing" }] });

      const { getOrCreateCustomer } = await setupStripeService();
      const result = await getOrCreateCustomer("user_123", "user@example.com");

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBe("cus_existing");
      }
      expect(mockCustomersCreate).not.toHaveBeenCalled();
    });

    it("creates new customer when search returns empty", async () => {
      mockCustomersSearch.mockResolvedValue({ data: [] });
      mockCustomersCreate.mockResolvedValue({ id: "cus_new" });

      const { getOrCreateCustomer } = await setupStripeService();
      const result = await getOrCreateCustomer("user_123", "user@example.com");

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBe("cus_new");
      }
      expect(mockCustomersCreate).toHaveBeenCalledWith({
        email: "user@example.com",
        metadata: { sncUserId: "user_123" },
      });
    });

    it("passes correct metadata to customer search", async () => {
      mockCustomersSearch.mockResolvedValue({ data: [{ id: "cus_existing" }] });

      const { getOrCreateCustomer } = await setupStripeService();
      await getOrCreateCustomer("user_abc", "user@example.com");

      expect(mockCustomersSearch).toHaveBeenCalledWith({
        query: `metadata["sncUserId"]:"user_abc"`,
      });
    });

    it("returns err on Stripe API failure", async () => {
      mockCustomersSearch.mockRejectedValue(new Error("Stripe network error"));

      const { getOrCreateCustomer } = await setupStripeService();
      const result = await getOrCreateCustomer("user_123", "user@example.com");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBeInstanceOf(Error);
        expect(result.error.code).toBe("STRIPE_ERROR");
        expect(result.error.statusCode).toBe(502);
        expect(result.error.message).toBe("Payment service error");
      }
    });

    it("returns err when Stripe is not configured", async () => {
      const { getOrCreateCustomer } = await setupStripeServiceUnconfigured();
      const result = await getOrCreateCustomer("user_123", "user@example.com");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("BILLING_NOT_CONFIGURED");
        expect(result.error.statusCode).toBe(503);
      }
    });
  });

  describe("createCheckoutSession", () => {
    const params = {
      customerId: "cus_123",
      planStripePriceId: "price_abc",
      userId: "user_123",
      planId: "plan_xyz",
      successUrl: "https://example.com/success",
      cancelUrl: "https://example.com/cancel",
    };

    it("returns checkout URL on success", async () => {
      mockCheckoutSessionsCreate.mockResolvedValue({
        url: "https://checkout.stripe.com/pay/cs_test_abc",
      });

      const { createCheckoutSession } = await setupStripeService();
      const result = await createCheckoutSession(params);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBe("https://checkout.stripe.com/pay/cs_test_abc");
      }
    });

    it("passes correct parameters to Stripe", async () => {
      mockCheckoutSessionsCreate.mockResolvedValue({
        url: "https://checkout.stripe.com/pay/cs_test_abc",
      });

      const { createCheckoutSession } = await setupStripeService();
      await createCheckoutSession(params);

      expect(mockCheckoutSessionsCreate).toHaveBeenCalledWith({
        customer: "cus_123",
        mode: "subscription",
        line_items: [{ price: "price_abc", quantity: 1 }],
        metadata: { userId: "user_123", planId: "plan_xyz" },
        success_url: "https://example.com/success",
        cancel_url: "https://example.com/cancel",
      });
    });

    it("returns err when session URL is null", async () => {
      mockCheckoutSessionsCreate.mockResolvedValue({ url: null });

      const { createCheckoutSession } = await setupStripeService();
      const result = await createCheckoutSession(params);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("STRIPE_ERROR");
      }
    });

    it("returns err on Stripe API failure", async () => {
      mockCheckoutSessionsCreate.mockRejectedValue(new Error("API error"));

      const { createCheckoutSession } = await setupStripeService();
      const result = await createCheckoutSession(params);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBeInstanceOf(Error);
        expect(result.error.code).toBe("STRIPE_ERROR");
      }
    });
  });

  describe("createFounderCheckoutSession", () => {
    const params = {
      customerId: "cus_123",
      userId: "user_123",
      cadence: "monthly" as const,
      amountCents: 1500,
      preference: { option: "other" as const, otherText: "Jazz nights" },
      successUrl: "https://example.com/checkout/success",
      cancelUrl: "https://example.com/checkout/cancel",
    };

    it("creates a monthly session from inline price_data with card only, expiring in 35 minutes", async () => {
      mockCheckoutSessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/pay/cs_f" });
      const before = Math.floor(Date.now() / 1000);

      const { createFounderCheckoutSession } = await setupStripeService();
      const result = await createFounderCheckoutSession(params);

      expect(result).toEqual({ ok: true, value: "https://checkout.stripe.com/pay/cs_f" });
      const [createParams] = mockCheckoutSessionsCreate.mock.calls[0] as unknown as [Record<string, unknown>];
      expect(createParams).toMatchObject({
        customer: "cus_123",
        mode: "subscription",
        payment_method_types: ["card"],
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: 1500,
              product_data: { name: "S/NC Founder Supporter (monthly)" },
              recurring: { interval: "month" },
            },
          },
        ],
        metadata: {
          checkoutKind: "founder",
          userId: "user_123",
          cadence: "monthly",
          amountCents: "1500",
          preferenceOption: "other",
          preferenceOther: "Jazz nights",
        },
        subscription_data: {
          metadata: { checkoutKind: "founder", userId: "user_123", cadence: "monthly", amountCents: "1500" },
        },
        success_url:
          "https://example.com/checkout/success?kind=founder&cadence=monthly&session_id={CHECKOUT_SESSION_ID}",
        cancel_url: "https://example.com/checkout/cancel",
      });
      const expiresAt = createParams.expires_at as number;
      expect(expiresAt).toBeGreaterThanOrEqual(before + 2100);
      expect(expiresAt).toBeLessThanOrEqual(before + 2100 + 5);
    });

    it("creates a one-time session in payment mode with no expiry and no subscription data", async () => {
      mockCheckoutSessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/pay/cs_o" });

      const { createFounderCheckoutSession } = await setupStripeService();
      await createFounderCheckoutSession({ ...params, cadence: "one_time", amountCents: 2500, preference: null });

      const [createParams] = mockCheckoutSessionsCreate.mock.calls[0] as unknown as [Record<string, unknown>];
      expect(createParams.mode).toBe("payment");
      expect(createParams.expires_at).toBeUndefined();
      expect(createParams.subscription_data).toBeUndefined();
      expect(createParams.metadata).toEqual({
        checkoutKind: "founder",
        userId: "user_123",
        cadence: "one_time",
        amountCents: "2500",
      });
      expect(createParams.success_url).toBe(
        "https://example.com/checkout/success?kind=founder&cadence=one_time&session_id={CHECKOUT_SESSION_ID}",
      );
    });

    it("omits the preference metadata when the listed option carries no free text", async () => {
      mockCheckoutSessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/pay/cs_l" });

      const { createFounderCheckoutSession } = await setupStripeService();
      await createFounderCheckoutSession({
        ...params,
        cadence: "one_time",
        preference: { option: "first_party_content", otherText: null },
      });

      const [createParams] = mockCheckoutSessionsCreate.mock.calls[0] as unknown as [{ metadata: Record<string, string> }];
      expect(createParams.metadata.preferenceOption).toBe("first_party_content");
      expect(createParams.metadata).not.toHaveProperty("preferenceOther");
    });

    it("returns err when session URL is null or Stripe fails", async () => {
      const { createFounderCheckoutSession } = await setupStripeService();

      mockCheckoutSessionsCreate.mockResolvedValue({ url: null });
      const nullUrl = await createFounderCheckoutSession(params);
      expect(nullUrl.ok).toBe(false);
      if (!nullUrl.ok) expect(nullUrl.error.code).toBe("STRIPE_ERROR");

      mockCheckoutSessionsCreate.mockRejectedValue(new Error("API error"));
      const failed = await createFounderCheckoutSession(params);
      expect(failed.ok).toBe(false);
      if (!failed.ok) expect(failed.error.statusCode).toBe(502);
    });

    it("returns BILLING_NOT_CONFIGURED when Stripe is not configured", async () => {
      const { createFounderCheckoutSession } = await setupStripeServiceUnconfigured();

      const result = await createFounderCheckoutSession(params);

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("BILLING_NOT_CONFIGURED");
    });
  });

  describe("retrieveSubscription", () => {
    it("reads status, period end and unit amount from the first subscription item", async () => {
      mockSubscriptionsRetrieve.mockResolvedValue({
        status: "past_due",
        items: {
          data: [
            {
              current_period_end: 1_800_000_000,
              price: { unit_amount: 1500, currency: "usd" },
            },
          ],
        },
      });

      const { retrieveSubscription } = await setupStripeService();
      const result = await retrieveSubscription("sub_123");

      expect(mockSubscriptionsRetrieve).toHaveBeenCalledWith("sub_123");
      expect(result).toEqual({
        ok: true,
        value: {
          status: "past_due",
          currentPeriodEnd: new Date(1_800_000_000_000),
          unitAmountCents: 1500,
          currency: "usd",
        },
      });
    });

    it("returns nulls when the subscription has no items", async () => {
      mockSubscriptionsRetrieve.mockResolvedValue({ status: "active", items: { data: [] } });

      const { retrieveSubscription } = await setupStripeService();
      const result = await retrieveSubscription("sub_123");

      expect(result).toEqual({
        ok: true,
        value: { status: "active", currentPeriodEnd: null, unitAmountCents: null, currency: null },
      });
    });

    it("returns the typed Stripe error when the retrieval fails", async () => {
      mockSubscriptionsRetrieve.mockRejectedValue(
        new Stripe.errors.StripeInvalidRequestError({ type: "invalid_request_error", message: "No such subscription" }),
      );

      const { retrieveSubscription } = await setupStripeService();
      const result = await retrieveSubscription("sub_missing");

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("STRIPE_INVALID_REQUEST");
    });

    it("returns BILLING_NOT_CONFIGURED when Stripe is not configured", async () => {
      const { retrieveSubscription } = await setupStripeServiceUnconfigured();

      const result = await retrieveSubscription("sub_123");

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("BILLING_NOT_CONFIGURED");
    });
  });

  describe("cancelSubscriptionAtPeriodEnd", () => {
    it("calls subscriptions.update with cancel_at_period_end true", async () => {
      mockSubscriptionsUpdate.mockResolvedValue({});

      const { cancelSubscriptionAtPeriodEnd } = await setupStripeService();
      const result = await cancelSubscriptionAtPeriodEnd("sub_123");

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBeUndefined();
      }
      expect(mockSubscriptionsUpdate).toHaveBeenCalledWith("sub_123", {
        cancel_at_period_end: true,
      });
    });

    it("returns err on Stripe API failure", async () => {
      mockSubscriptionsUpdate.mockRejectedValue(new Error("Not found"));

      const { cancelSubscriptionAtPeriodEnd } = await setupStripeService();
      const result = await cancelSubscriptionAtPeriodEnd("sub_123");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBeInstanceOf(Error);
        expect(result.error.code).toBe("STRIPE_ERROR");
      }
    });
  });

  describe("verifyWebhookSignature", () => {
    it("returns parsed event on valid signature", async () => {
      const fakeEvent = {
        id: "evt_test",
        type: "invoice.paid",
        data: { object: {} },
      };
      mockWebhooksConstructEvent.mockReturnValue(fakeEvent);

      const { verifyWebhookSignature } = await setupStripeService();
      const result = verifyWebhookSignature("rawBody", "sig_header");

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBe(fakeEvent);
      }
    });

    it("uses config.STRIPE_WEBHOOK_SECRET for verification", async () => {
      const fakeEvent = { id: "evt_test", type: "invoice.paid" };
      mockWebhooksConstructEvent.mockReturnValue(fakeEvent);

      const { verifyWebhookSignature } = await setupStripeService();
      verifyWebhookSignature("rawBody", "sig_header");

      expect(mockWebhooksConstructEvent).toHaveBeenCalledWith(
        "rawBody",
        "sig_header",
        TEST_CONFIG.STRIPE_WEBHOOK_SECRET,
      );
    });

    it("returns err on invalid signature", async () => {
      mockWebhooksConstructEvent.mockImplementation(() => {
        throw new Error("Invalid sig");
      });

      const { verifyWebhookSignature } = await setupStripeService();
      const result = verifyWebhookSignature("rawBody", "bad_sig");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("WEBHOOK_SIGNATURE_ERROR");
        expect(result.error.message).toBe("Webhook signature verification failed");
        expect(result.error.statusCode).toBe(400);
      }
    });
  });

  describe("granular error mapping", () => {
    it("maps StripeCardError to 400 with STRIPE_CARD_ERROR code", async () => {
      mockCustomersSearch.mockRejectedValue(
        new Stripe.errors.StripeCardError({ type: "card_error", message: "Card declined" }),
      );

      const { getOrCreateCustomer } = await setupStripeService();
      const result = await getOrCreateCustomer("user_123", "u@example.com");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("STRIPE_CARD_ERROR");
        expect(result.error.statusCode).toBe(400);
      }
    });

    it("maps StripeInvalidRequestError to 400", async () => {
      mockCheckoutSessionsCreate.mockRejectedValue(
        new Stripe.errors.StripeInvalidRequestError({
          type: "invalid_request_error",
          message: "Invalid price",
        }),
      );

      const { createCheckoutSession } = await setupStripeService();
      const result = await createCheckoutSession({
        customerId: "cus_1",
        planStripePriceId: "price_bad",
        userId: "u1",
        planId: "p1",
        successUrl: "https://example.com/ok",
        cancelUrl: "https://example.com/cancel",
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("STRIPE_INVALID_REQUEST");
        expect(result.error.statusCode).toBe(400);
      }
    });

    it("maps StripeRateLimitError to 429", async () => {
      mockSubscriptionsUpdate.mockRejectedValue(
        new Stripe.errors.StripeRateLimitError({
          type: "rate_limit_error",
          message: "Too many requests",
        }),
      );

      const { cancelSubscriptionAtPeriodEnd } = await setupStripeService();
      const result = await cancelSubscriptionAtPeriodEnd("sub_123");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("STRIPE_RATE_LIMIT");
        expect(result.error.statusCode).toBe(429);
      }
    });

    it("maps StripeAuthenticationError to 500", async () => {
      mockCustomersSearch.mockRejectedValue(
        new Stripe.errors.StripeAuthenticationError({
          type: "authentication_error",
          message: "Invalid API key",
        }),
      );

      const { getOrCreateCustomer } = await setupStripeService();
      const result = await getOrCreateCustomer("user_123", "u@example.com");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("STRIPE_AUTH_ERROR");
        expect(result.error.statusCode).toBe(500);
      }
    });

    it("maps StripeConnectionError to 502", async () => {
      mockCustomersSearch.mockRejectedValue(
        new Stripe.errors.StripeConnectionError({
          type: "api_error",
          message: "Connection refused",
        }),
      );

      const { getOrCreateCustomer } = await setupStripeService();
      const result = await getOrCreateCustomer("user_123", "u@example.com");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("STRIPE_CONNECTION_ERROR");
        expect(result.error.statusCode).toBe(502);
      }
    });

    it("maps StripeAPIError to 502", async () => {
      mockCustomersSearch.mockRejectedValue(
        new Stripe.errors.StripeAPIError({
          type: "api_error",
          message: "Internal Stripe error",
        }),
      );

      const { getOrCreateCustomer } = await setupStripeService();
      const result = await getOrCreateCustomer("user_123", "u@example.com");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("STRIPE_API_ERROR");
        expect(result.error.statusCode).toBe(502);
      }
    });
  });
});
