import { describe, it, expect, vi } from "vitest";
import type Stripe from "stripe";

import { setupRouteTest } from "../helpers/route-test-factory.js";
import { chainablePromise } from "../helpers/db-mock-utils.js";
import {
  makeCheckoutSessionCompletedEvent,
  makeInvoicePaidEvent,
  makeInvoicePaymentFailedEvent,
  makeSubscriptionUpdatedEvent,
  makeSubscriptionDeletedEvent,
} from "../helpers/subscription-fixtures.js";

// ── Mock State ──

const mockVerifyWebhookSignature = vi.fn();
const mockRetrieveSubscription = vi.fn();
const mockRecordFounderCheckoutCompleted = vi.fn();
const mockRecordFounderRenewalInvoicePaid = vi.fn();
const mockSyncFounderContributionSubscriptionStatus = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

// ── Mock Transaction ──

// tx.insert(table).values({...}).onConflictDoNothing().returning(...)
const mockInsertReturning = vi.fn();
const mockOnConflictDoNothing = vi.fn(() => chainablePromise(undefined, { returning: mockInsertReturning }));
const mockInsertValues = vi.fn(() => ({ onConflictDoNothing: mockOnConflictDoNothing }));
const mockInsert = vi.fn(() => ({ values: mockInsertValues }));

// tx.update(table).set({...}).where(...)
const mockUpdateWhere = vi.fn();
const mockUpdateSet = vi.fn(() => ({ where: mockUpdateWhere }));
const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));

const mockTx = { insert: mockInsert, update: mockUpdate };
const mockTransaction = vi.fn(async (fn: (tx: typeof mockTx) => Promise<void>) => fn(mockTx));

const mockDb = { transaction: mockTransaction };

/** A minimal status mapper standing in for the service's: enough to prove the route uses it. */
const mockMapStripeSubscriptionStatus = vi.fn((raw: string) => {
  if (raw === "trialing") return "active";
  if (raw === "incomplete_expired" || raw === "paused") return "canceled";
  if (raw === "unpaid") return "past_due";
  return raw;
});

// ── Test Setup ──

const ctx = setupRouteTest({
  db: mockDb,
  mockAuth: false,
  mockRole: false,
  defaultAuth: { user: null, session: null, roles: [] },
  mocks: () => {
    vi.doMock("../../src/db/schema/subscription.schema.js", () => ({
      subscriptionPlans: {
        id: {},
        name: {},
        type: {},
        creatorId: {},
        stripePriceId: {},
        price: {},
        interval: {},
        active: {},
        createdAt: {},
        updatedAt: {},
      },
      userSubscriptions: {
        id: {},
        userId: {},
        planId: {},
        stripeSubscriptionId: {},
        stripeCustomerId: {},
        status: {},
        currentPeriodEnd: {},
        cancelAtPeriodEnd: {},
        customPriceCents: {},
        createdAt: {},
        updatedAt: {},
      },
      paymentEvents: {
        id: {},
        type: {},
        processedAt: {},
      },
    }));

    vi.doMock("../../src/services/stripe.js", () => ({
      verifyWebhookSignature: mockVerifyWebhookSignature,
      retrieveSubscription: mockRetrieveSubscription,
    }));

    vi.doMock("../../src/services/founder-supporter.js", () => ({
      mapStripeSubscriptionStatus: mockMapStripeSubscriptionStatus,
      founderCheckoutCadence: (session: Stripe.Checkout.Session) =>
        session.metadata?.checkoutKind === "founder" ? (session.mode === "subscription" ? "monthly" : "one_time") : null,
      recordFounderCheckoutCompleted: mockRecordFounderCheckoutCompleted,
      recordFounderRenewalInvoicePaid: mockRecordFounderRenewalInvoicePaid,
      syncFounderContributionSubscriptionStatus: mockSyncFounderContributionSubscriptionStatus,
    }));

    vi.doMock("../../src/logging/logger.js", () => ({
      rootLogger: mockLogger,
    }));
  },
  mountRoute: async (app) => {
    const { webhookRoutes } = await import("../../src/routes/webhook.routes.js");
    app.route("/api/webhooks", webhookRoutes);
  },
  beforeEach: () => {
    // Default: signature verification succeeds with a fixed-plan checkout event
    mockVerifyWebhookSignature.mockReturnValue({
      ok: true,
      value: makeCheckoutSessionCompletedEvent(),
    });

    // Default: the event is first-seen (dedupe row returned) and handlers succeed
    mockInsertReturning.mockResolvedValue([{ id: "evt_test_checkout_completed" }]);
    mockRetrieveSubscription.mockResolvedValue({ ok: true, value: null });
    mockUpdateWhere.mockResolvedValue(undefined);
    mockRecordFounderCheckoutCompleted.mockResolvedValue({ ok: true, value: undefined });
    mockRecordFounderRenewalInvoicePaid.mockResolvedValue(undefined);
    mockSyncFounderContributionSubscriptionStatus.mockResolvedValue(undefined);
  },
});

// ── Helpers ──

/**
 * Convenience function to POST to the webhook endpoint with a raw body
 * and stripe-signature header.
 */
const postWebhook = (
  body: string,
  signature: string = "sig_test",
) =>
  ctx.app.request("/api/webhooks/stripe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": signature,
    },
    body,
  });

const postEvent = (event: Record<string, unknown>) => {
  mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });
  return postWebhook(JSON.stringify(event));
};

const founderSession = (overrides: Record<string, unknown> = {}) => ({
  id: "cs_founder",
  object: "checkout.session",
  mode: "subscription",
  payment_status: "paid",
  currency: "usd",
  amount_total: 1500,
  customer: "cus_founder",
  subscription: "sub_founder",
  metadata: { checkoutKind: "founder", userId: "user_founder", cadence: "monthly", amountCents: "1500" },
  created: 1_800_000_000,
  ...overrides,
});

// ── Tests ──

describe("webhook routes", () => {
  describe("POST /api/webhooks/stripe", () => {
    describe("signature verification", () => {
      it("returns 400 when signature verification fails", async () => {
        const { AppError } = await import("@snc/shared");
        mockVerifyWebhookSignature.mockReturnValue({
          ok: false,
          error: new AppError("WEBHOOK_SIGNATURE_ERROR", "Invalid signature", 400),
        });

        const res = await postWebhook('{"id":"evt_bad"}', "bad_sig");
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.error.code).toBe("WEBHOOK_SIGNATURE_ERROR");
        expect(mockTransaction).not.toHaveBeenCalled();
      });

      it("reads raw body via text for signature verification", async () => {
        const rawBody = JSON.stringify(makeCheckoutSessionCompletedEvent());

        await postWebhook(rawBody, "test_sig_123");

        expect(mockVerifyWebhookSignature).toHaveBeenCalledWith(
          rawBody,
          "test_sig_123",
        );
        // The first argument must be a string (not parsed JSON)
        const [firstArg] = mockVerifyWebhookSignature.mock.calls[0] as [unknown, unknown];
        expect(typeof firstArg).toBe("string");
      });

      it("passes stripe-signature header to verification", async () => {
        const rawBody = JSON.stringify(makeCheckoutSessionCompletedEvent());

        await postWebhook(rawBody, "test_sig_123");

        const [, sigArg] = mockVerifyWebhookSignature.mock.calls[0] as [unknown, string];
        expect(sigArg).toBe("test_sig_123");
      });
    });

    describe("atomic dedupe and dispatch", () => {
      it("returns 200 for a replayed event id without running any handler", async () => {
        mockInsertReturning.mockResolvedValue([]);

        const res = await postWebhook(JSON.stringify(makeCheckoutSessionCompletedEvent()));
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.received).toBe(true);
        expect(mockTransaction).toHaveBeenCalledTimes(1);
        expect(mockInsert).toHaveBeenCalledTimes(1);
        expect(mockOnConflictDoNothing).toHaveBeenCalledTimes(1);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockRecordFounderCheckoutCompleted).not.toHaveBeenCalled();
      });

      it("inserts the event id into payment_events inside the transaction before dispatching", async () => {
        const event = makeCheckoutSessionCompletedEvent();

        const res = await postWebhook(JSON.stringify(event));

        expect(res.status).toBe(200);
        expect(mockTransaction).toHaveBeenCalledTimes(1);
        const firstInsert = mockInsert.mock.calls[0] as unknown as [{}, unknown];
        expect(firstInsert[0]).toBeDefined();
        const [values] = mockInsertValues.mock.calls[0] as unknown as [{ id: string; type: string }];
        expect(values).toEqual({ id: event.id, type: event.type });
        // The subscription insert happens after the dedupe row, through the same tx.
        expect(mockInsert).toHaveBeenCalledTimes(2);
      });

      it("passes the transaction handle to every handler", async () => {
        await postEvent({
          id: "evt_founder_monthly",
          type: "checkout.session.completed",
          data: { object: founderSession() },
        });

        expect(mockRecordFounderCheckoutCompleted).toHaveBeenCalledWith(mockTx, expect.objectContaining({ id: "cs_founder" }), null);
      });

      it("re-throws a handler's AppError so the transaction rolls back and Stripe retries", async () => {
        const { AppError } = await import("@snc/shared");
        mockRecordFounderCheckoutCompleted.mockResolvedValue({
          ok: false,
          error: new AppError("STRIPE_ERROR", "Live subscription state is required", 502),
        });

        const res = await postEvent({ id: "evt_founder", type: "checkout.session.completed", data: { object: founderSession() } });
        const body = await res.json();

        expect(res.status).toBe(502);
        expect(body.error.code).toBe("STRIPE_ERROR");
      });

      it("wraps an unexpected database error as 500 INTERNAL_ERROR without leaking details", async () => {
        mockTransaction.mockRejectedValueOnce(new Error("connection reset"));
        mockInsertReturning.mockResolvedValue([]);

        const res = await postWebhook(JSON.stringify(makeCheckoutSessionCompletedEvent()));
        const body = await res.json();

        expect(res.status).toBe(500);
        expect(body.error).toEqual({ code: "INTERNAL_ERROR", message: "Webhook processing failed" });
        expect(mockLogger.error).toHaveBeenCalledWith({ err: expect.any(Error) }, "Webhook processing failed");
      });
    });

    describe("live subscription lookup for monthly Founder checkouts", () => {
      const event = (overrides: Record<string, unknown> = {}) => ({
        id: "evt_founder_monthly",
        type: "checkout.session.completed",
        data: { object: founderSession(overrides) },
      });
      const liveSub = { status: "active", currentPeriodEnd: new Date(1_800_000_000_000), unitAmountCents: 1500, currency: "usd" };

      it("retrieves the subscription before the transaction and hands it to the handler", async () => {
        mockRetrieveSubscription.mockResolvedValue({ ok: true, value: liveSub });

        const res = await postEvent(event());

        expect(res.status).toBe(200);
        expect(mockRetrieveSubscription).toHaveBeenCalledWith("sub_founder");
        expect(mockRetrieveSubscription.mock.invocationCallOrder[0]).toBeLessThan(mockTransaction.mock.invocationCallOrder[0]!);
        expect(mockRecordFounderCheckoutCompleted).toHaveBeenCalledWith(mockTx, expect.anything(), liveSub);
      });

      it("fails with the retrieval error before any transaction opens, so payment_events stays unwritten", async () => {
        const { AppError } = await import("@snc/shared");
        mockRetrieveSubscription.mockResolvedValue({
          ok: false,
          error: new AppError("STRIPE_API_ERROR", "Payment service error", 502),
        });

        const res = await postEvent(event());
        const body = await res.json();

        expect(res.status).toBe(502);
        expect(body.error.code).toBe("STRIPE_API_ERROR");
        expect(mockTransaction).not.toHaveBeenCalled();
        expect(mockRecordFounderCheckoutCompleted).not.toHaveBeenCalled();
      });

      it("does not retrieve for a one-time Founder checkout or a fixed-plan checkout", async () => {
        await postEvent(event({ mode: "payment", subscription: null }));
        await postEvent(makeCheckoutSessionCompletedEvent());

        expect(mockRetrieveSubscription).not.toHaveBeenCalled();
        expect(mockRecordFounderCheckoutCompleted).toHaveBeenLastCalledWith(mockTx, expect.anything(), null);
      });

      it("does not retrieve for an unpaid session, which the handler acknowledges without writing", async () => {
        await postEvent(event({ payment_status: "unpaid" }));

        expect(mockRetrieveSubscription).not.toHaveBeenCalled();
        expect(mockRecordFounderCheckoutCompleted).toHaveBeenCalledWith(mockTx, expect.objectContaining({ payment_status: "unpaid" }), null);
      });

      it("skips the retrieval when the session has no subscription reference and lets the handler refuse", async () => {
        const { AppError } = await import("@snc/shared");
        mockRecordFounderCheckoutCompleted.mockResolvedValue({
          ok: false,
          error: new AppError("STRIPE_ERROR", "Monthly Founder checkout is missing its subscription reference", 502),
        });

        const res = await postEvent(event({ subscription: null }));

        expect(res.status).toBe(502);
        expect(mockRetrieveSubscription).not.toHaveBeenCalled();
      });

      it("treats checkout.session.async_payment_succeeded like checkout.session.completed", async () => {
        mockRetrieveSubscription.mockResolvedValue({ ok: true, value: liveSub });

        const res = await postEvent({ ...event(), id: "evt_async", type: "checkout.session.async_payment_succeeded" });

        expect(res.status).toBe(200);
        expect(mockRetrieveSubscription).toHaveBeenCalledWith("sub_founder");
        expect(mockRecordFounderCheckoutCompleted).toHaveBeenCalledTimes(1);
      });

      it("only logs checkout.session.async_payment_failed", async () => {
        const res = await postEvent({
          id: "evt_async_failed",
          type: "checkout.session.async_payment_failed",
          data: { object: founderSession({ payment_status: "unpaid" }) },
        });

        expect(res.status).toBe(200);
        expect(mockRecordFounderCheckoutCompleted).not.toHaveBeenCalled();
        expect(mockLogger.warn).toHaveBeenCalledWith(
          { eventId: "evt_async_failed", sessionId: "cs_founder" },
          "Stripe checkout async payment failed",
        );
      });
    });

    describe("Founder checkout dispatch", () => {
      it("routes a monthly Founder checkout to the Founder handler alone: no fixed-plan insert, no error log", async () => {
        const liveSub = { status: "active", currentPeriodEnd: new Date(1_800_000_000_000), unitAmountCents: 1500, currency: "usd" };
        mockRetrieveSubscription.mockResolvedValue({ ok: true, value: liveSub });

        const res = await postEvent({ id: "evt_founder_monthly", type: "checkout.session.completed", data: { object: founderSession() } });

        expect(res.status).toBe(200);
        expect(mockRecordFounderCheckoutCompleted).toHaveBeenCalledWith(mockTx, expect.objectContaining({ id: "cs_founder" }), liveSub);
        // Only the dedupe row was inserted: the fixed-plan handler, which would write user_subscriptions
        // and log a missing-metadata error for a session without planId, never ran.
        expect(mockInsert).toHaveBeenCalledTimes(1);
        expect(mockLogger.error).not.toHaveBeenCalled();
      });

      it("routes a one-time Founder checkout to the Founder handler alone: no fixed-plan insert, no error log", async () => {
        const res = await postEvent({
          id: "evt_founder_one_time",
          type: "checkout.session.completed",
          data: { object: founderSession({ mode: "payment", subscription: null }) },
        });

        expect(res.status).toBe(200);
        expect(mockRetrieveSubscription).not.toHaveBeenCalled();
        expect(mockRecordFounderCheckoutCompleted).toHaveBeenCalledWith(mockTx, expect.objectContaining({ id: "cs_founder", mode: "payment" }), null);
        expect(mockInsert).toHaveBeenCalledTimes(1);
        expect(mockLogger.error).not.toHaveBeenCalled();
      });
    });

    describe("checkout.session.completed (fixed plan)", () => {
      it("creates user_subscriptions row with status active, idempotent on the Stripe subscription id", async () => {
        const event = makeCheckoutSessionCompletedEvent();
        mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });

        const res = await postWebhook(JSON.stringify(event));

        expect(res.status).toBe(200);
        // Two inserts: paymentEvents + userSubscriptions
        expect(mockInsert).toHaveBeenCalledTimes(2);
        const secondInsertValues = mockInsertValues.mock.calls[1] as unknown as [Record<string, unknown>];
        expect(secondInsertValues[0]).toMatchObject({
          userId: "user_test_xxx",
          planId: "plan_test_platform_monthly",
          stripeSubscriptionId: "sub_test_xxxxxxxxxxxx",
          stripeCustomerId: "cus_test_xxxxxxxxxxxx",
          status: "active",
        });
        expect(mockOnConflictDoNothing).toHaveBeenCalledTimes(2);
        // A fixed-plan session never reaches the Founder handler.
        expect(mockRecordFounderCheckoutCompleted).not.toHaveBeenCalled();
      });

      it("extracts userId and planId from session metadata", async () => {
        await postEvent(
          makeCheckoutSessionCompletedEvent({
            data: {
              object: {
                id: "cs_custom",
                customer: "cus_custom",
                subscription: "sub_custom",
                payment_status: "paid",
                metadata: { userId: "user_custom_123", planId: "plan_custom_456" },
                status: "complete",
              },
            },
          }),
        );

        const secondInsertValues = mockInsertValues.mock.calls[1] as unknown as [Record<string, unknown>];
        expect(secondInsertValues[0]).toMatchObject({
          userId: "user_custom_123",
          planId: "plan_custom_456",
        });
      });

      it.each(["unpaid", "no_payment_required"])(
        "returns 200 without activating a fixed plan when payment_status is %s",
        async (paymentStatus) => {
          const res = await postEvent(makeCheckoutSessionCompletedEvent({
            data: {
              object: {
                ...makeCheckoutSessionCompletedEvent().data.object,
                payment_status: paymentStatus,
              },
            },
          }));

          expect(res.status).toBe(200);
          expect(await res.json()).toEqual({ received: true });
          // Only the dedupe row is written; the unpaid session must not activate a plan.
          expect(mockInsert).toHaveBeenCalledTimes(1);
          expect(mockRecordFounderCheckoutCompleted).not.toHaveBeenCalled();
        },
      );

      it("returns 200 without creating a subscription when metadata is missing", async () => {
        const event = makeCheckoutSessionCompletedEvent({
          data: {
            object: {
              id: "cs_no_meta",
              customer: "cus_test_xxxxxxxxxxxx",
              subscription: "sub_test_xxxxxxxxxxxx",
              payment_status: "paid",
              metadata: {},
              status: "complete",
            },
          },
        });
        mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });

        const res = await postWebhook(JSON.stringify(event));
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.received).toBe(true);
        // Only paymentEvents insert was called, not userSubscriptions
        expect(mockInsert).toHaveBeenCalledTimes(1);
        expect(mockLogger.error).toHaveBeenCalledWith(
          {
            event: "stripe_checkout_required_fields_missing",
            missingFields: ["userId", "planId"],
          },
          "checkout.session.completed missing required fields",
        );
        // A session without the Founder marker never reaches the Founder handler either.
        expect(mockRecordFounderCheckoutCompleted).not.toHaveBeenCalled();
      });
    });

    describe("invoice.paid", () => {
      it("updates subscription status to active and sets currentPeriodEnd", async () => {
        const event = makeInvoicePaidEvent();
        mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });

        const res = await postWebhook(JSON.stringify(event));

        expect(res.status).toBe(200);
        expect(mockUpdate).toHaveBeenCalled();
        const setArgs = mockUpdateSet.mock.calls[0] as unknown as [Record<string, unknown>];
        expect(setArgs[0]).toMatchObject({ status: "active" });
        expect(setArgs[0].currentPeriodEnd).toBeInstanceOf(Date);
      });

      it("extracts period end from invoice line item", async () => {
        const periodEndUnix = Math.floor(Date.now() / 1000) + 2_592_000;
        const event = makeInvoicePaidEvent({
          data: {
            object: {
              parent: { subscription_details: { subscription: "sub_test_xxxxxxxxxxxx" } },
              lines: { data: [{ period: { end: periodEndUnix } }] },
            },
          },
        });
        mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });

        await postWebhook(JSON.stringify(event));

        const setArgs = mockUpdateSet.mock.calls[0] as unknown as [{ currentPeriodEnd: Date }];
        const expectedDate = new Date(periodEndUnix * 1000);
        expect(setArgs[0].currentPeriodEnd).toEqual(expectedDate);
      });

      it("records Founder renewals and marks the initial contribution active", async () => {
        const invoice = {
          id: "in_renewal",
          parent: { subscription_details: { subscription: "sub_founder" } },
          lines: { data: [] },
        };
        await postEvent({ id: "evt_invoice", type: "invoice.paid", data: { object: invoice } });

        expect(mockRecordFounderRenewalInvoicePaid).toHaveBeenCalledWith(mockTx, invoice);
        expect(mockSyncFounderContributionSubscriptionStatus).toHaveBeenCalledWith(mockTx, "sub_founder", "active");
      });
    });

    describe("invoice.payment_failed", () => {
      it("updates subscription status to past_due and the contribution to past_due", async () => {
        const event = makeInvoicePaymentFailedEvent();
        mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });

        const res = await postWebhook(JSON.stringify(event));

        expect(res.status).toBe(200);
        const setArgs = mockUpdateSet.mock.calls[0] as unknown as [Record<string, unknown>];
        expect(setArgs[0]).toMatchObject({ status: "past_due" });
        expect(mockSyncFounderContributionSubscriptionStatus).toHaveBeenCalledWith(mockTx, "sub_test_xxxxxxxxxxxx", "past_due");
      });
    });

    describe("customer.subscription.updated", () => {
      it("syncs the mapped status, currentPeriodEnd, and cancelAtPeriodEnd", async () => {
        const event = makeSubscriptionUpdatedEvent({ data: { object: { ...makeSubscriptionUpdatedEvent().data.object, status: "trialing" } } });
        mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });

        const res = await postWebhook(JSON.stringify(event));

        expect(res.status).toBe(200);
        expect(mockMapStripeSubscriptionStatus).toHaveBeenCalledWith("trialing");
        const setArgs = mockUpdateSet.mock.calls[0] as unknown as [Record<string, unknown>];
        expect(setArgs[0]).toMatchObject({ status: "active", cancelAtPeriodEnd: false });
        expect(setArgs[0].currentPeriodEnd).toBeInstanceOf(Date);
        expect(mockSyncFounderContributionSubscriptionStatus).toHaveBeenCalledWith(mockTx, "sub_test_xxxxxxxxxxxx", "active");
      });

      it("handles canceled status with cancel_at_period_end true", async () => {
        const periodEndUnix = Math.floor(Date.now() / 1000) + 2_592_000;
        const event = makeSubscriptionUpdatedEvent({
          data: {
            object: {
              id: "sub_test_xxxxxxxxxxxx",
              status: "incomplete_expired",
              items: { data: [{ current_period_end: periodEndUnix }] },
              cancel_at_period_end: true,
            },
          },
        });
        mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });

        await postWebhook(JSON.stringify(event));

        const setArgs = mockUpdateSet.mock.calls[0] as unknown as [Record<string, unknown>];
        expect(setArgs[0]).toMatchObject({ status: "canceled", cancelAtPeriodEnd: true });
        expect(mockSyncFounderContributionSubscriptionStatus).toHaveBeenCalledWith(mockTx, "sub_test_xxxxxxxxxxxx", "canceled");
      });
    });

    describe("customer.subscription.deleted", () => {
      it("sets subscription status to canceled and the contribution to canceled", async () => {
        const event = makeSubscriptionDeletedEvent();
        mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });

        const res = await postWebhook(JSON.stringify(event));

        expect(res.status).toBe(200);
        const setArgs = mockUpdateSet.mock.calls[0] as unknown as [Record<string, unknown>];
        expect(setArgs[0]).toMatchObject({ status: "canceled" });
        expect(mockSyncFounderContributionSubscriptionStatus).toHaveBeenCalledWith(mockTx, "sub_test_xxxxxxxxxxxx", "canceled");
      });
    });

    describe("unknown event type", () => {
      it("returns 200 without processing for unknown event types", async () => {
        const event = { id: "evt_unknown_123", type: "unknown.event.type", data: { object: {} } };
        mockVerifyWebhookSignature.mockReturnValue({ ok: true, value: event });

        const res = await postWebhook(JSON.stringify(event));
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.received).toBe(true);
        // Only paymentEvents insert, no update calls
        expect(mockInsert).toHaveBeenCalledTimes(1);
        expect(mockUpdate).not.toHaveBeenCalled();
      });
    });
  });
});
