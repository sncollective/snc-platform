import Stripe from "stripe";
import { eq } from "drizzle-orm";

import { AppError, ok, err, type Result } from "@snc/shared";
import type { FounderCadence, FounderPreference } from "@snc/shared";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import { founderSupporters, userSubscriptions } from "../db/schema/subscription.schema.js";
import { rootLogger } from "../logging/logger.js";
import { wrapStripeErrorGranular } from "./external-error.js";
import { getStripe } from "./stripe-client.js";

// ── Private Constants ──

const SECONDS_TO_MS = 1000;
/**
 * Checkout expiry for monthly Founder sessions: 35 minutes, clearing Stripe's 30-minute
 * minimum with a clock/network safety margin. It narrows the window in which two tabs can
 * hold concurrent checkouts for the same monthly subscription.
 */
const MONTHLY_CHECKOUT_TTL_SECONDS = 2100;

// ── Private Helpers ──

async function withStripe<T>(fn: (stripe: Stripe) => Promise<Result<T, AppError>>): Promise<Result<T, AppError>> {
  const stripeResult = getStripe();
  if (!stripeResult.ok) return err(stripeResult.error);
  return fn(stripeResult.value);
}

/**
 * The Stripe customer already recorded for a user, from either billing table. Reading it
 * locally before any Stripe lookup sidesteps Customer Search's eventual consistency, which
 * would otherwise create a second customer for a repeat payer.
 */
const findLocalCustomerId = async (userId: string): Promise<string | null> => {
  const [subscription, supporter] = await Promise.all([
    db
      .select({ stripeCustomerId: userSubscriptions.stripeCustomerId })
      .from(userSubscriptions)
      .where(eq(userSubscriptions.userId, userId))
      .limit(1),
    db
      .select({ stripeCustomerId: founderSupporters.stripeCustomerId })
      .from(founderSupporters)
      .where(eq(founderSupporters.userId, userId))
      .limit(1),
  ]);
  return supporter[0]?.stripeCustomerId ?? subscription[0]?.stripeCustomerId ?? null;
};

// ── Public Types ──

export type CreateCheckoutSessionParams = {
  customerId: string;
  planStripePriceId: string;
  userId: string;
  planId: string;
  successUrl: string;
  cancelUrl: string;
};

export type CreateFounderCheckoutSessionParams = {
  customerId: string;
  userId: string;
  cadence: FounderCadence;
  amountCents: number;
  preference: FounderPreference | null;
  /** The checkout success page; the session id is appended for correlation on return. */
  successUrl: string;
  cancelUrl: string;
};

/** The live Stripe subscription facts a Founder webhook needs, read outside any DB transaction. */
export type RetrievedSubscription = {
  readonly status: Stripe.Subscription.Status;
  readonly currentPeriodEnd: Date | null;
  readonly unitAmountCents: number | null;
  readonly currency: string | null;
};

// ── Public API ──

/**
 * Resolve the Stripe customer for a user, creating one when none exists.
 *
 * A customer id already stored in `user_subscriptions` or `founder_supporters` is returned as
 * is; only then is Stripe Customer Search tried, and finally a new customer is created. A
 * user's first checkout therefore never depends on Search, and a repeat Founder payer never
 * gets a second customer.
 *
 * @returns The Stripe customer ID (e.g., `"cus_xxx"`), or `BILLING_NOT_CONFIGURED` (503)
 *   when Stripe is not configured, or the typed Stripe error for a failed search or create.
 */
export const getOrCreateCustomer = async (
  userId: string,
  email: string,
): Promise<Result<string, AppError>> => {
  const localCustomerId = await findLocalCustomerId(userId);
  if (localCustomerId !== null) return ok(localCustomerId);

  return withStripe(async (stripe) => {
    try {
      const search = await stripe.customers.search({
        query: `metadata["sncUserId"]:"${userId}"`,
      });

      const [first] = search.data;
      if (first !== undefined) {
        return ok(first.id);
      }

      const customer = await stripe.customers.create({
        email,
        metadata: { sncUserId: userId },
      });

      return ok(customer.id);
    } catch (e) {
      return err(wrapStripeErrorGranular(e));
    }
  });
};

/**
 * Create a Stripe Checkout session in subscription mode.
 *
 * @returns The checkout session URL for browser redirect
 */
export const createCheckoutSession = async (
  params: CreateCheckoutSessionParams,
): Promise<Result<string, AppError>> =>
  withStripe(async (stripe) => {
    try {
      const session = await stripe.checkout.sessions.create({
        customer: params.customerId,
        mode: "subscription",
        line_items: [{ price: params.planStripePriceId, quantity: 1 }],
        metadata: { userId: params.userId, planId: params.planId },
        success_url: params.successUrl,
        cancel_url: params.cancelUrl,
      });

      if (session.url === null) {
        return err(
          new AppError("STRIPE_ERROR", "Checkout session URL was null", 502),
        );
      }

      return ok(session.url);
    } catch (e) {
      return err(wrapStripeErrorGranular(e));
    }
  });

/**
 * Create a pay-what-you-want Stripe Checkout session for a Founder Supporter contribution.
 *
 * The amount is passed as inline `price_data` (Stripe's hosted `custom_unit_amount` cannot be
 * used with subscription mode), and card is the only payment method so the session settles
 * immediately. The verified user id, cadence, amount and preference travel as flat metadata
 * the webhook reads back; the success URL carries `{CHECKOUT_SESSION_ID}` for correlation.
 *
 * Monthly sessions expire after 35 minutes. A one-time session keeps Stripe's default
 * expiry.
 *
 * @returns The checkout session URL for browser redirect
 * @returns The typed Stripe error when session creation fails, or `STRIPE_ERROR` (502) when
 *   Stripe returns no URL.
 */
export const createFounderCheckoutSession = async (
  params: CreateFounderCheckoutSessionParams,
): Promise<Result<string, AppError>> =>
  withStripe(async (stripe) => {
    try {
      const monthly = params.cadence === "monthly";
      const productName = monthly
        ? "S/NC Founder Supporter (monthly)"
        : "S/NC Founder Supporter (one-time)";
      const session = await stripe.checkout.sessions.create({
        customer: params.customerId,
        mode: monthly ? "subscription" : "payment",
        payment_method_types: ["card"],
        ...(monthly ? { expires_at: Math.floor(Date.now() / 1000) + MONTHLY_CHECKOUT_TTL_SECONDS } : {}),
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: params.amountCents,
              product_data: { name: productName },
              ...(monthly ? { recurring: { interval: "month" } } : {}),
            },
          },
        ],
        metadata: {
          checkoutKind: "founder",
          userId: params.userId,
          cadence: params.cadence,
          amountCents: String(params.amountCents),
          ...(params.preference
            ? {
                preferenceOption: params.preference.option,
                ...(params.preference.otherText ? { preferenceOther: params.preference.otherText } : {}),
              }
            : {}),
        },
        ...(monthly
          ? {
              subscription_data: {
                metadata: {
                  checkoutKind: "founder",
                  userId: params.userId,
                  cadence: "monthly",
                  amountCents: String(params.amountCents),
                },
              },
            }
          : {}),
        success_url: `${params.successUrl}?kind=founder&cadence=${params.cadence}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: params.cancelUrl,
      });

      if (session.url === null) {
        return err(
          new AppError("STRIPE_ERROR", "Checkout session URL was null", 502),
        );
      }

      return ok(session.url);
    } catch (e) {
      return err(wrapStripeErrorGranular(e));
    }
  });

/**
 * Read a subscription's live status, current period end and recurring unit amount from Stripe.
 *
 * Called before the webhook opens its database transaction, so a slow or failing Stripe call
 * never holds a transaction open and an out-of-order event can still record the subscription's
 * true state. The period end and unit amount live on the subscription's first item.
 *
 * @returns The live subscription facts
 * @returns The typed Stripe error when the retrieval fails; callers must fail the webhook
 *   rather than assume a status.
 */
export const retrieveSubscription = async (
  stripeSubscriptionId: string,
): Promise<Result<RetrievedSubscription, AppError>> =>
  withStripe(async (stripe) => {
    try {
      const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
      const item = subscription.items.data[0];
      return ok({
        status: subscription.status,
        currentPeriodEnd: item?.current_period_end
          ? new Date(item.current_period_end * SECONDS_TO_MS)
          : null,
        unitAmountCents: item?.price.unit_amount ?? null,
        currency: item?.price.currency ?? null,
      });
    } catch (e) {
      return err(wrapStripeErrorGranular(e));
    }
  });

/**
 * Mark a Stripe subscription for cancellation at the end of the current
 * billing period.
 */
export const cancelSubscriptionAtPeriodEnd = async (
  stripeSubscriptionId: string,
): Promise<Result<void, AppError>> =>
  withStripe(async (stripe) => {
    try {
      await stripe.subscriptions.update(stripeSubscriptionId, {
        cancel_at_period_end: true,
      });

      return ok(undefined);
    } catch (e) {
      return err(wrapStripeErrorGranular(e));
    }
  });

/**
 * Verify a Stripe webhook event signature and parse the raw body.
 *
 * NOTE: This function is synchronous — `constructEvent` does not return
 * a Promise.
 */
export const verifyWebhookSignature = (
  rawBody: string,
  signature: string,
): Result<Stripe.Event, AppError> => {
  const stripeResult = getStripe();
  if (!stripeResult.ok) return err(stripeResult.error);
  const stripe = stripeResult.value;

  if (!config.STRIPE_WEBHOOK_SECRET) {
    return err(
      new AppError("BILLING_NOT_CONFIGURED", "Webhook secret not configured", 503),
    );
  }

  try {
    const event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      config.STRIPE_WEBHOOK_SECRET,
    );

    return ok(event);
  } catch (e) {
    rootLogger.warn({ error: e instanceof Error ? e.message : String(e) }, "Webhook signature verification failed");
    return err(
      new AppError(
        "WEBHOOK_SIGNATURE_ERROR",
        "Webhook signature verification failed",
        400,
      ),
    );
  }
};
