import { randomUUID } from "node:crypto";

import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import type Stripe from "stripe";
import { z } from "zod";
import { eq } from "drizzle-orm";

import { AppError, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { db, type DbTransaction } from "../db/connection.js";
import {
  userSubscriptions,
  paymentEvents,
} from "../db/schema/subscription.schema.js";
import {
  retrieveSubscription,
  verifyWebhookSignature,
  type RetrievedSubscription,
} from "../services/stripe.js";
import {
  founderCheckoutCadence,
  mapStripeSubscriptionStatus,
  recordFounderCheckoutCompleted,
  recordFounderRenewalInvoicePaid,
  syncFounderContributionSubscriptionStatus,
} from "../services/founder-supporter.js";
import { rootLogger } from "../logging/logger.js";
import { ERROR_400, ERROR_502 } from "../lib/openapi-errors.js";

// ── Private Constants ──

const WEBHOOK_OK = z.object({ received: z.literal(true) });
const SECONDS_TO_MS = 1000;

// ── Private Handler Functions ──

/**
 * Handle `checkout.session.completed` for a fixed-plan checkout — create a new
 * user_subscriptions row only after Stripe reports `payment_status === "paid"`.
 * Unpaid and asynchronous sessions are acknowledged without activating a plan.
 *
 * Extracts `userId` and `planId` from session metadata (set by
 * `createCheckoutSession` in sub-phase 7.3). The Stripe subscription ID
 * and customer ID come from the checkout session object itself. Founder
 * checkouts never reach this handler: `dispatchEvent` routes them to
 * `recordFounderCheckoutCompleted` instead. Idempotent on the Stripe
 * subscription id, so a redelivered or paired async event cannot create a
 * second row.
 */
const handleCheckoutCompleted = async (
  tx: DbTransaction,
  data: Stripe.Checkout.Session,
): Promise<void> => {
  if (data.payment_status !== "paid") return;

  const userId = data.metadata?.userId;
  const planId = data.metadata?.planId;

  // subscription and customer may be expanded objects rather than bare IDs
  const sub = data.subscription;
  const stripeSubscriptionId = typeof sub === "string" ? sub : sub?.id;
  const cust = data.customer;
  const stripeCustomerId = typeof cust === "string" ? cust : (cust as Stripe.Customer | Stripe.DeletedCustomer | null)?.id;

  if (!userId || !planId || !stripeSubscriptionId || !stripeCustomerId) {
    const missingFields = [
      ...(!userId ? ["userId"] : []),
      ...(!planId ? ["planId"] : []),
      ...(!stripeSubscriptionId ? ["stripeSubscriptionId"] : []),
      ...(!stripeCustomerId ? ["stripeCustomerId"] : []),
    ];
    rootLogger.error(
      {
        event: "stripe_checkout_required_fields_missing",
        missingFields,
      },
      "checkout.session.completed missing required fields",
    );
    return;
  }

  await tx.insert(userSubscriptions).values({
    id: `sub_${randomUUID()}`,
    userId,
    planId,
    stripeSubscriptionId,
    stripeCustomerId,
    status: "active",
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
  }).onConflictDoNothing({ target: userSubscriptions.stripeSubscriptionId });
};

/**
 * Extract the subscription ID from a Stripe Invoice's parent field (Stripe v20+).
 * Returns the string ID, or undefined if not a subscription invoice.
 */
const getInvoiceSubscriptionId = (
  data: Stripe.Invoice,
): string | undefined => {
  const subDetails = data.parent?.subscription_details;
  if (!subDetails) return undefined;
  const sub = subDetails.subscription;
  return typeof sub === "string" ? sub : sub?.id;
};

/**
 * Handle `invoice.paid` — update subscription status to "active" and
 * refresh `currentPeriodEnd` from the invoice line item period.
 */
const handleInvoicePaid = async (
  tx: DbTransaction,
  data: Stripe.Invoice,
): Promise<void> => {
  const stripeSubscriptionId = getInvoiceSubscriptionId(data);
  if (!stripeSubscriptionId) return;

  // Extract period end from first line item
  const periodEndUnix = data.lines.data[0]?.period?.end;
  const currentPeriodEnd = periodEndUnix
    ? new Date(periodEndUnix * SECONDS_TO_MS)
    : null;

  await tx
    .update(userSubscriptions)
    .set({
      status: "active",
      currentPeriodEnd,
      updatedAt: new Date(),
    })
    .where(eq(userSubscriptions.stripeSubscriptionId, stripeSubscriptionId));
};

/**
 * Handle `invoice.payment_failed` — update subscription status to "past_due".
 */
const handlePaymentFailed = async (
  tx: DbTransaction,
  data: Stripe.Invoice,
): Promise<void> => {
  const stripeSubscriptionId = getInvoiceSubscriptionId(data);
  if (!stripeSubscriptionId) return;

  await tx
    .update(userSubscriptions)
    .set({ status: "past_due", updatedAt: new Date() })
    .where(eq(userSubscriptions.stripeSubscriptionId, stripeSubscriptionId));
};

/**
 * Handle `customer.subscription.updated` — sync status (mapped onto the platform's
 * subscription statuses), currentPeriodEnd, and cancelAtPeriodEnd from the Stripe
 * subscription object.
 *
 * In Stripe v20+, `current_period_end` lives on individual subscription
 * items rather than the top-level subscription object.
 */
const handleSubscriptionUpdated = async (
  tx: DbTransaction,
  data: Stripe.Subscription,
): Promise<void> => {
  const periodEnd = data.items.data[0]?.current_period_end;
  const currentPeriodEnd = periodEnd
    ? new Date(periodEnd * SECONDS_TO_MS)
    : null;

  await tx
    .update(userSubscriptions)
    .set({
      status: mapStripeSubscriptionStatus(data.status),
      currentPeriodEnd,
      cancelAtPeriodEnd: data.cancel_at_period_end,
      updatedAt: new Date(),
    })
    .where(eq(userSubscriptions.stripeSubscriptionId, data.id));
};

/**
 * Handle `customer.subscription.deleted` — set status to "canceled".
 */
const handleSubscriptionDeleted = async (
  tx: DbTransaction,
  data: Stripe.Subscription,
): Promise<void> => {
  await tx
    .update(userSubscriptions)
    .set({ status: "canceled", updatedAt: new Date() })
    .where(eq(userSubscriptions.stripeSubscriptionId, data.id));
};

/**
 * The live subscription a paid monthly Founder checkout needs, fetched before the
 * database transaction opens so no Stripe call ever runs inside it. A failed retrieval
 * is returned as the error the webhook must fail with: the transaction never opens,
 * `payment_events` stays unwritten, and Stripe retries. Nothing here defaults a status.
 */
const resolveLiveSubscription = async (
  event: Stripe.Event,
): Promise<Result<RetrievedSubscription | null, AppError>> => {
  if (
    (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") ||
    event.data.object.payment_status !== "paid" ||
    founderCheckoutCadence(event.data.object) !== "monthly"
  ) {
    return ok(null);
  }
  const sub = event.data.object.subscription;
  const stripeSubscriptionId = typeof sub === "string" ? sub : sub?.id;
  if (!stripeSubscriptionId) return ok(null);
  return retrieveSubscription(stripeSubscriptionId);
};

/**
 * Dispatch a first-seen event to its handlers, all inside the webhook transaction.
 * A checkout session goes to exactly one handler by its kind: a Founder checkout to
 * `recordFounderCheckoutCompleted`, any other to the fixed-plan handler. Any throw rolls
 * back `payment_events` so Stripe's retry reprocesses it.
 */
const dispatchEvent = async (
  tx: DbTransaction,
  event: Stripe.Event,
  liveSub: RetrievedSubscription | null,
): Promise<void> => {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      if (founderCheckoutCadence(session) !== null) {
        const founderResult = await recordFounderCheckoutCompleted(tx, session, liveSub);
        if (!founderResult.ok) throw founderResult.error;
      } else {
        await handleCheckoutCompleted(tx, session);
      }
      break;
    }
    case "checkout.session.async_payment_failed":
      rootLogger.warn(
        { eventId: event.id, sessionId: event.data.object.id },
        "Stripe checkout async payment failed",
      );
      break;
    case "invoice.paid": {
      const invoice = event.data.object;
      await handleInvoicePaid(tx, invoice);
      await recordFounderRenewalInvoicePaid(tx, invoice);
      const stripeSubscriptionId = getInvoiceSubscriptionId(invoice);
      if (stripeSubscriptionId) {
        await syncFounderContributionSubscriptionStatus(tx, stripeSubscriptionId, "active");
      }
      break;
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object;
      await handlePaymentFailed(tx, invoice);
      const stripeSubscriptionId = getInvoiceSubscriptionId(invoice);
      if (stripeSubscriptionId) {
        await syncFounderContributionSubscriptionStatus(tx, stripeSubscriptionId, "past_due");
      }
      break;
    }
    case "customer.subscription.updated": {
      const subscription = event.data.object;
      await handleSubscriptionUpdated(tx, subscription);
      await syncFounderContributionSubscriptionStatus(
        tx,
        subscription.id,
        mapStripeSubscriptionStatus(subscription.status),
      );
      break;
    }
    case "customer.subscription.deleted": {
      const subscription = event.data.object;
      await handleSubscriptionDeleted(tx, subscription);
      await syncFounderContributionSubscriptionStatus(tx, subscription.id, "canceled");
      break;
    }
    default:
      rootLogger.warn({ eventType: event.type, eventId: event.id }, "Unhandled Stripe webhook event type");
  }
};

// ── Public API ──

export const webhookRoutes = new Hono();

webhookRoutes.post(
  "/stripe",
  describeRoute({
    description:
      "Process Stripe webhook events. Signature-verified; the dedupe row and every " +
      "handler write commit in one transaction, so a failed handler leaves the event " +
      "unprocessed for Stripe to retry.",
    tags: ["webhooks"],
    responses: {
      200: {
        description: "Event received and processed (or already processed)",
        content: {
          "application/json": { schema: resolver(WEBHOOK_OK) },
        },
      },
      400: ERROR_400,
      502: ERROR_502,
    },
  }),
  async (c) => {
    // 1. Read raw body for signature verification
    const rawBody = await c.req.text();
    const signature = c.req.header("stripe-signature") ?? "";

    // 2. Verify webhook signature
    const verifyResult = verifyWebhookSignature(rawBody, signature);
    if (!verifyResult.ok) {
      throw verifyResult.error;
    }

    const event = verifyResult.value;

    // 3. Fetch any live subscription state the handlers need before opening the
    //    transaction. A failure here fails the webhook before anything is written.
    const liveSub = await resolveLiveSubscription(event);
    if (!liveSub.ok) throw liveSub.error;

    // 4. Dedupe and process atomically: a replayed event id inserts nothing and is
    //    acknowledged; a handler that throws rolls back the dedupe row too, so the
    //    retry Stripe sends reprocesses the event from scratch.
    try {
      await db.transaction(async (tx) => {
        const inserted = await tx.insert(paymentEvents)
          .values({ id: event.id, type: event.type })
          .onConflictDoNothing()
          .returning({ id: paymentEvents.id });
        if (inserted.length === 0) return;
        await dispatchEvent(tx, event, liveSub.value);
      });
    } catch (e) {
      if (e instanceof AppError) throw e;
      // Wrap unexpected DB errors so raw details don't leak to clients
      rootLogger.error({ err: e }, "Webhook processing failed");
      throw new AppError("INTERNAL_ERROR", "Webhook processing failed", 500);
    }

    rootLogger.info(
      {
        event: "webhook_processed",
        stripeEventType: event.type,
        stripeEventId: event.id,
      },
      "Stripe webhook processed",
    );

    return c.json({ received: true as const });
  },
);
