import { randomUUID } from "node:crypto";

import type Stripe from "stripe";
import { and, desc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import {
  AppError,
  FOUNDER_MAX_AMOUNT_CENTS,
  FOUNDER_MIN_AMOUNT_CENTS,
  FOUNDER_MONTHLY_PRESETS_CENTS,
  FOUNDER_ONE_TIME_PRESETS_CENTS,
  FOUNDER_PLAN_ID,
  FOUNDER_PREFERENCE_KEYS,
  FOUNDER_PREFERENCE_OPTIONS,
  FounderPreferenceWriteSchema,
  err,
  ok,
} from "@snc/shared";
import type {
  AdminFoundersQuery,
  AdminFoundersResponse,
  AdminFounderItem,
  FounderCadence,
  FounderCheckoutRequest,
  FounderConfigResponse,
  FounderContribution,
  FounderContributionStatus,
  FounderMeResponse,
  FounderPreference,
  FounderPreferenceRead,
  Result,
  SubscriptionStatus,
} from "@snc/shared";

import { config, features } from "../config.js";
import { db, type DbTransaction } from "../db/connection.js";
import {
  founderContributions,
  founderSupporters,
  subscriptionPlans,
  userSubscriptions,
} from "../db/schema/subscription.schema.js";
import { users } from "../db/schema/user.schema.js";
import { buildCursorCondition, buildPaginatedResponse, decodeCursor } from "../lib/cursor.js";
import { getFrontendBaseUrl } from "../lib/route-utils.js";
import { rootLogger } from "../logging/logger.js";
import { createFounderCheckoutSession, getOrCreateCustomer, type RetrievedSubscription } from "./stripe.js";

// ── Constants ──

/**
 * Reserved Founder e2e identities. The test-control seed and cleanup only ever touch
 * addresses in this namespace, so a stray call can never mark or delete a real supporter.
 */
export const FOUNDER_E2E_EMAIL_PATTERN = /^e2e-founder-[a-z0-9-]+@example\.com$/;

/** Subscription statuses that mean "the user already pays for the platform, or is about to". */
const BLOCKING_SUBSCRIPTION_STATUSES = ["active", "past_due", "incomplete"] as const satisfies readonly SubscriptionStatus[];
const CONTRIBUTION_HISTORY_LIMIT = 50;
/** Every column the contribution read shape reports, so the history and match queries stay bounded. */
const CONTRIBUTION_COLUMNS = {
  id: founderContributions.id,
  cadence: founderContributions.cadence,
  amountCents: founderContributions.amountCents,
  currency: founderContributions.currency,
  status: founderContributions.status,
  stripeCheckoutSessionId: founderContributions.stripeCheckoutSessionId,
  createdAt: founderContributions.createdAt,
};
const OTHER_WRITE_INS_LIMIT = 50;
const SECONDS_TO_MS = 1000;
/** Bucket keys for stored preferences that are not a configured option, or not set at all. */
const UNLISTED_PREFERENCE_KEY = "unlisted";
const UNSET_PREFERENCE_KEY = "unset";

const STRIPE_STATUS_MAP = {
  active: "active",
  trialing: "active",
  past_due: "past_due",
  unpaid: "past_due",
  incomplete: "incomplete",
  canceled: "canceled",
  incomplete_expired: "canceled",
  paused: "canceled",
} as const satisfies Record<Stripe.Subscription.Status, SubscriptionStatus>;

const CONTRIBUTION_STATUS_MAP = {
  active: "active",
  past_due: "past_due",
  incomplete: "past_due",
  canceled: "canceled",
} as const satisfies Record<SubscriptionStatus, FounderContributionStatus>;

// ── Private Types ──

/** The monthly-only facts a Founder checkout records, resolved before anything is written. */
type MonthlyCheckoutFacts = {
  readonly stripeSubscriptionId: string;
  readonly stripeCustomerId: string;
  readonly initialSubStatus: SubscriptionStatus;
  readonly customPriceCents: number;
  readonly currentPeriodEnd: Date | null;
};

// ── Private Helpers ──

/** The id of a Stripe object reference, which may arrive expanded or as a bare string. */
const stripeId = (value: string | { id: string } | null | undefined): string | null =>
  typeof value === "string" ? value : (value?.id ?? null);

/** The payment intent that settled an invoice, when Stripe expanded its `payments` list. */
const invoicePaymentIntentId = (invoice: Stripe.Invoice): string | null => {
  const payment = invoice.payments?.data.find((entry) => entry.payment.type === "payment_intent")?.payment;
  return payment?.type === "payment_intent" ? stripeId(payment.payment_intent) : null;
};

/** A server-set metadata amount, accepted only as an integer within the pay-what-you-want bounds. */
const parseMetadataAmountCents = (raw: string | undefined): number | null => {
  if (raw === undefined || !/^\d+$/.test(raw)) return null;
  const amount = Number(raw);
  return amount >= FOUNDER_MIN_AMOUNT_CENTS && amount <= FOUNDER_MAX_AMOUNT_CENTS ? amount : null;
};

/** The checkout preference carried in session metadata, or null when absent or malformed. */
const preferenceFromMetadata = (metadata: Stripe.Metadata | null | undefined): FounderPreference | null => {
  if (metadata?.preferenceOption === undefined) return null;
  const parsed = FounderPreferenceWriteSchema.safeParse({
    option: metadata.preferenceOption,
    otherText: metadata.preferenceOther ?? null,
  });
  if (!parsed.success) {
    rootLogger.warn(
      { event: "founder_checkout_preference_invalid", option: metadata.preferenceOption },
      "Founder checkout carried a malformed preference; it was ignored",
    );
    return null;
  }
  return parsed.data;
};

/**
 * Resolve the monthly facts from the live subscription fetched before the transaction.
 * A paid monthly checkout without a retrievable subscription, or whose recurring amount is
 * neither a valid Stripe price nor a valid metadata copy, is a 502: the webhook must fail so
 * Stripe retries, never recording a guessed status or a price the ledger constraint refuses.
 */
const resolveMonthlyCheckoutFacts = (
  session: Stripe.Checkout.Session,
  liveSub: RetrievedSubscription | null,
  metadataAmountCents: number | null,
): Result<MonthlyCheckoutFacts | null, AppError> => {
  if (session.mode !== "subscription") return ok(null);
  if (!liveSub) {
    return err(new AppError("STRIPE_ERROR", "Live subscription state is required for a monthly Founder checkout", 502));
  }
  const stripeSubscriptionId = stripeId(session.subscription);
  const stripeCustomerId = stripeId(session.customer);
  if (!stripeSubscriptionId || !stripeCustomerId) {
    rootLogger.error(
      { event: "founder_checkout_subscription_missing", sessionId: session.id },
      "Monthly Founder checkout session has no subscription or customer reference",
    );
    return err(new AppError("STRIPE_ERROR", "Monthly Founder checkout is missing its subscription reference", 502));
  }

  // The recurring amount Stripe will charge is authoritative, but only when it can satisfy
  // the `custom_price_cents >= FOUNDER_MIN_AMOUNT_CENTS` constraint; the metadata copy backs it up.
  const liveAmountCents =
    liveSub.unitAmountCents !== null && liveSub.unitAmountCents >= FOUNDER_MIN_AMOUNT_CENTS
      ? liveSub.unitAmountCents
      : null;
  const customPriceCents = liveAmountCents ?? metadataAmountCents;
  if (customPriceCents === null) {
    return err(new AppError("STRIPE_ERROR", "Monthly Founder checkout has no recurring amount at or above the minimum", 502));
  }
  if (liveAmountCents !== null && metadataAmountCents !== null && liveAmountCents !== metadataAmountCents) {
    rootLogger.warn(
      { event: "founder_checkout_amount_mismatch", sessionId: session.id, metadataAmountCents, unitAmountCents: liveAmountCents },
      "Founder checkout amount metadata differs from the Stripe subscription price; Stripe's price was recorded",
    );
  }

  return ok({
    stripeSubscriptionId,
    stripeCustomerId,
    initialSubStatus: mapStripeSubscriptionStatus(liveSub.status),
    customPriceCents,
    currentPeriodEnd: liveSub.currentPeriodEnd,
  });
};

const toContribution = (row: Pick<typeof founderContributions.$inferSelect, keyof typeof CONTRIBUTION_COLUMNS>): FounderContribution => ({
  id: row.id,
  cadence: row.cadence,
  amountCents: row.amountCents,
  currency: row.currency,
  status: row.status,
  stripeCheckoutSessionId: row.stripeCheckoutSessionId,
  createdAt: row.createdAt.toISOString(),
});

/** A stored preference in read shape: the key as stored, plus whether it is still offered. */
const storedPreferenceRead = (option: string, otherText: string | null): FounderPreferenceRead => ({
  option,
  otherText,
  isListed: (FOUNDER_PREFERENCE_KEYS as readonly string[]).includes(option),
});

/** A supporter's preference in read shape, or `null` when none was ever stored. */
const toPreferenceRead = (option: string | null, otherText: string | null): FounderPreferenceRead | null =>
  option === null ? null : storedPreferenceRead(option, otherText);

const isFounderCheckoutEnabled = (): boolean => features.subscription && config.FOUNDER_SUBSCRIPTION_ENABLED;

// ── Public API: status mapping ──

/**
 * Map a Stripe subscription status onto the platform's four subscription statuses.
 * Trials count as active; unpaid and past-due both mean the renewal is late; canceled,
 * expired-incomplete and paused subscriptions are all canceled.
 */
export const mapStripeSubscriptionStatus = (raw: Stripe.Subscription.Status): SubscriptionStatus =>
  STRIPE_STATUS_MAP[raw];

/**
 * Map a platform subscription status onto the contribution ledger status: the initial
 * monthly contribution tracks its subscription, so it reads active, past_due or canceled
 * along with it.
 */
export const mapSubscriptionStatusToContributionStatus = (
  status: SubscriptionStatus,
): FounderContributionStatus => CONTRIBUTION_STATUS_MAP[status];

// ── Public API: config and checkout ──

/**
 * The Founder checkout configuration the web renders from. `enabled` is true only while
 * both the subscription feature flag and the runtime `FOUNDER_SUBSCRIPTION_ENABLED` switch
 * are on; it never depends on Stripe credentials, so a UI can be previewed without billing.
 */
export const getFounderConfig = (): FounderConfigResponse => ({
  enabled: isFounderCheckoutEnabled(),
  minAmountCents: FOUNDER_MIN_AMOUNT_CENTS,
  maxAmountCents: FOUNDER_MAX_AMOUNT_CENTS,
  monthlyPresetsCents: [...FOUNDER_MONTHLY_PRESETS_CENTS],
  oneTimePresetsCents: [...FOUNDER_ONE_TIME_PRESETS_CENTS],
  preferenceOptions: FOUNDER_PREFERENCE_OPTIONS.map(({ key, label, description }) => ({ key, label, description })),
});

/**
 * Whether the user holds a platform subscription that is active or still pending payment
 * (`active`, `past_due` or `incomplete`). Monthly Founder subscriptions count, since they
 * are recorded against a platform plan; creator subscriptions do not.
 */
export const hasBlockingPlatformSubscription = async (userId: string): Promise<boolean> => {
  const rows = await db
    .select({ id: userSubscriptions.id })
    .from(userSubscriptions)
    .innerJoin(subscriptionPlans, eq(userSubscriptions.planId, subscriptionPlans.id))
    .where(
      and(
        eq(userSubscriptions.userId, userId),
        eq(subscriptionPlans.type, "platform"),
        inArray(userSubscriptions.status, [...BLOCKING_SUBSCRIPTION_STATUSES]),
      ),
    )
    .limit(1);
  return rows.length > 0;
};

/**
 * Refuse a second platform subscription for a user who already has one that is active or
 * pending. Shared by the fixed-plan checkout and the monthly Founder checkout.
 *
 * @returns `ok(undefined)` when the user may subscribe, or `ALREADY_SUBSCRIBED` (409).
 */
export const refuseDuplicatePlatformSubscription = async (
  userId: string,
): Promise<Result<void, AppError>> =>
  (await hasBlockingPlatformSubscription(userId))
    ? err(new AppError("ALREADY_SUBSCRIBED", "You already have an active or pending platform subscription", 409))
    : ok(undefined);

/**
 * Start a pay-what-you-want Founder checkout for an authenticated user.
 *
 * Refused with `FOUNDER_SUBSCRIPTION_DISABLED` (403) while the runtime switch or the
 * subscription feature is off, and with `ALREADY_SUBSCRIBED` (409) for a monthly cadence
 * when the user already holds a platform subscription; repeat one-time contributions are
 * always allowed. Resolves the Stripe customer, then creates the hosted session. Writes
 * nothing to the database.
 *
 * @returns The hosted checkout URL, or the typed Stripe error (`BILLING_NOT_CONFIGURED`
 *   503 when Stripe is not set up).
 */
export const createFounderCheckout = async (
  userId: string,
  email: string,
  input: FounderCheckoutRequest,
): Promise<Result<{ readonly checkoutUrl: string }, AppError>> => {
  if (!isFounderCheckoutEnabled()) {
    return err(new AppError("FOUNDER_SUBSCRIPTION_DISABLED", "Founder supporter checkout is not currently enabled", 403));
  }
  if (input.cadence === "monthly") {
    const guard = await refuseDuplicatePlatformSubscription(userId);
    if (!guard.ok) return guard;
  }

  const customerResult = await getOrCreateCustomer(userId, email);
  if (!customerResult.ok) return customerResult;

  const baseUrl = getFrontendBaseUrl();
  const sessionResult = await createFounderCheckoutSession({
    customerId: customerResult.value,
    userId,
    cadence: input.cadence,
    amountCents: input.amountCents,
    preference: input.preference ?? null,
    successUrl: `${baseUrl}/checkout/success`,
    cancelUrl: `${baseUrl}/checkout/cancel`,
  });
  if (!sessionResult.ok) return sessionResult;

  return ok({ checkoutUrl: sessionResult.value });
};

// ── Public API: webhook handlers (run inside the webhook transaction) ──

/**
 * The Founder cadence a checkout session represents, or null when it is not a Founder
 * checkout. Derived from the session mode: subscription mode is monthly, payment mode is
 * one-time.
 */
export const founderCheckoutCadence = (session: Stripe.Checkout.Session): FounderCadence | null => {
  if (session.metadata?.checkoutKind !== "founder") return null;
  return session.mode === "subscription" ? "monthly" : "one_time";
};

/**
 * Record a settled Founder checkout inside the caller's transaction.
 *
 * Only sessions created by the Founder checkout (`metadata.checkoutKind === "founder"`) are
 * processed. An unpaid session is acknowledged without writing (its async completion
 * arrives later as `checkout.session.async_payment_succeeded`); a non-USD session or one
 * without a user id is logged and acknowledged without granting Founder status.
 *
 * Writes, in order: the `founder_contributions` ledger row keyed by the checkout session
 * (idempotent on replay); the `founder_supporters` upsert, which preserves the original
 * `founder_since` and applies the checkout preference only when none was set or the stored
 * one predates the session; and for a monthly cadence the `user_subscriptions` row against
 * the canonical Founder plan with `custom_price_cents` (idempotent on the Stripe
 * subscription id). A second platform subscription for the same user is logged for admin
 * remediation while the paid row is still recorded.
 *
 * For a monthly cadence `liveSub` is required, and its recurring price is accepted only at or
 * above `FOUNDER_MIN_AMOUNT_CENTS` (falling back to the session metadata amount): without
 * either the handler returns `STRIPE_ERROR` (502) so the webhook fails and Stripe retries; it
 * never assumes a status or records a price the ledger constraint refuses.
 *
 * @returns `ok(undefined)` once recorded or acknowledged, or the error the webhook should
 *   fail with. Nothing is written when an error is returned.
 */
export const recordFounderCheckoutCompleted = async (
  tx: DbTransaction,
  session: Stripe.Checkout.Session,
  liveSub: RetrievedSubscription | null,
): Promise<Result<void, AppError>> => {
  const metadata = session.metadata;
  const cadence = founderCheckoutCadence(session);
  if (!metadata || !cadence) return ok(undefined);

  const userId = metadata.userId;
  if (!userId) {
    rootLogger.error({ event: "founder_checkout_user_missing", sessionId: session.id }, "Founder checkout session has no user id");
    return ok(undefined);
  }
  if (session.payment_status !== "paid") {
    rootLogger.info(
      { event: "founder_checkout_unpaid", sessionId: session.id, paymentStatus: session.payment_status },
      "Founder checkout is not paid yet; nothing recorded",
    );
    return ok(undefined);
  }
  if (session.currency?.toLowerCase() !== "usd") {
    rootLogger.error(
      { event: "founder_checkout_currency_unsupported", sessionId: session.id, currency: session.currency },
      "Founder checkout was not paid in USD; nothing recorded",
    );
    return ok(undefined);
  }

  const metadataAmountCents = parseMetadataAmountCents(metadata.amountCents);
  const factsResult = resolveMonthlyCheckoutFacts(session, liveSub, metadataAmountCents);
  if (!factsResult.ok) return factsResult;
  const facts = factsResult.value;

  // The ledger records what was actually paid; the server-set metadata backs it up.
  const ledgerAmountCents =
    session.amount_total !== null && session.amount_total >= FOUNDER_MIN_AMOUNT_CENTS
      ? session.amount_total
      : (metadataAmountCents ?? facts?.customPriceCents ?? null);
  if (ledgerAmountCents === null) {
    rootLogger.error({ event: "founder_checkout_amount_missing", sessionId: session.id }, "Founder checkout has no payable amount; nothing recorded");
    return ok(undefined);
  }

  const preference = preferenceFromMetadata(metadata);
  const sessionCreatedAt = new Date(session.created * SECONDS_TO_MS);
  const now = new Date();
  const stripeCustomerId = stripeId(session.customer);

  await tx.insert(founderContributions).values({
    id: `fnd_${randomUUID()}`,
    userId,
    stripeCheckoutSessionId: session.id,
    stripeInvoiceId: null,
    stripePaymentIntentId: stripeId(session.payment_intent),
    stripeSubscriptionId: facts?.stripeSubscriptionId ?? null,
    cadence,
    amountCents: ledgerAmountCents,
    currency: "usd",
    status: facts ? mapSubscriptionStatusToContributionStatus(facts.initialSubStatus) : "completed",
    createdAt: now,
    updatedAt: now,
  }).onConflictDoNothing({ target: founderContributions.stripeCheckoutSessionId });

  // A checkout preference wins only over nothing or an older preference; a later Settings
  // edit (or a later checkout) keeps its place regardless of webhook arrival order.
  const preferenceWins = sql`(excluded.preference_updated_at is not null and (${founderSupporters.preferenceUpdatedAt} is null or ${founderSupporters.preferenceUpdatedAt} < excluded.preference_updated_at))`;
  await tx
    .insert(founderSupporters)
    .values({
      userId,
      stripeCustomerId,
      founderSince: now,
      preferenceOption: preference?.option ?? null,
      preferenceOther: preference?.otherText ?? null,
      preferenceUpdatedAt: preference ? sessionCreatedAt : null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: founderSupporters.userId,
      set: {
        stripeCustomerId: sql`coalesce(excluded.stripe_customer_id, ${founderSupporters.stripeCustomerId})`,
        preferenceOption: sql`case when ${preferenceWins} then excluded.preference_option else ${founderSupporters.preferenceOption} end`,
        preferenceOther: sql`case when ${preferenceWins} then excluded.preference_other else ${founderSupporters.preferenceOther} end`,
        preferenceUpdatedAt: sql`case when ${preferenceWins} then excluded.preference_updated_at else ${founderSupporters.preferenceUpdatedAt} end`,
        updatedAt: now,
      },
    });

  if (facts) {
    const [existing] = await tx
      .select({ id: userSubscriptions.id })
      .from(userSubscriptions)
      .innerJoin(subscriptionPlans, eq(userSubscriptions.planId, subscriptionPlans.id))
      .where(
        and(
          eq(userSubscriptions.userId, userId),
          eq(subscriptionPlans.type, "platform"),
          inArray(userSubscriptions.status, [...BLOCKING_SUBSCRIPTION_STATUSES]),
          ne(userSubscriptions.stripeSubscriptionId, facts.stripeSubscriptionId),
        ),
      )
      .limit(1);
    if (existing) {
      rootLogger.warn(
        {
          event: "duplicate_platform_subscription_detected",
          userId,
          existingSubscriptionId: existing.id,
          newStripeSubscriptionId: facts.stripeSubscriptionId,
        },
        "User holds two blocking platform subscriptions after a Founder checkout; the paid subscription was still recorded",
      );
    }

    await tx.insert(userSubscriptions).values({
      id: `sub_${randomUUID()}`,
      userId,
      planId: FOUNDER_PLAN_ID,
      stripeSubscriptionId: facts.stripeSubscriptionId,
      stripeCustomerId: facts.stripeCustomerId,
      status: facts.initialSubStatus,
      currentPeriodEnd: facts.currentPeriodEnd,
      cancelAtPeriodEnd: false,
      customPriceCents: facts.customPriceCents,
      createdAt: now,
      updatedAt: now,
    }).onConflictDoNothing({ target: userSubscriptions.stripeSubscriptionId });
  }

  return ok(undefined);
};

/**
 * Record a month-2+ renewal of a monthly Founder subscription from `invoice.paid`.
 *
 * Only a `subscription_cycle` invoice for a subscription on the canonical Founder plan
 * counts; the first invoice (`subscription_create`) is already the checkout ledger row, and
 * a proration (`subscription_update`) is not a renewal. The row is keyed by the invoice id,
 * so a redelivered event never counts a month twice.
 */
export const recordFounderRenewalInvoicePaid = async (
  tx: DbTransaction,
  invoice: Stripe.Invoice,
): Promise<void> => {
  if (invoice.billing_reason !== "subscription_cycle") return;

  const stripeSubscriptionId = stripeId(invoice.parent?.subscription_details?.subscription);
  if (!stripeSubscriptionId) return;

  const [subscription] = await tx
    .select({ userId: userSubscriptions.userId, planId: userSubscriptions.planId })
    .from(userSubscriptions)
    .where(eq(userSubscriptions.stripeSubscriptionId, stripeSubscriptionId))
    .limit(1);
  if (!subscription || subscription.planId !== FOUNDER_PLAN_ID) return;

  if (invoice.amount_paid < FOUNDER_MIN_AMOUNT_CENTS) {
    rootLogger.warn(
      { event: "founder_renewal_below_minimum", invoiceId: invoice.id, amountPaid: invoice.amount_paid },
      "Founder renewal invoice paid less than the minimum; no ledger row recorded",
    );
    return;
  }

  const now = new Date();
  await tx.insert(founderContributions).values({
    id: `fnd_${randomUUID()}`,
    userId: subscription.userId,
    stripeCheckoutSessionId: null,
    stripeInvoiceId: invoice.id,
    stripePaymentIntentId: invoicePaymentIntentId(invoice),
    stripeSubscriptionId,
    cadence: "monthly",
    amountCents: invoice.amount_paid,
    currency: invoice.currency ?? "usd",
    status: "completed",
    createdAt: now,
    updatedAt: now,
  }).onConflictDoNothing({ target: founderContributions.stripeInvoiceId });
};

/**
 * Track the initial monthly contribution's status with its subscription. Only the checkout
 * row is updated (renewal rows are settled `completed` entries) and `founder_supporters` is
 * never touched, so Founder status survives a cancellation.
 */
export const syncFounderContributionSubscriptionStatus = async (
  tx: DbTransaction,
  stripeSubscriptionId: string,
  mappedStatus: SubscriptionStatus,
): Promise<void> => {
  await tx
    .update(founderContributions)
    .set({ status: mapSubscriptionStatusToContributionStatus(mappedStatus), updatedAt: new Date() })
    .where(
      and(
        eq(founderContributions.stripeSubscriptionId, stripeSubscriptionId),
        isNotNull(founderContributions.stripeCheckoutSessionId),
      ),
    );
};

// ── Public API: identity, preferences, admin ──

/**
 * Whether a user is a Founder Supporter, and since when, for the account header and menus.
 * Founder status is permanent and independent of any live subscription.
 */
export const getFounderIdentity = async (userId: string): Promise<{ readonly isFounder: boolean; readonly founderSince: string | null }> => {
  const [row] = await db
    .select({ founderSince: founderSupporters.founderSince })
    .from(founderSupporters)
    .where(eq(founderSupporters.userId, userId))
    .limit(1);
  return { isFounder: row !== undefined, founderSince: row?.founderSince.toISOString() ?? null };
};

/**
 * The caller's Founder status, preference and contribution history (newest 50), optionally
 * matched to one of the caller's own checkout sessions. A session id is only ever resolved
 * against the caller's own rows, so it can neither probe nor confirm another user's payment.
 */
export const getMyFounderStatus = async (
  userId: string,
  sessionId?: string,
): Promise<Result<FounderMeResponse, AppError>> => {
  const [[supporter], contributions, matched] = await Promise.all([
    db
      .select({
        founderSince: founderSupporters.founderSince,
        preferenceOption: founderSupporters.preferenceOption,
        preferenceOther: founderSupporters.preferenceOther,
      })
      .from(founderSupporters)
      .where(eq(founderSupporters.userId, userId))
      .limit(1),
    db
      .select(CONTRIBUTION_COLUMNS)
      .from(founderContributions)
      .where(eq(founderContributions.userId, userId))
      .orderBy(desc(founderContributions.createdAt), desc(founderContributions.id))
      .limit(CONTRIBUTION_HISTORY_LIMIT),
    sessionId
      ? db
          .select(CONTRIBUTION_COLUMNS)
          .from(founderContributions)
          .where(and(eq(founderContributions.stripeCheckoutSessionId, sessionId), eq(founderContributions.userId, userId)))
          .limit(1)
      : Promise.resolve([]),
  ]);

  if (!supporter) {
    return ok({ isFounder: false, founderSince: null, preference: null, contributions: [], matchedContribution: null });
  }

  const [matchedRow] = matched;
  return ok({
    isFounder: true,
    founderSince: supporter.founderSince.toISOString(),
    preference: toPreferenceRead(supporter.preferenceOption, supporter.preferenceOther),
    contributions: contributions.map(toContribution),
    matchedContribution: matchedRow ? toContribution(matchedRow) : null,
  });
};

/**
 * Replace the caller's stored content/services preference, stamping it with the current
 * time so it wins over any checkout preference that is still in flight.
 *
 * @returns The stored preference in read shape, or `NOT_A_FOUNDER` (403) when the caller
 *   has no Founder Supporter row.
 */
export const updateMyFounderPreference = async (
  userId: string,
  preference: FounderPreference,
): Promise<Result<FounderPreferenceRead, AppError>> => {
  const now = new Date();
  const updated = await db
    .update(founderSupporters)
    .set({
      preferenceOption: preference.option,
      preferenceOther: preference.otherText,
      preferenceUpdatedAt: now,
      updatedAt: now,
    })
    .where(eq(founderSupporters.userId, userId))
    .returning({ userId: founderSupporters.userId });

  const [row] = updated;
  if (!row) {
    return err(new AppError("NOT_A_FOUNDER", "Only Founder supporters can update this preference", 403));
  }
  // The statement stored exactly `preference`, so its normalized values are the read shape.
  return ok(storedPreferenceRead(preference.option, preference.otherText));
};

/**
 * Admin listing of Founder Supporters: newest first by `(founder_since, user_id)` with a
 * keyset cursor, each with contribution totals and whether a monthly subscription is active,
 * plus the preference breakdown across all supporters and the most recent "Other" write-ins.
 * Stored preference keys that are no longer offered are counted as `unlisted`, and supporters
 * without a preference as `unset`; both buckets appear only when non-empty.
 *
 * @returns The page and aggregates.
 * @throws {ValidationError} When the cursor is malformed, which the route answers with 400.
 */
export const listAdminFounders = async (
  query: AdminFoundersQuery,
): Promise<Result<AdminFoundersResponse, AppError>> => {
  const conditions: SQL[] = [];
  if (query.cursor) {
    const decoded = decodeCursor(query.cursor, { timestampField: "founderSince", idField: "userId" });
    conditions.push(buildCursorCondition(founderSupporters.founderSince, founderSupporters.userId, decoded, "desc"));
  }

  const [pageRows, [totalRow], groupedPreferences, writeInRows] = await Promise.all([
    db
      .select({
        userId: founderSupporters.userId,
        stripeCustomerId: founderSupporters.stripeCustomerId,
        founderSince: founderSupporters.founderSince,
        preferenceOption: founderSupporters.preferenceOption,
        preferenceOther: founderSupporters.preferenceOther,
        preferenceUpdatedAt: founderSupporters.preferenceUpdatedAt,
        name: users.name,
        email: users.email,
      })
      .from(founderSupporters)
      .innerJoin(users, eq(founderSupporters.userId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(founderSupporters.founderSince), desc(founderSupporters.userId))
      .limit(query.limit + 1),
    db.select({ total: sql<number>`count(*)::int` }).from(founderSupporters),
    db
      .select({ option: founderSupporters.preferenceOption, count: sql<number>`count(*)::int` })
      .from(founderSupporters)
      .groupBy(founderSupporters.preferenceOption),
    db
      .select({
        userId: founderSupporters.userId,
        name: users.name,
        otherText: founderSupporters.preferenceOther,
        preferenceUpdatedAt: founderSupporters.preferenceUpdatedAt,
        founderSince: founderSupporters.founderSince,
      })
      .from(founderSupporters)
      .innerJoin(users, eq(founderSupporters.userId, users.id))
      .where(and(eq(founderSupporters.preferenceOption, "other"), isNotNull(founderSupporters.preferenceOther)))
      .orderBy(desc(founderSupporters.preferenceUpdatedAt), desc(founderSupporters.userId))
      .limit(OTHER_WRITE_INS_LIMIT),
  ]);

  const { items: page, nextCursor } = buildPaginatedResponse(pageRows, query.limit, (last) => ({
    founderSince: last.founderSince.toISOString(),
    userId: last.userId,
  }));

  const pageUserIds = page.map((row) => row.userId);
  const [totals, activeMonthly] =
    pageUserIds.length === 0
      ? [[], []] as const
      : await Promise.all([
          db
            .select({
              userId: founderContributions.userId,
              contributionCount: sql<number>`count(*)::int`,
              totalContributedCents: sql<number>`coalesce(sum(${founderContributions.amountCents}), 0)::int`,
            })
            .from(founderContributions)
            .where(inArray(founderContributions.userId, pageUserIds))
            .groupBy(founderContributions.userId),
          db
            .select({ userId: userSubscriptions.userId })
            .from(userSubscriptions)
            .where(
              and(
                inArray(userSubscriptions.userId, pageUserIds),
                eq(userSubscriptions.planId, FOUNDER_PLAN_ID),
                eq(userSubscriptions.status, "active"),
              ),
            ),
        ]);

  const totalsByUser = new Map(totals.map((row) => [row.userId, row]));
  const activeMonthlyUsers = new Set(activeMonthly.map((row) => row.userId));

  const items: AdminFounderItem[] = page.map((row) => ({
    userId: row.userId,
    name: row.name,
    email: row.email,
    stripeCustomerId: row.stripeCustomerId,
    founderSince: row.founderSince.toISOString(),
    preference: toPreferenceRead(row.preferenceOption, row.preferenceOther),
    preferenceUpdatedAt: row.preferenceUpdatedAt?.toISOString() ?? null,
    totalContributedCents: totalsByUser.get(row.userId)?.totalContributedCents ?? 0,
    contributionCount: totalsByUser.get(row.userId)?.contributionCount ?? 0,
    hasActiveMonthly: activeMonthlyUsers.has(row.userId),
  }));

  const countsByOption = new Map<string | null, number>(groupedPreferences.map((row) => [row.option, row.count]));
  const listedKeys: readonly string[] = FOUNDER_PREFERENCE_KEYS;
  let unlisted = 0;
  for (const [option, count] of countsByOption) {
    if (option !== null && !listedKeys.includes(option)) unlisted += count;
  }
  const unset = countsByOption.get(null) ?? 0;
  const preferenceCounts = [
    ...FOUNDER_PREFERENCE_OPTIONS.map((option) => ({ key: option.key, label: option.label, count: countsByOption.get(option.key) ?? 0 })),
    ...(unlisted > 0 ? [{ key: UNLISTED_PREFERENCE_KEY, label: "A previous option that is no longer offered", count: unlisted }] : []),
    ...(unset > 0 ? [{ key: UNSET_PREFERENCE_KEY, label: "No preference yet", count: unset }] : []),
  ];

  return ok({
    totalFounders: totalRow?.total ?? 0,
    preferenceCounts,
    otherWriteIns: writeInRows.map((row) => ({
      userId: row.userId,
      name: row.name,
      otherText: row.otherText ?? "",
      updatedAt: (row.preferenceUpdatedAt ?? row.founderSince).toISOString(),
    })),
    items,
    nextCursor,
  });
};
